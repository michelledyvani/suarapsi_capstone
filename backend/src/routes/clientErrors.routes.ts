import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const LOG_DIR = path.resolve('logs');
const LOG_FILE = path.join(LOG_DIR, 'client-errors.log');

/**
 * POST /api/client-errors — pemantauan error sisi klien.
 * Menyimpan laporan error frontend sebagai baris JSON ke logs/client-errors.log
 * (tanpa menyentuh database, agar tidak perlu migrasi schema).
 */
export function clientErrorsRoutes(): Router {
  const r = Router();
  // Batasi agar tidak jadi vektor spam: 30 laporan / menit / IP.
  const limiter = rateLimit({ windowMs: 60_000, max: 30, standardHeaders: true, legacyHeaders: false });

  r.post('/client-errors', limiter, async (req, res) => {
    const b = (req.body ?? {}) as Record<string, unknown>;
    const entry = {
      at: new Date().toISOString(),
      ip: req.ip,
      message: String(b.message ?? '').slice(0, 1000),
      source: String(b.source ?? '').slice(0, 300),
      stack: String(b.stack ?? '').slice(0, 4000),
      url: String(b.url ?? '').slice(0, 500),
      userAgent: req.get('user-agent')?.slice(0, 300) ?? '',
    };
    try {
      await mkdir(LOG_DIR, { recursive: true });
      await appendFile(LOG_FILE, JSON.stringify(entry) + '\n', 'utf8');
    } catch {
      // Jangan pernah menggagalkan klien karena logging gagal.
    }
    // 204: diterima, tak ada isi balasan.
    return res.status(204).end();
  });

  return r;
}
