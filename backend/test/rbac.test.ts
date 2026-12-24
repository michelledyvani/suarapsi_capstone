import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import { buildTestEnv, PASSWORD, type TestEnv } from './testApp.js';
import { executiveAccess, assertRtScope } from '../src/middleware/rbac.js';
import { AppError } from '../src/middleware/error.js';

let env: TestEnv;
beforeEach(async () => {
  env = await buildTestEnv();
});

async function token(email: string): Promise<string> {
  const res = await request(env.app).post('/api/auth/login').send({ email, password: PASSWORD });
  expect(res.status).toBe(200);
  return res.body.accessToken as string;
}
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

describe('/executive/sie - kontrol akses', () => {
  it('WARGA ditolak (403)', async () => {
    const r = await request(env.app).get('/api/executive/sie').set(auth(await token('warga1@rt.id')));
    expect(r.status).toBe(403);
  });
  it('PENGURUS ditolak (403)', async () => {
    const r = await request(env.app).get('/api/executive/sie').set(auth(await token('pengurus1@rt.id')));
    expect(r.status).toBe(403);
  });
  it('KETUA_RT boleh, scope RT sendiri', async () => {
    const r = await request(env.app).get('/api/executive/sie').set(auth(await token('ketua1@rt.id')));
    expect(r.status).toBe(200);
    expect(r.body.scope).toBe('RT');
    expect(r.body.rtId).toBe(env.ids.rt1);
    expect(r.body.readOnly).toBe(false);
  });
  it('KETUA_RW boleh (baca semua, read-only)', async () => {
    const r = await request(env.app).get('/api/executive/sie').set(auth(await token('rw@rt.id')));
    expect(r.status).toBe(200);
    expect(r.body.scope).toBe('RW');
    expect(r.body.readOnly).toBe(true);
  });
  it('tanpa token -> 401', async () => {
    const r = await request(env.app).get('/api/executive/sie');
    expect(r.status).toBe(401);
  });
});

describe('/admin/warga - hanya KETUA_RT', () => {
  it('WARGA ditolak (403)', async () => {
    const r = await request(env.app).get('/api/admin/warga').set(auth(await token('warga1@rt.id')));
    expect(r.status).toBe(403);
  });
  it('KETUA_RW ditolak (bukan admin RT)', async () => {
    const r = await request(env.app).get('/api/admin/warga').set(auth(await token('rw@rt.id')));
    expect(r.status).toBe(403);
  });
  it('KETUA_RT melihat warga PENDING RT-nya', async () => {
    const r = await request(env.app).get('/api/admin/warga').set(auth(await token('ketua1@rt.id')));
    expect(r.status).toBe(200);
    expect(r.body.items.some((u: { id: string }) => u.id === env.ids.pending1)).toBe(true);
    expect(r.body.items.some((u: { id: string }) => u.id === env.ids.pending2)).toBe(false);
  });
});

describe('Verifikasi warga + IDOR lintas RT', () => {
  it('KETUA_RT tidak bisa verifikasi warga RT lain (404)', async () => {
    const r = await request(env.app)
      .post(`/api/admin/warga/${env.ids.pending2}/verify`)
      .set(auth(await token('ketua1@rt.id')))
      .send({ houseCode: 'W-061', block: 'A' });
    expect(r.status).toBe(404);
  });
  it('KETUA_RT memverifikasi warga RT-nya sendiri', async () => {
    const r = await request(env.app)
      .post(`/api/admin/warga/${env.ids.pending1}/verify`)
      .set(auth(await token('ketua1@rt.id')))
      .send({ houseCode: 'W-059', block: 'F' });
    expect(r.status).toBe(200);
    expect(r.body.user.status).toBe('ACTIVE');
    expect(r.body.user.houseCode).toBe('W-059');
  });
  it('warga yang sudah diverifikasi bisa login', async () => {
    await request(env.app).post(`/api/admin/warga/${env.ids.pending1}/verify`).set(auth(await token('ketua1@rt.id'))).send({});
    const login = await request(env.app).post('/api/auth/login').send({ email: 'pending1@rt.id', password: PASSWORD });
    expect(login.status).toBe(200);
  });
});

describe('Middleware unit', () => {
  const run = (mw: (req: any, res: any, next: any) => void, req: any) => {
    let err: unknown;
    mw(req, {}, (e?: unknown) => { err = e; });
    return err;
  };
  it('executiveAccess: KETUA_RW metode tulis -> HANYA_BACA', () => {
    const err = run(executiveAccess, { user: { role: 'KETUA_RW', rtId: null }, method: 'POST' });
    expect(err).toBeInstanceOf(AppError);
    expect((err as AppError).code).toBe('HANYA_BACA');
  });
  it('executiveAccess: WARGA -> AKSES 403', () => {
    const err = run(executiveAccess, { user: { role: 'WARGA', rtId: 'x' }, method: 'GET' });
    expect((err as AppError).status).toBe(403);
  });
  it('assertRtScope: KETUA_RT lintas RT dilempar; RW lolos', () => {
    expect(() => assertRtScope({ role: 'KETUA_RT', rtId: 'a' }, 'b')).toThrow();
    expect(() => assertRtScope({ role: 'KETUA_RT', rtId: 'a' }, 'a')).not.toThrow();
    expect(() => assertRtScope({ role: 'KETUA_RW', rtId: null }, 'b')).not.toThrow();
  });
});
