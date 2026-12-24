# Sistem Manajemen RT Digital

Monorepo untuk 1 RW (5 RT, 60 KK/RT, total 300 KK, Blok A-F, kode warga `W-001`..`W-300`). Dapat dijalankan lokal.

- **backend/** — Node.js + Express + TypeScript (tsx) + Prisma + PostgreSQL (Neon) + Zod + Argon2id + JWT + Helmet + CORS whitelist + rate-limit + Swagger (`/api/docs`) + `/api/health`.
- **frontend/** — React 18 + Vite + TypeScript + Tailwind CSS v4 + Zustand + TanStack Query + Recharts + Lucide.

> **Status: Tahap 1 selesai** — setup monorepo, skema database (3NF), dan seed data sintetis (>100.000 baris). Autentikasi, iuran, dashboard, dan fitur lanjutan dibangun pada tahap berikutnya.

---

## Prasyarat

- Node.js LTS (>= 20)
- Akun [Neon](https://neon.tech) (PostgreSQL) — atau PostgreSQL lokal
- Windows PowerShell (perintah di bawah memakai PowerShell)

## 1. Instalasi

```powershell
# dari folder root repo
npm install
```

Perintah ini memasang dependensi backend dan frontend sekaligus (npm workspaces).

## 2. Konfigurasi environment (backend)

```powershell
# salin contoh env
Copy-Item backend\.env.example backend\.env

# buat 4 kunci acak (jalankan 4x, tempel ke .env)
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Isi di `backend\.env`:

- `DATABASE_URL` & `DIRECT_URL` — connection string dari Neon (pooled untuk `DATABASE_URL`, direct untuk `DIRECT_URL`).
- `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `ENCRYPTION_KEY`, `BLIND_INDEX_KEY` — masing-masing dari hasil perintah di atas.
- `DEMO_PASSWORD` — password untuk akun demo.

## 3. Database: generate, migrasi, seed

```powershell
cd backend
npm run db:generate      # prisma generate (unduh engine Prisma sekali)
npm run db:migrate       # prisma migrate dev  -> buat tabel
npm run db:seed          # isi data sintetis (>100.000 baris, 2022-2026)
cd ..
```

Seed menampilkan ringkasan: total baris, distribusi tagihan (~75% lunas / 15% terlambat / 10% belum), dan daftar akun demo. Seed akan gagal (sengaja) bila total baris < 100.000.

> Reset total bila perlu: `npm run db:reset` (hapus + migrasi ulang + seed).

## 4. Menjalankan

```powershell
# dua terminal terpisah:
npm run dev:backend      # http://localhost:4000  (docs: /api/docs, health: /api/health)
npm run dev:frontend     # http://localhost:5173
```

Frontend mem-proxy `/api` ke backend saat pengembangan. Buka `http://localhost:5173` — halaman akan menampilkan status layanan & koneksi database.

## Akun demo

Semua memakai `DEMO_PASSWORD` dari `.env`:

| Email            | Role      | Keterangan                       |
| ---------------- | --------- | -------------------------------- |
| `warga@rt.id`    | WARGA     | Warga RT 01                      |
| `pengurus@rt.id` | PENGURUS  | Pengurus RT 01                   |
| `ketua@rt.id`    | KETUA_RT  | Ketua RT 01                      |
| `rw@rt.id`       | KETUA_RW  | Rekap 5 RT (hanya baca), `rtId` null |
| `pending@rt.id`  | WARGA     | Status PENDING (belum diverifikasi) |

> Login belum aktif pada Tahap 1 — akun ini dipakai mulai Tahap 2 (auth & role).

## Struktur

```
rt-digital/
├─ backend/
│  ├─ prisma/
│  │  ├─ schema.prisma        # 19 model, 3NF, index komposit, uang = BigInt rupiah
│  │  └─ seed.ts              # data sintetis 2022-2026 via createMany
│  └─ src/
│     ├─ config/              # env (Zod), swagger
│     ├─ lib/                 # crypto (AES-256-GCM + blind index), audit (hash-chain), finance, prisma
│     ├─ middleware/          # error handler (pesan ramah)
│     ├─ routes/              # health (+ fitur pada tahap berikutnya)
│     ├─ controllers/ services/ repositories/   # lapisan (diisi tahap berikutnya)
│     └─ app.ts, server.ts
└─ frontend/                  # Vite + React + Tailwind v4 (scaffold)
```

## Keamanan data (sudah terpasang di Tahap 1)

- **NIK / KK / HP** dienkripsi **AES-256-GCM** (IV acak per record + authTag + `keyVersion` untuk rotasi kunci).
- **Blind index** `HMAC-SHA256` untuk mencari/menjaga keunikan NIK tanpa dekripsi.
- **Audit log hash-chain SHA-256** (setiap baris terikat ke baris sebelumnya; manipulasi terdeteksi).

Rincian tahapan & verifikasi ada di `STAGE1.md`.
