import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { buildTestEnv, PASSWORD, type TestEnv } from './testApp.js';
import { COOKIE_NAME } from '../src/lib/tokens.js';

let env: TestEnv;
beforeEach(async () => {
  env = await buildTestEnv();
});

/** Ambil nilai cookie refresh dari header Set-Cookie. */
function refreshCookie(res: request.Response): string {
  const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
  const found = (raw ?? []).find((c) => c.startsWith(`${COOKIE_NAME}=`));
  expect(found, 'cookie refresh harus di-set').toBeTruthy();
  return found!.split(';')[0]!; // "rt_rt=xxx"
}

describe('Registrasi', () => {
  it('menerima pendaftaran valid -> status PENDING', async () => {
    const res = await request(env.app).post('/api/auth/register').send({
      rtJoinCode: env.ids.rt1JoinCode, email: 'baru@rt.id', password: 'Rahasia#123',
      fullName: 'Warga Baru', nik: '3501010000000099', kk: '3501010000000100',
      phone: '081200001111', agreePrivacy: true,
    });
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('PENDING');
  });

  it('menolak tanpa persetujuan privasi (400)', async () => {
    const res = await request(env.app).post('/api/auth/register').send({
      rtJoinCode: env.ids.rt1JoinCode, email: 'x@rt.id', password: 'Rahasia#123',
      fullName: 'X', nik: '3501010000000099', kk: '3501010000000100',
      phone: '081200001111', agreePrivacy: false,
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDASI');
  });

  it('menolak Kode RT salah (400)', async () => {
    const res = await request(env.app).post('/api/auth/register').send({
      rtJoinCode: 'SALAH-9999', email: 'y@rt.id', password: 'Rahasia#123',
      fullName: 'Yono', nik: '3501010000000099', kk: '3501010000000100',
      phone: '081200001111', agreePrivacy: true,
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('KODE_RT');
  });

  it('menolak email ganda (409)', async () => {
    const res = await request(env.app).post('/api/auth/register').send({
      rtJoinCode: env.ids.rt1JoinCode, email: 'warga1@rt.id', password: 'Rahasia#123',
      fullName: 'Dup', nik: '3501010000000099', kk: '3501010000000100',
      phone: '081200001111', agreePrivacy: true,
    });
    expect(res.status).toBe(409);
  });
});

describe('Login', () => {
  it('berhasil untuk warga ACTIVE', async () => {
    const res = await request(env.app).post('/api/auth/login').send({ email: 'warga1@rt.id', password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeTruthy();
    expect(res.body.user.role).toBe('WARGA');
    refreshCookie(res);
  });

  it('menolak akun PENDING (403)', async () => {
    const res = await request(env.app).post('/api/auth/login').send({ email: 'pending1@rt.id', password: PASSWORD });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('MENUNGGU_VERIFIKASI');
  });

  it('kata sandi salah -> 401', async () => {
    const res = await request(env.app).post('/api/auth/login').send({ email: 'warga1@rt.id', password: 'salah' });
    expect(res.status).toBe(401);
  });

  it('mengunci akun setelah 5 percobaan gagal', async () => {
    for (let i = 0; i < 4; i++) {
      const r = await request(env.app).post('/api/auth/login').send({ email: 'warga1@rt.id', password: 'salah' });
      expect(r.status).toBe(401);
    }
    const r5 = await request(env.app).post('/api/auth/login').send({ email: 'warga1@rt.id', password: 'salah' });
    expect(r5.status).toBe(429);
    expect(r5.body.error.code).toBe('TERKUNCI');
    // Walau kata sandi benar, tetap terkunci.
    const r6 = await request(env.app).post('/api/auth/login').send({ email: 'warga1@rt.id', password: PASSWORD });
    expect(r6.status).toBe(429);
  });
});

describe('Refresh rotation & deteksi reuse', () => {
  it('merotasi refresh token', async () => {
    const login = await request(env.app).post('/api/auth/login').send({ email: 'warga1@rt.id', password: PASSWORD });
    const cookieA = refreshCookie(login);
    const r = await request(env.app).post('/api/auth/refresh').set('Cookie', cookieA);
    expect(r.status).toBe(200);
    expect(r.body.accessToken).toBeTruthy();
    const cookieB = refreshCookie(r);
    expect(cookieB).not.toBe(cookieA);
  });

  it('memakai ulang token lama -> 401 & seluruh family dicabut', async () => {
    const login = await request(env.app).post('/api/auth/login').send({ email: 'warga1@rt.id', password: PASSWORD });
    const cookieA = refreshCookie(login);
    const rot = await request(env.app).post('/api/auth/refresh').set('Cookie', cookieA);
    const cookieB = refreshCookie(rot);

    // Pakai ulang A (sudah dirotasi) -> reuse terdeteksi.
    const reuse = await request(env.app).post('/api/auth/refresh').set('Cookie', cookieA);
    expect(reuse.status).toBe(401);

    // B pun ikut dicabut karena family di-revoke.
    const afterReuse = await request(env.app).post('/api/auth/refresh').set('Cookie', cookieB);
    expect(afterReuse.status).toBe(401);
  });

  it('logout mencabut refresh token', async () => {
    const login = await request(env.app).post('/api/auth/login').send({ email: 'warga1@rt.id', password: PASSWORD });
    const cookieA = refreshCookie(login);
    const out = await request(env.app).post('/api/auth/logout').set('Cookie', cookieA);
    expect(out.status).toBe(204);
    const after = await request(env.app).post('/api/auth/refresh').set('Cookie', cookieA);
    expect(after.status).toBe(401);
  });
});
