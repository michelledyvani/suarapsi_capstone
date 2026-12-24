import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { buildTestEnv, PASSWORD, type TestEnv } from './testApp.js';

let env: TestEnv;
beforeEach(async () => {
  env = await buildTestEnv();
});

async function token(email: string): Promise<string> {
  const res = await request(env.app).post('/api/auth/login').send({ email, password: PASSWORD });
  return res.body.accessToken as string;
}
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

// PNG 1x1 valid (untuk uji unggah bukti bayar)
const PNG_1x1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAAMBAQDJ/pLvAAAAAElFTkSuQmCC',
  'base64',
);

describe('Tagihan warga', () => {
  it('warga hanya melihat tagihannya sendiri', async () => {
    const r = await request(env.app).get('/api/keuangan/tagihan').set(auth(await token('warga1@rt.id')));
    expect(r.status).toBe(200);
    const ids = r.body.items.map((b: { id: string }) => b.id);
    expect(ids).toContain(env.ids.bill1);
    expect(ids).not.toContain(env.ids.bill2);
    expect(r.body.items[0].statusLabel).toBe('Belum Dibayar');
  });
});

describe('Unggah bukti & verifikasi', () => {
  async function submitProof(): Promise<string> {
    const t = await token('warga1@rt.id');
    const r = await request(env.app)
      .post(`/api/keuangan/tagihan/${env.ids.bill1}/bukti`)
      .set(auth(t))
      .field('method', 'TRANSFER')
      .attach('file', PNG_1x1, 'bukti.png');
    expect(r.status).toBe(201);
    return r.body.id as string;
  }

  it('menolak unggahan bukan gambar (magic-byte)', async () => {
    const t = await token('warga1@rt.id');
    const r = await request(env.app)
      .post(`/api/keuangan/tagihan/${env.ids.bill1}/bukti`)
      .set(auth(t))
      .field('method', 'TRANSFER')
      .attach('file', Buffer.from('ini bukan gambar'), 'palsu.png');
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe('BERKAS');
  });

  it('pemilik dapat mengunduh berkas; orang lain 403', async () => {
    const proofId = await submitProof();
    const owner = await request(env.app).get(`/api/keuangan/bukti/${proofId}/file`).set(auth(await token('warga1@rt.id')));
    expect(owner.status).toBe(200);
    const other = await request(env.app).get(`/api/keuangan/bukti/${proofId}/file`).set(auth(await token('warga2@rt.id')));
    expect(other.status).toBe(403);
  });

  it('ANTI double-approve: dua persetujuan paralel -> hanya 1 sukses', async () => {
    const proofId = await submitProof();
    const kt = await token('ketua1@rt.id');
    const [a, b] = await Promise.all([
      request(env.app).post(`/api/admin/keuangan/bukti/${proofId}/verifikasi`).set(auth(kt)).send({ decision: 'APPROVE' }),
      request(env.app).post(`/api/admin/keuangan/bukti/${proofId}/verifikasi`).set(auth(kt)).send({ decision: 'APPROVE' }),
    ]);
    const statuses = [a.status, b.status].sort();
    expect(statuses).toEqual([200, 409]);

    // Saldo kantong = tepat satu mutasi masuk (15.000).
    const kas = await request(env.app).get('/api/admin/keuangan/kas').set(auth(kt));
    const ops = kas.body.items.find((p: { type: string }) => p.type === 'OPERASIONAL');
    expect(ops.balance).toBe(15000);
    const mut = await request(env.app).get('/api/admin/keuangan/mutasi').set(auth(kt));
    expect(mut.body.total).toBe(1);
  });

  it('verifikasi lintas RT ditolak (IDOR -> 404)', async () => {
    // Bukti milik warga RT 2.
    const proof = await env.repos.financeRepo.createProof({
      billId: env.ids.bill2, userId: env.ids.warga2, method: 'TRANSFER', amount: 15_000n,
      filePath: 'x.png', fileMime: 'image/png',
    });
    const r = await request(env.app)
      .post(`/api/admin/keuangan/bukti/${proof.id}/verifikasi`)
      .set(auth(await token('ketua1@rt.id')))
      .send({ decision: 'APPROVE' });
    expect(r.status).toBe(404);
  });
});

describe('Pengeluaran kas', () => {
  async function fundOperasional(): Promise<string> {
    // Danai kantong lewat persetujuan bukti bayar warga1.
    const t = await token('warga1@rt.id');
    const up = await request(env.app)
      .post(`/api/keuangan/tagihan/${env.ids.bill1}/bukti`).set(auth(t))
      .field('method', 'TUNAI').attach('file', PNG_1x1, 'b.png');
    const kt = await token('ketua1@rt.id');
    await request(env.app).post(`/api/admin/keuangan/bukti/${up.body.id}/verifikasi`).set(auth(kt)).send({ decision: 'APPROVE' });
    return kt;
  }

  it('mencatat pengeluaran & mengurangi saldo', async () => {
    const kt = await fundOperasional(); // saldo OPERASIONAL = 15.000
    const r = await request(env.app).post('/api/admin/keuangan/pengeluaran').set(auth(kt))
      .send({ pocketType: 'OPERASIONAL', amount: 5000, description: 'Beli ATK' });
    expect(r.status).toBe(201);
    expect(r.body.mutation.balanceAfter).toBe(10000);
  });

  it('menolak pengeluaran melebihi saldo (400)', async () => {
    const kt = await fundOperasional();
    const r = await request(env.app).post('/api/admin/keuangan/pengeluaran').set(auth(kt))
      .send({ pocketType: 'OPERASIONAL', amount: 999999, description: 'Terlalu besar' });
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe('SALDO_KURANG');
  });
});

describe('Tagihan massal & RBAC', () => {
  it('KETUA_RT membuat tagihan massal untuk warga ACTIVE', async () => {
    const r = await request(env.app).post('/api/admin/keuangan/tagihan/generate')
      .set(auth(await token('ketua1@rt.id'))).send({ period: '2026-11' });
    expect(r.status).toBe(201);
    expect(r.body.created).toBe(8); // 2 warga ber-houseCode (warga1, warga3) x 4 pos
  });

  it('WARGA tidak boleh akses /admin/keuangan (403)', async () => {
    const r = await request(env.app).post('/api/admin/keuangan/pengeluaran')
      .set(auth(await token('warga1@rt.id')))
      .send({ pocketType: 'OPERASIONAL', amount: 1000, description: 'x' });
    expect(r.status).toBe(403);
  });
});
