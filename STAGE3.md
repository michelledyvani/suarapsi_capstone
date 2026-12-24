# Tahap 3 — Iuran & Kas

## Fitur

- **Tagihan massal** (`POST /api/admin/keuangan/tagihan/generate`): membuat 4 pos iuran (Kas RT, Kebersihan, Keamanan, Sosial) untuk semua warga **ACTIVE** ber-houseCode di RT pada periode tertentu; idempoten (`createMany` + `skipDuplicates`, unik `userId+period+pos`).
- **Tagihan warga** (`GET /api/keuangan/tagihan`): hanya milik sendiri; status berlabel ramah ("Belum Dibayar", "Terlambat", "Sedang Dicek Pengurus", "Sudah Lunas").
- **Unggah bukti bayar** (`POST /api/keuangan/tagihan/:id/bukti`): QRIS/transfer/tunai; **validasi magic-byte** (menolak berkas yang mengaku gambar), **hapus EXIF/metadata** (JPEG APPn & COM, PNG tEXt/zTXt/iTXt/eXIf/tIME), batas **2 MB** (multer), simpan di `backend/uploads`. Mengubah status tagihan → "Sedang Dicek".
- **Unduh berkas** (`GET /api/keuangan/bukti/:id/file`): cek akses — pemilik, pengurus/ketua RT ybs, atau KETUA_RW (baca); selain itu 403. Path di-`basename` (anti path-traversal).
- **Verifikasi** (`POST /api/admin/keuangan/bukti/:id/verifikasi`): dalam satu `prisma.$transaction` dengan **CAS anti double-approve** — `updateMany where status=MENUNGGU`; bila 0 baris berubah → sudah diproses (409). Saat setuju: buat mutasi MASUK + perbarui saldo kantong + tagihan → LUNAS, semua atomik. Pos → kantong: Kas RT/Kebersihan/Keamanan → Operasional, Sosial → Sosial/Kematian.
- **Pengeluaran kas** (`POST /api/admin/keuangan/pengeluaran`): mutasi KELUAR; ditolak bila melebihi saldo (saldo tak pernah negatif).
- **Saldo & mutasi** (`GET .../kas`, `GET .../mutasi`): server-side pagination.

Semua aksi mengubah data dicatat ke **audit hash-chain** (proof_submitted, verified, rejected, expense, dues.generated). Scope RT & kepemilikan ditegakkan (cegah IDOR lintas RT).

## Arsitektur

`FinanceRepo` (interface) + implementasi **Prisma** (produksi) dan **in-memory** (uji). `financeService` memegang aturan bisnis, kepemilikan, scope RT, audit, dan konversi `BigInt → Number` untuk JSON.

## Hasil tes (dijalankan di sini)

`npm test` → **41/41 lulus** (+13 dari Tahap 1–2):

| Berkas | Cakupan baru |
| --- | --- |
| `finance.test.ts` (9) | warga lihat tagihan sendiri saja; **tolak unggahan non-gambar (magic-byte)**; unduh berkas (pemilik 200 / lain 403); **ANTI double-approve paralel → 200+409, saldo tepat 15.000, 1 mutasi**; **IDOR lintas RT → 404**; pengeluaran kurangi saldo; **pengeluaran > saldo → 400**; tagihan massal → 4 tagihan; WARGA ke /admin/keuangan → 403 |
| `imageSanitize.test.ts` (4) | deteksi JPEG/PNG; tolak non-gambar; **EXIF (APP1) terhapus dari JPEG**; **tEXt terhapus dari PNG** |

Typecheck seluruh graf non-Prisma **EXIT=0**.

## Catatan

- Seperti tahap sebelumnya, repo Prisma & server **belum dijalankan terhadap database** di lingkungan pembuatan (host engine Prisma diblokir). Jalankan `npm run db:migrate && npm run db:seed` lalu `npm run dev:backend` di mesin Anda. Semua logika keuangan diverifikasi penuh via repo in-memory + Supertest; implementasi Prisma `approveProof` memakai `$transaction` + `updateMany` CAS yang setara dengan versi in-memory yang diuji.
- UI keuangan (frontend) menyusul pada tahap halaman fitur.

## Belum dikerjakan (tahap berikutnya)

- Tahap 4: dashboard `/executive/sie` — 6 KPI (Aman/Waspada/Bahaya), 3 drill-down, proyeksi kas 6 bulan & keterlambatan aduan, ekspor PDF (checksum SHA-256) + CSV.
- Tahap 5: akun/biodata, kegiatan+QR, pengumuman SSE, arsip rapat, aduan, surat, transparansi.
- Tahap 6: testing final (RTL/Playwright/k6), Docker, GitHub Actions.
