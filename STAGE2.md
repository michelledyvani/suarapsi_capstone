# Tahap 2 — Autentikasi & Role

## Arsitektur

Lapisan sesuai spesifikasi: **routes → controllers → services → repositories**, dengan _dependency injection_ lewat factory. Service bergantung pada **interface repo** (bukan Prisma langsung), sehingga logika bisnis dapat diuji penuh tanpa database.

```
src/
├─ validation/        # skema Zod (register, login, verify warga, pagination)
├─ repositories/
│  ├─ interfaces.ts   # kontrak UserRepo, RtRepo, RefreshTokenRepo, AuditRepo
│  └─ prisma/         # implementasi Prisma (produksi)
├─ services/          # authService, userAdminService, auditService + buildServices()
├─ middleware/        # requireAuth, rbac (requireRole/executiveAccess/assertRtScope), rateLimit (bertingkat)
├─ controllers/       # auth, admin, audit, executive (factory menerima Services)
├─ routes/            # auth, admin, audit, executive, health
├─ container.ts       # composition root produksi (repo Prisma → service)
└─ app.ts             # createApp(services, { pingDb })
test/
├─ inMemoryRepos.ts   # implementasi repo in-memory untuk uji
├─ testApp.ts         # rakit app + data uji
└─ *.test.ts          # Vitest + Supertest
```

## Fitur

- **Register** (`/api/auth/register`): validasi Kode RT + persetujuan privasi wajib; NIK/KK/HP dienkripsi, blind index NIK dicek unik; akun dibuat **PENDING** (terkunci sampai diverifikasi Ketua RT).
- **Login**: Argon2id; access token JWT 15 menit; refresh token di cookie **HttpOnly** (`SameSite=Lax`, `Secure` saat `NODE_ENV=production`); **kunci akun 15 menit setelah 5 gagal**; anti user-enumeration (verifikasi hash dummy saat email tak ada); akun PENDING/ERASED ditolak.
- **Refresh rotation**: setiap refresh menerbitkan token baru di family yang sama & mencabut yang lama; **token lama dipakai ulang → seluruh family dicabut** (indikasi pencurian) + dicatat di audit.
- **RBAC**: `requireRole`, `executiveAccess` (KETUA_RT scope RT sendiri; KETUA_RW baca semua & tolak metode tulis; WARGA/PENGURUS 403), `assertRtScope` (cegah IDOR lintas RT).
- **Verifikasi warga** (`/api/admin/warga`): hanya KETUA_RT, hanya RT-nya sendiri.
- **Audit hash-chain**: `auditService.append` (impl Prisma pakai `pg_advisory_xact_lock` + `max(seq)+1` dalam satu transaksi) & `GET /api/audit/verify`.
- **Rate limit bertingkat**: umum 300/menit, login 10/15 menit, registrasi+refresh 30/15 menit.

## Hasil tes (dijalankan di sini)

`npm test` → **28/28 lulus** (Vitest + Supertest, menembak app sungguhan via repo in-memory):

| Berkas | Cakupan |
| --- | --- |
| `auth.test.ts` (11) | register 201/400/409; Kode RT salah 400; login sukses; PENDING→403; sandi salah→401; **kunci setelah 5 gagal→429**; **rotasi refresh**; **reuse→401 + family dicabut**; logout mencabut token |
| `rbac.test.ts` (14) | /executive/sie: WARGA/PENGURUS 403, KETUA_RT scope sendiri, KETUA_RW read-only; /admin/warga hanya KETUA_RT; **IDOR lintas RT→404**; verifikasi→ACTIVE lalu bisa login; unit middleware |
| `audit.test.ts` (3) | rantai valid; WARGA ditolak 403; **manipulasi payload terdeteksi (brokenSeq)** |

Selain itu: **typecheck seluruh graf non-Prisma `EXIT=0`**.

## Catatan

- Sama seperti Tahap 1, server & repo Prisma **belum dijalankan terhadap database** di lingkungan pembuatan (host engine Prisma diblokir). Jalankan `npm run db:migrate && npm run db:seed` lalu `npm run dev:backend` di mesin Anda (lihat `README.md`). Semua logika auth/RBAC/audit sudah diverifikasi penuh via repo in-memory.
- UI login/halaman frontend menyusul bersama halaman fitur pada tahap berikutnya; frontend Tahap 1 (status layanan) tetap berjalan.

## Belum dikerjakan (tahap berikutnya)

- Tahap 3: iuran & kas (tagihan massal, bukti bayar QRIS/transfer/tunai, verifikasi anti double-approve dalam `prisma.$transaction`, pengeluaran kas).
- Tahap 4: dashboard `/executive/sie` (6 KPI, drill-down, proyeksi, ekspor PDF/CSV).
- Tahap 5: fitur lanjutan. Tahap 6: testing final (RTL/Playwright/k6), Docker, CI.
