import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

const msg = (m: string) => ({ error: { code: 'TERLALU_BANYAK', message: m } });
// Nonaktifkan rate limit saat pengujian otomatis.
const skip = () => env.NODE_ENV === 'test';

/** Limiter umum untuk seluruh /api. */
export const generalLimiter = rateLimit({
  windowMs: 60_000,
  limit: 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: msg('Terlalu banyak permintaan. Mohon coba lagi sebentar.'),
  skip,
});

/** Limiter ketat untuk login (anti brute-force). */
export const loginLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: msg('Terlalu banyak percobaan masuk. Mohon tunggu beberapa menit.'),
  skip,
});

/** Limiter untuk registrasi & refresh. */
export const sensitiveLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: msg('Terlalu banyak permintaan. Mohon coba lagi nanti.'),
  skip,
});
