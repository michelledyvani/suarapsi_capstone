import { describe, it, expect, beforeEach } from 'vitest';
import { createHash } from 'node:crypto';
import request from 'supertest';
import { buildTestEnv, PASSWORD, type TestEnv } from './testApp.js';

let env: TestEnv;
beforeEach(async () => { env = await buildTestEnv(); });

async function token(email: string): Promise<string> {
  const res = await request(env.app).post('/api/auth/login').send({ email, password: PASSWORD });
  return res.body.accessToken as string;
}
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
function binaryParser(res: request.Response, cb: (e: Error | null, b: Buffer) => void) {
  const chunks: Buffer[] = []; res.on('data', (c: Buffer) => chunks.push(c)); res.on('end', () => cb(null, Buffer.concat(chunks)));
}

describe('Akun & NIK', () => {
  it('biodata menyensor NIK', async () => {
    const r = await request(env.app).get('/api/akun').set(auth(await token('warga1@rt.id')));
    expect(r.status).toBe(200);
    expect(r.body.nikMasked).toBe('************9999');
  });
  it('buka NIK: password salah 401, benar 200 + audit', async () => {
    const kt = await token('ketua1@rt.id');
    const bad = await request(env.app).post(`/api/akun/admin/${env.ids.warga1}/buka-nik`).set(auth(kt)).send({ password: 'salah' });
    expect(bad.status).toBe(401);
    const ok = await request(env.app).post(`/api/akun/admin/${env.ids.warga1}/buka-nik`).set(auth(kt)).send({ password: PASSWORD });
    expect(ok.status).toBe(200);
    expect(ok.body.nik).toBe('3501010000009999');
    expect(env.store.audit.some((a) => a.action === 'nik.revealed')).toBe(true);
  });
  it('buka NIK warga RT lain ditolak (404)', async () => {
    const r = await request(env.app).post(`/api/akun/admin/${env.ids.warga2}/buka-nik`).set(auth(await token('ketua1@rt.id'))).send({ password: PASSWORD });
    expect(r.status).toBe(404);
  });
  it('pseudonimisasi menghapus data pribadi', async () => {
    const kt = await token('ketua1@rt.id');
    await request(env.app).post(`/api/akun/admin/${env.ids.warga3}/hapus`).set(auth(kt));
    const bio = await env.repos.accountRepo.getBiodata(env.ids.warga3);
    expect(bio?.fullName).toBe('Warga Dihapus');
    expect(bio?.nikMasked).toBeNull();
  });
  it('WARGA tak boleh buka NIK (403)', async () => {
    const r = await request(env.app).post(`/api/akun/admin/${env.ids.warga1}/buka-nik`).set(auth(await token('warga1@rt.id'))).send({ password: PASSWORD });
    expect(r.status).toBe(403);
  });
});

describe('Kegiatan: RSVP kuota & presensi QR', () => {
  it('RSVP menolak saat kuota penuh', async () => {
    const ev = env.mem.addEvent({ rtId: env.ids.rt1, quota: 1 });
    const a = await request(env.app).post(`/api/kegiatan/${ev.id}/rsvp`).set(auth(await token('warga1@rt.id'))).send({ status: 'HADIR' });
    expect(a.status).toBe(200);
    const b = await request(env.app).post(`/api/kegiatan/${ev.id}/rsvp`).set(auth(await token('pengurus1@rt.id'))).send({ status: 'HADIR' });
    expect(b.status).toBe(409);
  });
  it('presensi QR: token valid check-in, ulang 409, token palsu 400', async () => {
    const ev = env.mem.addEvent({ rtId: env.ids.rt1 });
    const kt = await token('ketua1@rt.id');
    const qr = await request(env.app).get(`/api/kegiatan/${ev.id}/qr`).set(auth(kt));
    expect(qr.status).toBe(200);
    const wt = await token('warga1@rt.id');
    const c1 = await request(env.app).post(`/api/kegiatan/${ev.id}/checkin`).set(auth(wt)).send({ token: qr.body.token });
    expect(c1.status).toBe(200);
    const c2 = await request(env.app).post(`/api/kegiatan/${ev.id}/checkin`).set(auth(wt)).send({ token: qr.body.token });
    expect(c2.status).toBe(409);
    const bad = await request(env.app).post(`/api/kegiatan/${ev.id}/checkin`).set(auth(await token('warga3@rt.id'))).send({ token: '999.deadbeef' });
    expect(bad.status).toBe(400);
  });
  it('presensi manual oleh pengurus', async () => {
    const ev = env.mem.addEvent({ rtId: env.ids.rt1 });
    const r = await request(env.app).post(`/api/kegiatan/${ev.id}/checkin-manual`).set(auth(await token('ketua1@rt.id'))).send({ userId: env.ids.warga3 });
    expect(r.status).toBe(200);
  });
});

describe('Pengumuman', () => {
  it('buat, tampil dengan wa.me, tandai dibaca', async () => {
    const kt = await token('ketua1@rt.id');
    const cr = await request(env.app).post('/api/pengumuman').set(auth(kt)).send({ level: 'PENTING', title: 'Kerja Bakti', body: 'Minggu pagi' });
    expect(cr.status).toBe(201);
    const wt = await token('warga1@rt.id');
    const list = await request(env.app).get('/api/pengumuman').set(auth(wt));
    expect(list.body.items[0].waShareUrl).toContain('wa.me');
    const u1 = await request(env.app).get('/api/pengumuman/unread').set(auth(wt));
    expect(u1.body.unread).toBeGreaterThan(0);
    await request(env.app).post(`/api/pengumuman/${cr.body.id}/baca`).set(auth(wt));
    const u2 = await request(env.app).get('/api/pengumuman/unread').set(auth(wt));
    expect(u2.body.unread).toBe(u1.body.unread - 1);
  });
});

describe('Arsip rapat', () => {
  it('cari notulen', async () => {
    env.mem.addMeeting({ rtId: env.ids.rt1, title: 'Rapat Keamanan', notesText: 'bahas jadwal ronda malam' });
    const wt = await token('warga1@rt.id');
    const hit = await request(env.app).get('/api/arsip-rapat?q=ronda').set(auth(wt));
    expect(hit.body.total).toBe(1);
    const miss = await request(env.app).get('/api/arsip-rapat?q=zzz').set(auth(wt));
    expect(miss.body.total).toBe(0);
  });
});

describe('Aduan', () => {
  it('anonim disembunyikan dari warga lain, terlihat oleh ketua; upvote 1x', async () => {
    const w1 = await token('warga1@rt.id');
    const cr = await request(env.app).post('/api/laporan').set(auth(w1)).send({ category: 'KEAMANAN', title: 'Lampu mati', description: 'gelap', isAnonymous: true, targetHours: 24 });
    expect(cr.status).toBe(201);

    const asWarga3 = await request(env.app).get('/api/laporan').set(auth(await token('warga3@rt.id')));
    expect(asWarga3.body.items[0].pelapor).toBe('Anonim');
    const asKetua = await request(env.app).get('/api/laporan').set(auth(await token('ketua1@rt.id')));
    expect(asKetua.body.items[0].pelapor).not.toBe('Anonim');

    const up1 = await request(env.app).post(`/api/laporan/${cr.body.id}/upvote`).set(auth(await token('warga3@rt.id')));
    expect(up1.status).toBe(200);
    const up2 = await request(env.app).post(`/api/laporan/${cr.body.id}/upvote`).set(auth(await token('warga3@rt.id')));
    expect(up2.status).toBe(409);
  });
  it('target di luar 24/48/72 ditolak', async () => {
    const r = await request(env.app).post('/api/laporan').set(auth(await token('warga1@rt.id'))).send({ category: 'LAINNYA', title: 'x', description: 'y', targetHours: 25 });
    expect(r.status).toBe(400);
  });
});

describe('Surat + verifikasi', () => {
  it('ajukan, setujui (hash), verifikasi publik, unduh PDF cocok', async () => {
    const w1 = await token('warga1@rt.id');
    const req = await request(env.app).post('/api/surat').set(auth(w1)).send({ type: 'DOMISILI', purpose: 'Keperluan bank' });
    expect(req.status).toBe(201);
    const appr = await request(env.app).post(`/api/surat/${req.body.id}/setujui`).set(auth(await token('ketua1@rt.id')));
    expect(appr.status).toBe(200);
    expect(appr.body.hash).toHaveLength(64);

    // verifikasi publik (tanpa auth)
    const ver = await request(env.app).get(`/api/verifikasi-surat/${req.body.code}`);
    expect(ver.status).toBe(200);
    expect(ver.body.valid).toBe(true);
    expect(ver.body.hashSHA256).toBe(appr.body.hash);
    const bad = await request(env.app).get('/api/verifikasi-surat/SRT-TIDAKADA');
    expect(bad.status).toBe(404);

    // PDF deterministik -> checksum = hash tersimpan
    const pdf = await request(env.app).get(`/api/surat/${req.body.id}/pdf`).set(auth(w1)).buffer(true).parse(binaryParser);
    expect(pdf.body.subarray(0, 4).toString('latin1')).toBe('%PDF');
    expect(createHash('sha256').update(pdf.body).digest('hex')).toBe(appr.body.hash);
    expect(pdf.headers['x-checksum-sha256']).toBe(appr.body.hash);
  });
});

describe('Transparansi (publik)', () => {
  it('dapat diakses tanpa login & tanpa data pribadi', async () => {
    const r = await request(env.app).get('/api/transparansi');
    expect(r.status).toBe(200);
    expect(Array.isArray(r.body.perRt)).toBe(true);
    expect(JSON.stringify(r.body)).not.toMatch(/nik|email|passwordHash/i);
  });
});

describe('Dashboard: presensi, aduan, proyeksi aduan', () => {
  it('drill-down presensi', async () => {
    const ev = env.mem.addEvent({ rtId: env.ids.rt1 });
    await request(env.app).post(`/api/kegiatan/${ev.id}/checkin-manual`).set(auth(await token('ketua1@rt.id'))).send({ userId: env.ids.warga1 });
    const r = await request(env.app).get(`/api/executive/sie/presensi?rtId=${env.ids.rt1}`).set(auth(await token('ketua1@rt.id')));
    expect(r.status).toBe(200);
    expect(r.body.acara.length).toBeGreaterThan(0);
    expect(r.body.acara.some((a: { hadir: number }) => a.hadir === 1)).toBe(true);
  });
  it('drill-down aduan per kategori', async () => {
    await request(env.app).post('/api/laporan').set(auth(await token('warga1@rt.id'))).send({ category: 'KEBERSIHAN', title: 'Sampah menumpuk', description: 'di pojok blok', targetHours: 48 });
    const r = await request(env.app).get(`/api/executive/sie/aduan?rtId=${env.ids.rt1}`).set(auth(await token('rw@rt.id')));
    expect(r.status).toBe(200);
    expect(r.body.kategori.some((k: { kategori: string }) => k.kategori === 'KEBERSIHAN')).toBe(true);
  });
  it('proyeksi keterlambatan aduan', async () => {
    const r = await request(env.app).get(`/api/executive/sie/proyeksi-aduan?rtId=${env.ids.rt1}&period=2026-12`).set(auth(await token('ketua1@rt.id')));
    expect(r.status).toBe(200);
    expect(r.body.proyeksi).toHaveLength(3);
    expect(r.body.proyeksi[0]).toHaveProperty('perkiraanTerlambat');
  });
});
