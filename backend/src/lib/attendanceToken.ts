import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';

/**
 * Token presensi QR yang berotasi tiap 60 detik (HMAC-SHA256).
 * Format: `<windowIndex>.<hmacHex>`. Verifikasi menerima jendela saat ini
 * dan satu jendela sebelumnya (toleransi jeda scan).
 */
const WINDOW_MS = 60_000;
const KEY = Buffer.from(env.ENCRYPTION_KEY, 'base64');

function sign(eventId: string, windowIndex: number): string {
  return createHmac('sha256', KEY).update(`${eventId}:${windowIndex}`).digest('hex');
}

export function currentWindow(now = Date.now()): number {
  return Math.floor(now / WINDOW_MS);
}

export function generateAttendanceToken(eventId: string, now = Date.now()): { token: string; expiresInMs: number } {
  const w = currentWindow(now);
  return { token: `${w}.${sign(eventId, w)}`, expiresInMs: WINDOW_MS - (now % WINDOW_MS) };
}

export function verifyAttendanceToken(eventId: string, token: string, now = Date.now()): boolean {
  const dot = token.indexOf('.');
  if (dot < 0) return false;
  const w = Number(token.slice(0, dot));
  const sig = token.slice(dot + 1);
  if (!Number.isInteger(w)) return false;
  const cur = currentWindow(now);
  if (w !== cur && w !== cur - 1) return false; // hanya jendela ini / sebelumnya
  const expected = sign(eventId, w);
  if (sig.length !== expected.length) return false;
  try {
    return timingSafeEqual(Buffer.from(sig, 'hex'), Buffer.from(expected, 'hex'));
  } catch {
    return false;
  }
}
