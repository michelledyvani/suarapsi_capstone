import { createHmac, randomBytes } from 'node:crypto';

// TOTP (RFC 6238) tanpa dependensi: SHA-1, 6 digit, periode 30 detik.
// Secret disimpan sebagai Base32 (standar untuk aplikasi authenticator).

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateSecret(bytes = 20): string {
  const buf = randomBytes(bytes);
  let bits = '';
  for (const b of buf) bits += b.toString(2).padStart(8, '0');
  let out = '';
  for (let i = 0; i + 5 <= bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5), 2)];
  return out;
}

function base32Decode(s: string): Buffer {
  const clean = s.replace(/=+$/, '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = '';
  for (const c of clean) {
    const idx = B32.indexOf(c);
    if (idx === -1) continue;
    bits += idx.toString(2).padStart(5, '0');
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

function hotp(secret: Buffer, counter: number): string {
  const buf = Buffer.alloc(8);
  // counter 64-bit big-endian (aman sampai 2^53 via angka JS).
  buf.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  buf.writeUInt32BE(counter >>> 0, 4);
  const hmac = createHmac('sha1', secret).update(buf).digest();
  const offset = hmac[hmac.length - 1]! & 0xf;
  const code = ((hmac[offset]! & 0x7f) << 24) | (hmac[offset + 1]! << 16) | (hmac[offset + 2]! << 8) | hmac[offset + 3]!;
  return (code % 1_000_000).toString().padStart(6, '0');
}

/** Verifikasi kode 6 digit dengan toleransi ±1 periode (clock drift). */
export function verifyTotp(secretBase32: string, token: string, period = 30): boolean {
  const t = (token ?? '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(t)) return false;
  const secret = base32Decode(secretBase32);
  const counter = Math.floor(Date.now() / 1000 / period);
  for (let w = -1; w <= 1; w++) {
    if (hotp(secret, counter + w) === t) return true;
  }
  return false;
}

/** URI otpauth:// untuk ditampilkan sebagai QR di aplikasi authenticator. */
export function otpauthURL(secretBase32: string, label: string, issuer = 'RT Digital'): string {
  const l = encodeURIComponent(label);
  const i = encodeURIComponent(issuer);
  return `otpauth://totp/${i}:${l}?secret=${secretBase32}&issuer=${i}&algorithm=SHA1&digits=6&period=30`;
}
