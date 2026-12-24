# Tahap 1 — Setup, Schema, Seed

## Yang dikerjakan

1. **Monorepo** (npm workspaces): `backend/` + `frontend/`, `.gitignore`, `.env.example`, skrip npm root.
2. **Skema Prisma (3NF)** — 19 model:
   `RT`, `User`, `RefreshToken`, `BiodataCorrection`, `CashPocket`, `DuesBill`, `DuesPaymentProof`, `CashMutation`, `Event`, `EventRsvp`, `EventAttendance`, `Announcement`, `AnnouncementRead`, `MeetingArchive`, `Complaint`, `ComplaintUpvote`, `LetterRequest`, `AuditLog`, `FactRtMetric`.
   - Uang = `BigInt` (integer rupiah).
   - `User.rtId` nullable: **null wajib** untuk `KETUA_RW`, **wajib terisi** untuk role lain (divalidasi di seed; akan divalidasi juga di service pada Tahap 2).
   - NIK/KK/HP sebagai `Bytes` terenkripsi + `nikBlindIndex` unik.
   - Index komposit pada tabel besar: `DuesBill` (`userId,status` / `status,dueDate` / `periodYear,periodMonth`), `CashMutation` (`pocketId,occurredAt`), `AuditLog` (`entity,entityId` / `rtId,createdAt`).
   - 4 kantong kas per RT, `DuesBill` unik per `userId+period+pos`, `ComplaintUpvote` unik per akun.
3. **Pustaka keamanan**
   - `src/lib/crypto.ts` — AES-256-GCM (IV acak per record + authTag + keyVersion + key-ring untuk rotasi) + blind index HMAC-SHA256.
   - `src/lib/audit.ts` — hash-chain SHA-256 dengan JSON kanonik + `verifyChain()`.
   - `src/lib/finance.ts` — perhitungan saldo kas berjalan (clamp pengeluaran agar saldo ≥ 0).
4. **Seed** `prisma/seed.ts` — data sintetis 2022–2026 via `createMany` (batch 5.000).
5. **Server minimal** — Express + Helmet + CORS whitelist + rate-limit + Swagger (`/api/docs`) + `/api/health` (cek DB `SELECT 1`) + global error handler berpesan ramah.
6. **Frontend scaffold** — Vite + React 18 + Tailwind v4 (Inter, focus ring, area sentuh, mode teks besar) + TanStack Query, menampilkan status `/api/health`.

## Hasil verifikasi (dijalankan di sandbox)

| Pemeriksaan | Hasil |
| --- | --- |
| Pustaka crypto/audit/finance — 19 asersi | **LULUS** (roundtrip enkripsi, IV acak, authTag deteksi manipulasi, blind index unik & deterministik, rantai audit valid + deteksi manipulasi, invarian saldo) |
| Seed dijalankan penuh (logika generasi) | **194.454 baris** (≥ 100.000) |
| Distribusi tagihan | LUNAS 75,1% · TERLAMBAT 15,1% · BELUM 9,8% · (MENUNGGU 0,1%) |
| Saldo tiap kantong = total mutasi, ≥ 0 | **20/20 kantong LULUS** |
| Blind index NIK unik | **302/302 user** |
| Typecheck modul inti (env, crypto, audit, finance, error, swagger) | **LULUS** |
| Build frontend (tsc + Vite + Tailwind v4) | **LULUS** |

Rincian jumlah baris: `DuesBill` 72.000 · `CashMutation` 54.582 · `DuesPaymentProof` 54.078 · `AnnouncementRead` 4.948 · `AuditLog` 2.947 · `EventRsvp` 2.701 · `EventAttendance` 1.049 · `ComplaintUpvote` 636 · `FactRtMetric` 605 · `User` 302 · lainnya.

## Catatan

- **`prisma generate` / `migrate` / `db:seed` belum dijalankan terhadap database** di lingkungan pembuatan karena host unduhan engine Prisma (`binaries.prisma.sh`) diblokir di sana. Di mesin Anda ketiganya berjalan normal (lihat `README.md` bagian 3). Logika seed sudah diverifikasi penuh memakai stub (tanpa engine), jadi yang tersisa hanya lapisan insert Prisma.
- PostgreSQL 16 lokal sudah diuji merespons `SELECT 1` untuk `/api/health`.

## Belum dikerjakan (tahap berikutnya)

- Tahap 2: auth & role (login, refresh rotation, RBAC, verifikasi warga).
- Tahap 3: iuran & kas (tagihan massal, bukti bayar, verifikasi anti double-approve).
- Tahap 4: dashboard keuangan `/executive/sie` (6 KPI, drill-down, proyeksi, ekspor).
- Tahap 5: fitur lanjutan (akun/biodata, kegiatan+QR, pengumuman SSE, arsip, aduan, surat, transparansi).
- Tahap 6: testing final (Vitest/Supertest/RTL/Playwright/k6), Docker, GitHub Actions.
