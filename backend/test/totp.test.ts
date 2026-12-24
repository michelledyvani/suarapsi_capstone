import { describe, it, expect } from 'vitest';
import { generateSecret, verifyTotp, otpauthURL } from '../src/lib/totp.js';
import { createHmac } from 'node:crypto';

// Hitung kode saat ini memakai algoritme yang sama (independen) untuk diuji.
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function decode(s: string): Buffer {
  let bits = '';
  for (const c of s.toUpperCase()) { const i = B32.indexOf(c); if (i >= 0) bits += i.toString(2).padStart(5, '0'); }
  const b: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) b.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(b);
}
function code(secret: string, counter: number): string {
  const buf = Buffer.alloc(8);
  buf.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  buf.writeUInt32BE(counter >>> 0, 4);
  const h = createHmac('sha1', decode(secret)).update(buf).digest();
  const o = h[h.length - 1]! & 0xf;
  const c = ((h[o]! & 0x7f) << 24) | (h[o + 1]! << 16) | (h[o + 2]! << 8) | h[o + 3]!;
  return (c % 1_000_000).toString().padStart(6, '0');
}

describe('TOTP', () => {
  it('menerima kode periode saat ini', () => {
    const s = generateSecret();
    const counter = Math.floor(Date.now() / 1000 / 30);
    expect(verifyTotp(s, code(s, counter))).toBe(true);
  });

  it('menerima kode dalam toleransi ±1 periode', () => {
    const s = generateSecret();
    const counter = Math.floor(Date.now() / 1000 / 30);
    expect(verifyTotp(s, code(s, counter - 1))).toBe(true);
    expect(verifyTotp(s, code(s, counter + 1))).toBe(true);
  });

  it('menolak kode salah & format tidak valid', () => {
    const s = generateSecret();
    expect(verifyTotp(s, '000000')).toBe(false);
    expect(verifyTotp(s, 'abcdef')).toBe(false);
    expect(verifyTotp(s, '12345')).toBe(false);
  });

  it('menolak kode dari secret berbeda', () => {
    const s1 = generateSecret();
    const s2 = generateSecret();
    const counter = Math.floor(Date.now() / 1000 / 30);
    expect(verifyTotp(s1, code(s2, counter))).toBe(false);
  });

  it('otpauthURL berisi secret & issuer', () => {
    const url = otpauthURL('JBSWY3DPEHPK3PXP', 'ketua@rt.id');
    expect(url).toContain('otpauth://totp/');
    expect(url).toContain('secret=JBSWY3DPEHPK3PXP');
    expect(url).toContain('issuer=RT%20Digital');
  });
});
