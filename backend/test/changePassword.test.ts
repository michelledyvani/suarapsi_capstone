import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { buildTestEnv, PASSWORD, type TestEnv } from './testApp.js';

const EMAIL = 'warga1@rt.id';
const NEWPASS = 'KataSandiBaru#2026';

async function login(env: TestEnv, password: string) {
  return request(env.app).post('/api/auth/login').send({ email: EMAIL, password });
}

describe('Ganti kata sandi', () => {
  let env: TestEnv;
  beforeEach(async () => { env = await buildTestEnv(); });

  it('menolak bila kata sandi lama salah (401) dan tidak mengubah apa pun', async () => {
    const t = (await login(env, PASSWORD)).body.accessToken as string;
    const res = await request(env.app).patch('/api/akun/password')
      .set('Authorization', `Bearer ${t}`)
      .send({ currentPassword: 'salahsalah', newPassword: NEWPASS });
    expect(res.status).toBe(401);
    // kata sandi lama masih berlaku
    expect((await login(env, PASSWORD)).status).toBe(200);
  });

  it('menolak bila kata sandi baru < 8 karakter (400)', async () => {
    const t = (await login(env, PASSWORD)).body.accessToken as string;
    const res = await request(env.app).patch('/api/akun/password')
      .set('Authorization', `Bearer ${t}`)
      .send({ currentPassword: PASSWORD, newPassword: 'pendek' });
    expect(res.status).toBe(400);
  });

  it('menolak bila kata sandi baru sama dengan lama (400)', async () => {
    const t = (await login(env, PASSWORD)).body.accessToken as string;
    const res = await request(env.app).patch('/api/akun/password')
      .set('Authorization', `Bearer ${t}`)
      .send({ currentPassword: PASSWORD, newPassword: PASSWORD });
    expect(res.status).toBe(400);
  });

  it('sukses: sandi lama ditolak, sandi baru diterima, dan sesi lama dicabut', async () => {
    const first = await login(env, PASSWORD);
    const t = first.body.accessToken as string;
    const oldCookie = first.headers['set-cookie'];

    const res = await request(env.app).patch('/api/akun/password')
      .set('Authorization', `Bearer ${t}`)
      .send({ currentPassword: PASSWORD, newPassword: NEWPASS });
    expect(res.status).toBe(200);

    // sandi lama tak berlaku, sandi baru berlaku
    expect((await login(env, PASSWORD)).status).toBe(401);
    expect((await login(env, NEWPASS)).status).toBe(200);

    // refresh token lama sudah dicabut → tak bisa perpanjang sesi
    if (oldCookie) {
      const refresh = await request(env.app).post('/api/auth/refresh').set('Cookie', oldCookie);
      expect(refresh.status).toBe(401);
    }
  });
});
