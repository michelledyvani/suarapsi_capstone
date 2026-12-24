# Tahap 4 — Dashboard Keuangan `/executive/sie`

Fokus utama: keuangan. Akses mengikuti Bagian 2 (KETUA_RT RT-sendiri; KETUA_RW rekap 5 RT hanya baca; WARGA/PENGURUS 403 termasuk API & ekspor).

## 6 KPI (Aman / Waspada / Bahaya)

Setiap KPI mengembalikan `value`, `display`, `label`, `unit`, `formula`, dan `thresholds`.

| KPI | Rumus | Ambang |
| --- | --- | --- |
| Tingkat Penagihan | lunas ÷ total tagihan (periode) | AMAN ≥85%, WASPADA 60–85%, BAHAYA <60% |
| Rasio Tunggakan | (terlambat+belum) ÷ total | AMAN ≤15%, WASPADA 15–40%, BAHAYA >40% |
| Likuiditas Kas | saldo total ÷ rata-rata pengeluaran bln (6 bln) | AMAN ≥3 bln, WASPADA 1–3, BAHAYA <1 |
| Kecukupan Dana Darurat | saldo Darurat ÷ (KK × Rp100.000) | AMAN ≥1, WASPADA 0,5–1, BAHAYA <0,5 |
| Antrean Verifikasi | jumlah bukti menunggu | AMAN ≤5, WASPADA 6–20, BAHAYA >20 |
| Arus Kas Bersih | (masuk−keluar) ÷ masuk (bln) | AMAN ≥0%, WASPADA −25–0%, BAHAYA <−25% |

## Drill-down keuangan (jalur 1 dari 3)

`RT › blok/kantong › tagihan atau mutasi`:
- `/sie/keuangan` → saldo 4 kantong + rekap tingkat penagihan per blok (A–F).
- `/sie/keuangan/tagihan` → daftar tagihan (filter blok), server-side pagination.
- `/sie/keuangan/mutasi` → daftar mutasi (filter kantong).

(Jalur Presensi & Aduan ditambahkan pada Tahap 5 sesuai urutan Bagian 8.)

## Proyeksi kas 6 bulan

`/sie/proyeksi-kas` → tiga skenario (terbaik/dasar/terburuk) dari rata-rata arus kas bersih 6 bulan: `saldo(bulan m) = saldo awal + arusBersih_skenario × m`.

## Ekspor ber-checksum

`/sie/export?format=csv|pdf` → berkas CSV atau PDF (dibuat tanpa dependensi native), dengan **checksum SHA-256** di header `X-Checksum-SHA256` (checksum = hash dari byte berkas yang dikirim).

## Live reflection

KPI & drill-down dihitung **live-query** setiap request (bukan membaca cache), sehingga transaksi baru dari `/keuangan` langsung tercermin di `/executive/sie`. (`FactRtMetric` tetap tersedia di skema untuk snapshot historis bila diperlukan nanti.)

## Hasil tes (dijalankan di sini)

`npm test` → **53/53 lulus** (+12 Tahap 4):

| Cakupan |
| --- |
| WARGA & PENGURUS → 403 di `/sie` **dan** `/sie/export` |
| KETUA_RT: 6 KPI (label ∈ {AMAN,WASPADA,BAHAYA}, `formula`, `thresholds`), scope RT sendiri |
| KETUA_RW: scope RW, daftar per-RT, read-only |
| KETUA_RT drill-down RT lain → 403 |
| **Live**: penagihan 0 → 1 (AMAN) & saldo OPERASIONAL 15.000 setelah persetujuan bayar |
| drill-down kantong+blok & tagihan; proyeksi 6 bln × 3 skenario |
| **Ekspor CSV & PDF: checksum header = SHA-256(body)**, PDF diawali `%PDF` |

Typecheck seluruh graf non-Prisma **EXIT=0**.

## Catatan

- Repo Prisma & server tetap **belum dijalankan terhadap database** di lingkungan ini (host engine Prisma diblokir); `DashboardRepo` versi Prisma memakai `groupBy`/`aggregate` live yang setara dengan versi in-memory yang diuji. Jalankan `npm run db:migrate && npm run db:seed` lalu `npm run dev:backend` di mesin Anda — data seed sudah berisi tagihan & mutasi 2022–2026 sehingga KPI & proyeksi langsung terisi.
- UI dashboard (frontend) menyusul pada tahap halaman fitur.

## Belum dikerjakan (tahap berikutnya)

- Tahap 5: akun/biodata (buka NIK + password ulang), kegiatan + RSVP + QR HMAC, pengumuman SSE, arsip rapat, aduan (+drill-down & proyeksi keterlambatan di dashboard), surat + verifikasi QR, transparansi publik, serta drill-down presensi & aduan.
- Tahap 6: testing final (RTL/Playwright/k6), Docker, GitHub Actions.
