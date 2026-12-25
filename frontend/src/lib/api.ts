import type { User } from './types';

/**
 * Klien API: access token disimpan di memori (bukan localStorage),
 * refresh token via cookie HttpOnly. Pada 401, coba refresh sekali lalu ulangi.
 */
let accessToken: string | null = null;
export function setAccessToken(t: string | null) {
  accessToken = t;
}

// URL dasar backend. Kosong = sama-origin (dev proxy / all-in-one).
// Untuk deploy terpisah (frontend Vercel, backend host lain), set VITE_API_BASE
// ke URL backend, mis. https://api.namadomain.my.id
const API_BASE = (import.meta.env.VITE_API_BASE ?? '').replace(/\/$/, '');

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function parse(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

interface Options {
  method?: string;
  body?: unknown;
  isForm?: boolean;
  _retry?: boolean;
}

async function request<T = unknown>(path: string, opts: Options = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  let body: BodyInit | undefined;
  if (opts.body !== undefined) {
    if (opts.isForm) body = opts.body as FormData;
    else {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(opts.body);
    }
  }

  const res = await fetch(API_BASE + path, { method: opts.method ?? 'GET', headers, body, credentials: 'include' });

  if (res.status === 401 && !opts._retry && !path.endsWith('/auth/refresh') && !path.endsWith('/auth/login')) {
    const ok = await tryRefresh();
    if (ok) return request<T>(path, { ...opts, _retry: true });
  }

  const data = await parse(res);
  if (!res.ok) {
    const err = (data as { error?: { code?: string; message?: string } } | null)?.error;
    throw new ApiError(res.status, err?.code ?? 'ERROR', err?.message ?? 'Terjadi gangguan. Coba lagi.');
  }
  return data as T;
}

export const apiGet = <T>(path: string) => request<T>(path);
export const apiPost = <T>(path: string, body?: unknown) => request<T>(path, { method: 'POST', body });
export const apiPatch = <T>(path: string, body?: unknown) => request<T>(path, { method: 'PATCH', body });
export const apiUpload = <T>(path: string, form: FormData) => request<T>(path, { method: 'POST', body: form, isForm: true });

/**
 * Langganan SSE pengumuman via fetch-stream + header Authorization (tanpa token di URL).
 * Mengembalikan fungsi untuk memutus koneksi.
 */
export function streamAnnouncements(onEvent: (a: { id: string; level: string; title: string }) => void): () => void {
  const ctrl = new AbortController();
  void (async () => {
    try {
      const res = await fetch(API_BASE + '/api/pengumuman/stream', {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
        credentials: 'include',
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) return;
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let idx: number;
        while ((idx = buf.indexOf('\n\n')) >= 0) {
          const block = buf.slice(0, idx);
          buf = buf.slice(idx + 2);
          const line = block.split('\n').find((l) => l.startsWith('data:'));
          if (line) {
            try { onEvent(JSON.parse(line.slice(5).trim())); } catch { /* abaikan */ }
          }
        }
      }
    } catch { /* abort / jaringan: diabaikan */ }
  })();
  return () => ctrl.abort();
}

/** Unduh berkas (ekspor PDF/CSV) dengan Authorization + refresh otomatis. */
export async function apiBlob(path: string, _retry = false): Promise<{ blob: Blob; filename: string; checksum: string | null }> {
  const headers: Record<string, string> = {};
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  const res = await fetch(API_BASE + path, { headers, credentials: 'include' });
  if (res.status === 401 && !_retry) {
    const ok = await tryRefresh();
    if (ok) return apiBlob(path, true);
  }
  if (!res.ok) throw new ApiError(res.status, 'ERROR', 'Gagal mengunduh berkas.');
  const blob = await res.blob();
  const cd = res.headers.get('Content-Disposition') ?? '';
  const m = /filename="?([^"]+)"?/.exec(cd);
  return { blob, filename: m?.[1] ?? 'unduhan', checksum: res.headers.get('X-Checksum-SHA256') };
}

async function tryRefresh(): Promise<boolean> {
  try {
    const res = await fetch(API_BASE + '/api/auth/refresh', { method: 'POST', credentials: 'include' });
    if (!res.ok) return false;
    const data = (await res.json()) as { accessToken?: string };
    if (!data.accessToken) return false;
    accessToken = data.accessToken;
    return true;
  } catch {
    return false;
  }
}

// ---- Auth ----
export async function login(email: string, password: string, code?: string): Promise<User> {
  const data = await request<{ accessToken: string; user: User }>('/api/auth/login', {
    method: 'POST',
    body: code ? { email, password, code } : { email, password },
  });
  accessToken = data.accessToken;
  return data.user;
}

export async function logout(): Promise<void> {
  try {
    await request('/api/auth/logout', { method: 'POST' });
  } finally {
    accessToken = null;
  }
}

/** Pulihkan sesi dari cookie saat aplikasi dibuka. */
export async function bootstrap(): Promise<User | null> {
  const ok = await tryRefresh();
  if (!ok) return null;
  try {
    const data = await request<{ user: User }>('/api/auth/me');
    return data.user;
  } catch {
    return null;
  }
}
