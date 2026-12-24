import { createHash, randomBytes, randomUUID } from 'node:crypto';

/** Refresh token mentah (dikirim ke cookie) — 256-bit acak, base64url. */
export function generateRefreshToken(): string {
  return randomBytes(32).toString('base64url');
}

/** Simpan HANYA hash-nya di database (bukan token mentah). */
export function hashToken(raw: string): string {
  return createHash('sha256').update(raw).digest('hex');
}

export function newFamilyId(): string {
  return randomUUID();
}

export const COOKIE_NAME = 'rt_rt'; // refresh token cookie
