import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import { env } from '../config/env.js';

/**
 * Enkripsi data pribadi (NIK/KK/HP) dengan AES-256-GCM.
 *
 * Layout buffer tersimpan (kolom Bytes di Postgres):
 *   [0]      versi format (0x01)
 *   [1]      keyVersion  (1..255) -> untuk rotasi kunci
 *   [2..13]  IV acak 12 byte (wajib acak PER record)
 *   [14..29] authTag 16 byte
 *   [30..]   ciphertext
 *
 * Blind index: HMAC-SHA256(key, normalized(value)) -> hex. Dipakai untuk
 * mencari / menjaga keunikan NIK tanpa perlu mendekripsi.
 */

const FORMAT_VERSION = 0x01;
const IV_LEN = 12;
const TAG_LEN = 16;
const HEADER_LEN = 2 + IV_LEN; // versi + keyVersion + iv

const ENCRYPTION_KEY = Buffer.from(env.ENCRYPTION_KEY, 'base64');
const BLIND_INDEX_KEY = Buffer.from(env.BLIND_INDEX_KEY, 'base64');
const KEY_VERSION = env.ENCRYPTION_KEY_VERSION;

if (ENCRYPTION_KEY.length !== 32) {
  throw new Error('ENCRYPTION_KEY harus 32 byte (base64).');
}

/**
 * Mendukung rotasi kunci: ganti kunci utama sambil tetap bisa mendekripsi
 * data lama. Isi map ini dengan kunci versi lama bila melakukan rotasi.
 */
const KEY_RING: Record<number, Buffer> = {
  [KEY_VERSION]: ENCRYPTION_KEY,
};

// Mengembalikan Uint8Array (bukan Buffer) agar cocok dengan tipe kolom `Bytes`
// Prisma (Uint8Array<ArrayBuffer>) di TypeScript 5.7+/@types/node 22+.
export function encrypt(plaintext: string): Uint8Array<ArrayBuffer> {
  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv('aes-256-gcm', ENCRYPTION_KEY, iv);
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  const header = Buffer.from([FORMAT_VERSION, KEY_VERSION]);
  return new Uint8Array(Buffer.concat([header, iv, tag, ciphertext]));
}

export function decrypt(blob: Buffer | Uint8Array | null | undefined): string | null {
  if (!blob) return null;
  const buf = Buffer.isBuffer(blob) ? blob : Buffer.from(blob);
  if (buf.length < HEADER_LEN + TAG_LEN) {
    throw new Error('Data terenkripsi rusak (panjang tidak valid).');
  }
  const version = buf[0];
  if (version !== FORMAT_VERSION) {
    throw new Error(`Versi format enkripsi tidak dikenal: ${version}`);
  }
  const keyVersion = buf[1] as number;
  const key = KEY_RING[keyVersion];
  if (!key) {
    throw new Error(`Kunci untuk keyVersion ${keyVersion} tidak tersedia.`);
  }
  const iv = buf.subarray(2, 2 + IV_LEN);
  const tag = buf.subarray(HEADER_LEN, HEADER_LEN + TAG_LEN);
  const ciphertext = buf.subarray(HEADER_LEN + TAG_LEN);
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString(
    'utf8',
  );
}

/** keyVersion yang sedang dipakai untuk enkripsi baru (disimpan di kolom User.keyVersion). */
export function currentKeyVersion(): number {
  return KEY_VERSION;
}

/** Normalisasi nilai sebelum blind index: buang spasi & non-digit utk NIK/KK/HP. */
function normalizeDigits(value: string): string {
  return value.replace(/\D/g, '');
}

export function blindIndex(value: string, { digitsOnly = true } = {}): string {
  const normalized = digitsOnly ? normalizeDigits(value) : value.trim().toLowerCase();
  return createHmac('sha256', BLIND_INDEX_KEY).update(normalized).digest('hex');
}

/** Perbandingan string dalam waktu konstan (anti timing attack). */
export function safeEqualHex(a: string, b: string): boolean {
  const ba = Buffer.from(a, 'hex');
  const bb = Buffer.from(b, 'hex');
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}
