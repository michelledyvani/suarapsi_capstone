import { Router } from 'express';

/**
 * GET /api/health - cek koneksi DB lewat `pingDb` (di produksi: `SELECT 1`).
 * pingDb di-inject agar lapisan HTTP dapat diuji tanpa database.
 */
export function healthRoutes(pingDb: () => Promise<void>): Router {
  const r = Router();
  r.get('/health', async (_req, res) => {
    const startedAt = Date.now();
    try {
      await pingDb();
      return res.json({ status: 'ok', db: 'up', latencyMs: Date.now() - startedAt, time: new Date().toISOString() });
    } catch {
      return res.status(503).json({ status: 'degraded', db: 'down', latencyMs: Date.now() - startedAt, time: new Date().toISOString() });
    }
  });
  return r;
}
