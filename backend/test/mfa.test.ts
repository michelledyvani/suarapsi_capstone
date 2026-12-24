import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { buildTestEnv, PASSWORD, type TestEnv } from './testApp.js';
import { createHmac } from 'node:crypto';

// Hitung kode TOTP saat ini dari secret Base32 (independen dari implementasi).
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function decode(s: string): Buffer {
  let bits = '';
  for (const c of s.toUpperCase()) { const i = B32.indexOf(c); if (i >= 0) bits += i.toString(2).padStart(5, '0'); }
  const b: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) b.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(b);
}
function totp(secret: string): string {
  const counter = Math.floor(Date.now() / 1000 / 30);
  const buf = Buffer.alloc(8);
  buf.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  buf.writeUInt32BE(counter >>> 0, 4);
  const h = createHmac('sha1', decode(secret)).update(buf).digest();
  const o = h[h.length - 1]! & 0xf;
  const c = ((h[o]! & 0x7f) << 24) | (h[o + 1]! << 16) | (h[o + 2]! << 8) | h[o + 3]!;
  return (c % 1_000_000).toString().padStart(6, '0');
}

async function login(env: TestEnv, body: Record<string, unknown>) {
  return request(env.app).post('/api/auth/login').send(body);
}

describe('MFA (TOTP) untuk Ketua', () => {
  let env: TestEnv;
  beforeEach(async () => { env = await buildTestEnv(); });

  it('alur penuh: setup → aktifkan → login wajib kode', async () => {
    // Login awal (belum ada MFA) → langsung sukses.
    const first = await login(env, { email: 'ketua1@rt.id', password: PASSWORD });
    expect(first.status).toBe(200);
    const token = first.body.accessToken as string;

    // Setup → dapat secret.
    const setup = await request(env.app).post('/api/akun/mfa/setup').set('Authorization', `Bearer ${token}`).send();
    expect(setup.status).toBe(200);
    const secret = setup.body.secret as string;
    expect(secret).toBeTruthy();
    expect(setup.body.otpauthUrl).toContain('otpauth://');

    // Aktifkan dengan kode valid.
    const enable = await request(env.app).post('/api/akun/mfa/aktifkan').set('Authorization', `Bearer ${token}`).send({ code: totp(secret) });
    expect(enable.status).toBe(200);
    expect(enable.body.enabled).toBe(true);

    // Login tanpa kode → ditolak dengan MFA_DIPERLUKAN.
    const noCode = await login(env, { email: 'ketua1@rt.id', password: PASSWORD });
    expect(noCode.status).toBe(401);
    expect(noCode.body.error.code).toBe('MFA_DIPERLUKAN');

    // Login dengan kode salah → ditolak.
    const badCode = await login(env, { email: 'ketua1@rt.id', password: PASSWORD, code: '000000' });
    expect(badCode.status).toBe(401);
    expect(badCode.body.error.code).toBe('MFA_SALAH');

    // Login dengan kode benar → sukses.
    const okCode = await login(env, { email: 'ketua1@rt.id', password: PASSWORD, code: totp(secret) });
    expect(okCode.status).toBe(200);
    expect(okCode.body.accessToken).toBeTruthy();
  });

  it('warga biasa tidak boleh mengakses endpoint MFA', async () => {
    const res = await login(env, { email: 'warga1@rt.id', password: PASSWORD });
    const token = res.body.accessToken as string;
    const setup = await request(env.app).post('/api/akun/mfa/setup').set('Authorization', `Bearer ${token}`).send();
    expect(setup.status).toBe(403);
  });

  it('nonaktifkan MFA memerlukan kata sandi benar', async () => {
    const res = await login(env, { email: 'ketua1@rt.id', password: PASSWORD });
    const token = res.body.accessToken as string;
    const setup = await request(env.app).post('/api/akun/mfa/setup').set('Authorization', `Bearer ${token}`).send();
    await request(env.app).post('/api/akun/mfa/aktifkan').set('Authorization', `Bearer ${token}`).send({ code: totp(setup.body.secret) });

    const wrong = await request(env.app).post('/api/akun/mfa/nonaktifkan').set('Authorization', `Bearer ${token}`).send({ password: 'salah' });
    expect(wrong.status).toBe(401);

    const ok = await request(env.app).post('/api/akun/mfa/nonaktifkan').set('Authorization', `Bearer ${token}`).send({ password: PASSWORD });
    expect(ok.status).toBe(200);
    expect(ok.body.enabled).toBe(false);
  });
});
