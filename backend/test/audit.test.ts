import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { buildTestEnv, PASSWORD, type TestEnv } from './testApp.js';

let env: TestEnv;
beforeEach(async () => {
  env = await buildTestEnv();
});

async function ketuaToken(): Promise<string> {
  const res = await request(env.app).post('/api/auth/login').send({ email: 'ketua1@rt.id', password: PASSWORD });
  return res.body.accessToken as string;
}

describe('/audit/verify', () => {
  it('rantai utuh setelah beberapa aksi -> valid', async () => {
    const t = await ketuaToken(); // login mencatat audit
    await request(env.app).post(`/api/admin/warga/${env.ids.pending1}/verify`).set({ Authorization: `Bearer ${t}` }).send({});
    const r = await request(env.app).get('/api/audit/verify').set({ Authorization: `Bearer ${t}` });
    expect(r.status).toBe(200);
    expect(r.body.valid).toBe(true);
    expect(r.body.checked).toBeGreaterThan(0);
  });

  it('WARGA tidak boleh mengakses verifikasi audit (403)', async () => {
    const login = await request(env.app).post('/api/auth/login').send({ email: 'warga1@rt.id', password: PASSWORD });
    const r = await request(env.app).get('/api/audit/verify').set({ Authorization: `Bearer ${login.body.accessToken}` });
    expect(r.status).toBe(403);
  });

  it('mendeteksi manipulasi payload -> valid=false + brokenSeq', async () => {
    const t = await ketuaToken();
    await request(env.app).post(`/api/admin/warga/${env.ids.pending1}/verify`).set({ Authorization: `Bearer ${t}` }).send({});
    // Rusak payload salah satu baris tanpa memperbarui hash.
    env.store.audit[0]!.payload = { hacked: true };
    const r = await request(env.app).get('/api/audit/verify').set({ Authorization: `Bearer ${t}` });
    expect(r.status).toBe(409);
    expect(r.body.valid).toBe(false);
    expect(r.body.brokenSeq).toBe('1');
  });
});
