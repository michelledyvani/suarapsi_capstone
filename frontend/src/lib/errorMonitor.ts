// Pemantauan error sisi klien: kirim error tak tertangani ke backend
// (/api/client-errors) untuk dicatat. Fire-and-forget, tak pernah melempar.

let lastSent = 0;
const MIN_INTERVAL = 2000; // throttle: maksimal 1 laporan / 2 detik

export function reportClientError(message: string, extra: { source?: string; stack?: string } = {}) {
  const now = Date.now();
  if (now - lastSent < MIN_INTERVAL) return;
  lastSent = now;
  try {
    const payload = JSON.stringify({ message, source: extra.source ?? '', stack: extra.stack ?? '', url: location.href });
    // keepalive agar tetap terkirim saat halaman ditutup.
    void fetch('/api/client-errors', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload, keepalive: true }).catch(() => {});
  } catch {
    /* abaikan */
  }
}

export function installErrorMonitor() {
  window.addEventListener('error', (e) => {
    reportClientError(e.message || 'window.onerror', { source: `${e.filename}:${e.lineno}:${e.colno}`, stack: e.error?.stack });
  });
  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason;
    reportClientError(typeof r === 'string' ? r : r?.message ?? 'unhandledrejection', { source: 'promise', stack: r?.stack });
  });
}
