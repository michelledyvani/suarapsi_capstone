import { describe, it, expect, beforeEach } from 'vitest';
import { createHash } from 'node:crypto';
import request from 'supertest';
import { buildTestEnv, PASSWORD, type TestEnv } from './testApp.js';

let env: TestEnv;
beforeEach(async () => {
  env = await buildTestEnv();
});

const PERIOD = '2026-12';
const PNG_1x1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAAMBAQDJ/pLvAAAAAElFTkSuQmCC',
  'base64',
);
async function token(email: string): Promise<string> {
  const res = await request(env.app).post('/api/auth/login').send({ email, password: PASSWORD });
  return res.body.accessToken as string;
}
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
function binaryParser(res: request.Response, cb: (err: Error | null, body: Buffer) => void) {
  const chunks: Buffer[] = [];
  res.on('data', (c: Buffer) => chunks.push(c));
  res.on('end', () => cb(null, Buffer.concat(chunks)));
}
async function payBill1() {
  const wt = await token('warga1@rt.id');
  const up = await request(env.app).post(`/api/keuangan/tagihan/${env.ids.bill1}/bukti`).set(auth(wt))
    .field('method', 'TRANSFER').attach('file', PNG_1x1, 'b.png');
  const kt = await token('ketua1@rt.id');
  await request(env.app).post(`/api/admin/keuangan/bukti/${up.body.id}/verifikasi`).set(auth(kt)).send({ decision: 'APPROVE' });
}

describe('Akses /executive/sie (Bagian 2)', () => {
  it('WARGA ditolak 403', async () => {
    const r = await request(env.app).get('/api/executive/sie').set(auth(await token('warga1@rt.id')));
    expect(r.status).toBe(403);
  });
  it('PENGURUS ditolak 403', async () => {
    const r = await request(env.app).get('/api/executive/sie').set(auth(await token('pengurus1@rt.id')));
    expect(r.status).toBe(403);
  });
  it('WARGA ditolak mengekspor (403)', async () => {
    const r = await request(env.app).get('/api/executive/sie/export?format=csv').set(auth(await token('warga1@rt.id')));
    expect(r.status).toBe(403);
  });
});

describe('KPI & scope', () => {
  it('KETUA_RT: 6 KPI dengan label, rumus, ambang; scope RT sendiri', async () => {
    const r = await request(env.app).get(`/api/executive/sie?period=${PERIOD}`).set(auth(await token('ketua1@rt.id')));
    expect(r.status).toBe(200);
    expect(r.body.scope).toBe('RT');
    expect(r.body.rtId).toBe(env.ids.rt1);
    expect(r.body.kpis).toHaveLength(9);
    for (const k of r.body.kpis) {
      expect(['AMAN', 'WASPADA', 'BAHAYA']).toContain(k.label);
      expect(typeof k.formula).toBe('string');
      expect(k.thresholds).toHaveProperty('aman');
    }
  });

  it('KETUA_RW: scope RW + daftar per-RT, read-only', async () => {
    const r = await request(env.app).get(`/api/executive/sie?period=${PERIOD}`).set(auth(await token('rw@rt.id')));
    expect(r.status).toBe(200);
    expect(r.body.scope).toBe('RW');
    expect(r.body.readOnly).toBe(true);
    expect(r.body.perRt.length).toBe(2); // rt1 & rt2 di fixture
  });

  it('KETUA_RT tidak boleh drill-down RT lain (403)', async () => {
    const r = await request(env.app).get(`/api/executive/sie/keuangan?rtId=${env.ids.rt2}&period=${PERIOD}`).set(auth(await token('ketua1@rt.id')));
    expect(r.status).toBe(403);
  });

  it('transaksi baru langsung tercermin (live): penagihan 0 -> 1', async () => {
    const before = await request(env.app).get(`/api/executive/sie?period=${PERIOD}`).set(auth(await token('ketua1@rt.id')));
    const kpiBefore = before.body.kpis.find((k: { key: string }) => k.key === 'tingkat_penagihan');
    expect(kpiBefore.value).toBe(0);

    await payBill1();

    const after = await request(env.app).get(`/api/executive/sie?period=${PERIOD}`).set(auth(await token('ketua1@rt.id')));
    const kpiAfter = after.body.kpis.find((k: { key: string }) => k.key === 'tingkat_penagihan');
    expect(kpiAfter.value).toBe(1);
    expect(kpiAfter.label).toBe('AMAN');
    expect(after.body.ringkasan.kas.OPERASIONAL).toBe(15000);
  });
});

describe('Drill-down & proyeksi', () => {
  it('KETUA_RW drill-down keuangan RT: kantong + blok', async () => {
    const r = await request(env.app).get(`/api/executive/sie/keuangan?rtId=${env.ids.rt1}&period=${PERIOD}`).set(auth(await token('rw@rt.id')));
    expect(r.status).toBe(200);
    expect(r.body.kantong).toHaveProperty('total');
    expect(Array.isArray(r.body.blok)).toBe(true);
  });

  it('drill-down tagihan menampilkan tagihan warga', async () => {
    const r = await request(env.app).get(`/api/executive/sie/keuangan/tagihan?rtId=${env.ids.rt1}&period=${PERIOD}`).set(auth(await token('ketua1@rt.id')));
    expect(r.status).toBe(200);
    expect(r.body.items.some((b: { id: string }) => b.id === env.ids.bill1)).toBe(true);
  });

  it('proyeksi kas 6 bulan x 3 skenario', async () => {
    const r = await request(env.app).get(`/api/executive/sie/proyeksi-kas?period=${PERIOD}`).set(auth(await token('ketua1@rt.id')));
    expect(r.status).toBe(200);
    expect(r.body.proyeksi.dasar).toHaveLength(6);
    expect(r.body.proyeksi.terbaik).toHaveLength(6);
    expect(r.body.proyeksi.terburuk).toHaveLength(6);
    expect(r.body.proyeksi.dasar[0]).toHaveProperty('bulanKe');
  });
});

describe('Ekspor dengan checksum SHA-256', () => {
  it('CSV: checksum header = sha256(body)', async () => {
    const r = await request(env.app).get(`/api/executive/sie/export?format=csv&period=${PERIOD}`)
      .set(auth(await token('ketua1@rt.id'))).buffer(true).parse(binaryParser);
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toContain('text/csv');
    const sum = createHash('sha256').update(r.body).digest('hex');
    expect(r.headers['x-checksum-sha256']).toBe(sum);
  });

  it('PDF: diawali %PDF & checksum cocok', async () => {
    const r = await request(env.app).get(`/api/executive/sie/export?format=pdf&period=${PERIOD}`)
      .set(auth(await token('ketua1@rt.id'))).buffer(true).parse(binaryParser);
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toContain('application/pdf');
    expect(r.body.subarray(0, 4).toString('latin1')).toBe('%PDF');
    const sum = createHash('sha256').update(r.body).digest('hex');
    expect(r.headers['x-checksum-sha256']).toBe(sum);
  });
});
