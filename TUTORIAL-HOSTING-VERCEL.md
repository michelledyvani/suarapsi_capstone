# Tutorial Lengkap Hosting di Vercel — Frontend + Backend (satu domain)

**Proyek:** Sistem Manajemen RT Digital (SUARAPSI)
**Domain:** `suarapsi.my.id` · **Database:** Neon (Postgres) · **Platform:** Vercel (gratis)

Ikuti dari atas ke bawah. Tidak ada langkah yang boleh dilewati kecuali ditandai *(opsional)*.

---

## Peta arsitektur (biar paham dulu)

```
                    suarapsi.my.id  (1 domain, HTTPS otomatis)
                              │
                 ┌────────────┴─────────────┐
                 │          VERCEL          │
                 │                          │
   Frontend React  ──►  file statis (CDN global, cepat dari mana saja)
   Backend Express ──►  1 serverless function di /api/[...path].ts
                 │                          │
                 └────────────┬─────────────┘
                              │ (Postgres over SSL)
                           NEON  (database, gratis, persisten)
```

- Frontend & backend **satu domain** → tidak perlu subdomain `api.`, tidak ada masalah cookie lintas-domain.
- Bukti bayar disimpan **di database** (bukan disk) → tidak hilang walau server serverless.
- Pengumuman pakai **polling 15 detik** (bukan SSE) → tetap muncul di serverless.

---

## BAGIAN 0 — Prasyarat (sekali saja)

Siapkan 3 akun gratis (login semua pakai GitHub biar gampang):

| Akun | Untuk | Daftar di |
|---|---|---|
| **GitHub** | menyimpan kode | github.com |
| **Vercel** | hosting FE+BE | vercel.com (Continue with GitHub) |
| **Neon** | database Postgres | neon.tech (Continue with GitHub) |

Di laptop juga harus ada:
- **Node.js 20+** → cek: buka terminal, ketik `node -v` (harus `v20` ke atas).
- **Git** → cek: `git -v`.
- Domain **suarapsi.my.id** sudah aktif di IDCloudHost.

> Semua langkah terminal dijalankan dari folder proyek:
> `C:\Users\Michelle Evelyn\suarapsi_capstone`

---

## BAGIAN 1 — Naikkan kode ke GitHub

### 1.1 Buat repo kosong di GitHub
1. Buka github.com → tombol **+** kanan atas → **New repository**.
2. Nama: `suarapsi-capstone` (atau bebas). Pilih **Private**. **Jangan** centang "Add README".
3. Klik **Create repository**. Catat URL-nya, mis. `https://github.com/NAMAKAMU/suarapsi-capstone.git`.

### 1.2 Push dari laptop
Buka terminal di folder proyek, jalankan satu per satu:
```bash
git init
git add .
git commit -m "deploy: siap Vercel"
git branch -M main
git remote add origin https://github.com/NAMAKAMU/suarapsi-capstone.git
git push -u origin main
```
> Kalau `git remote add` bilang "remote origin already exists", ganti baris itu dengan:
> `git remote set-url origin https://github.com/NAMAKAMU/suarapsi-capstone.git`

### 1.3 Pastikan `.env` TIDAK ikut ter-push
File `.gitignore` sudah mengabaikan `.env`, `node_modules/`, `dist/` (sudah dicek — aman). Setelah push, buka repo di GitHub dan **pastikan tidak ada file `.env`** di sana. Kalau ada, hapus dan atur `.gitignore` dulu.

---

## BAGIAN 2 — Siapkan Database di Neon

### 2.1 Buat project + ambil 2 connection string
1. neon.tech → **New Project**. Region: pilih **Singapore** (paling dekat). Nama bebas.
2. Setelah jadi, buka **Dashboard → Connect** (atau **Connection Details**).
3. Ambil **dua** URL (penting — beda!):
   - **Pooled** → ada kata **`-pooler`** di host. Ini untuk `DATABASE_URL`.
   - **Direct** → tanpa `-pooler`. Ini untuk `DIRECT_URL`.
   - Keduanya diakhiri `?sslmode=require`.

### 2.2 Buat tabel + kolom (`prisma db push`)
Schema punya kolom/tabel yang harus disinkron sekali (termasuk kolom `fileData` untuk bukti bayar dan tabel `FactRtMetric` untuk SIE).

1. Di folder proyek, buat file **`backend/.env`** (sementara, JANGAN di-commit) isinya:
   ```
   DATABASE_URL="postgresql://...-pooler...?sslmode=require"
   DIRECT_URL="postgresql://...(direct)...?sslmode=require"
   ```
2. Jalankan:
   ```bash
   cd backend
   npm install
   npx prisma db push
   ```
   Output sukses: *"Your database is now in sync with your Prisma schema."*

### 2.3 Isi data awal (seed)
```bash
npm run db:seed
```
Ini membuat akun demo (Ketua RW, Ketua RT, warga), kantong kas, tagihan, dsb.

> **PENTING — kunci enkripsi.** Seed mengenkripsi NIK/KK/No.HP memakai `ENCRYPTION_KEY` & `BLIND_INDEX_KEY` dari `backend/.env`. **Pasangan kunci yang sama persis** harus dipakai nanti di Vercel (Bagian 4). Kalau kunci di Vercel beda, data terenkripsi tak bisa dibuka. Pakai pasangan kunci yang sudah kukirim di chat untuk kedua tempat.

---

## BAGIAN 3 — Siapkan secret JWT

Butuh 2 secret acak panjang. Di terminal jalankan 2×, simpan hasilnya:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```
- Hasil ke-1 → `JWT_ACCESS_SECRET`
- Hasil ke-2 → `JWT_REFRESH_SECRET`

`ENCRYPTION_KEY` & `BLIND_INDEX_KEY` → pakai nilai base64 32-byte yang sudah kukirim di chat (jangan buat baru kalau DB sudah di-seed dengan kunci itu).

---

## BAGIAN 4 — Import proyek ke Vercel

### 4.1 Tambah project
1. vercel.com → **Add New… → Project**.
2. Pilih repo `suarapsi-capstone` dari daftar GitHub → **Import**.

### 4.2 Pengaturan build
- **Root Directory:** biarkan di **root repo** (jangan pilih `frontend`/`backend`). File `vercel.json` yang mengatur.
- **Framework Preset:** pilih **Other**.
- Build Command / Output Directory: **biarkan kosong** — sudah diatur `vercel.json`:
  - build: `npm run build --workspace=backend && npm run build --workspace=frontend`
  - output: `frontend/dist`
  - function: `api/[...path].ts`

**Jangan klik Deploy dulu** — isi Environment Variables (4.3).

### 4.3 Environment Variables
Buka bagian **Environment Variables**, tambah satu per satu (Environment: pilih **Production**, boleh juga Preview):

| Key | Value |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Neon **pooled** URL (`-pooler`), akhiri `?sslmode=require` |
| `DIRECT_URL` | Neon **direct** URL |
| `JWT_ACCESS_SECRET` | hasil node ke-1 (Bagian 3) |
| `JWT_REFRESH_SECRET` | hasil node ke-2 (Bagian 3) |
| `ENCRYPTION_KEY` | nilai base64 32-byte dari chat |
| `BLIND_INDEX_KEY` | nilai base64 32-byte dari chat |
| `CORS_ORIGINS` | `https://suarapsi.my.id,https://www.suarapsi.my.id` |
| `VITE_API_BASE` | **kosongkan** (jangan diisi — frontend panggil `/api` same-origin) |

Setelah semua terisi → klik **Deploy**. Tunggu build selesai (±1–3 menit).

> Build pertama otomatis menjalankan `npm install` → `prisma generate` (postinstall) → `tsc` backend → `vite build` frontend. Kalau gagal, lihat **Bagian 7 (Troubleshooting)**.

---

## BAGIAN 5 — Pasang domain `suarapsi.my.id`

### 5.1 Tambah domain di Vercel
1. Project → **Settings → Domains → Add**.
2. Ketik `suarapsi.my.id` → Add. Ketik lagi `www.suarapsi.my.id` → Add.
3. Vercel menampilkan target DNS yang harus dipasang.

### 5.2 Set DNS di IDCloudHost
Masuk IDCloudHost → kelola DNS domain `suarapsi.my.id`, set (matikan Proxy/Cloud bila ada):
| Type | Name | Value |
|---|---|---|
| `A` | `@` | `76.76.21.21` |
| `CNAME` | `www` | `cname.vercel-dns.com` |

- **Hapus** record lama `api` (tidak dipakai lagi — backend sudah same-origin).
- Tunggu propagasi (beberapa menit s/d jam). Vercel menerbitkan HTTPS otomatis saat domain "Valid".

---

## BAGIAN 6 — Uji setelah live

Cek berurutan di browser:
1. `https://suarapsi.my.id/api/health` → tampil `{"status":"ok"}`.
2. `https://suarapsi.my.id/` → landing page muncul.
3. **Login** (akun seed, mis. Ketua RT).
4. **Unggah bukti bayar** lalu buka lagi berkasnya → **harus tampil** (bukti simpan-di-DB berhasil).
5. **Pengumuman**: buat baru → muncul di tab warga dalam ≤15 detik (polling).
6. **Log Audit** (login Ketua RT/RW → menu "Log Audit") → banner **VALID** + daftar entri.
7. **Dashboard /executive/sie** → cek tab **Balanced Scorecard** & **Benchmarking**, dan blok **Perlu Tindakan Segera** bila ada KPI BAHAYA.

### 6.1 *(Opsional)* Jalankan ETL + rekonsiliasi sekali
Materialisasi metrik ke tabel `FactRtMetric` + cek kecocokan saldo. Dari laptop (butuh `backend/.env` berisi URL Neon):
```bash
cd backend
npm run etl            # periode berjalan
# atau: npm run etl 2026-12
```
Output menampilkan `recon.status: "VALID"` bila saldo operasional cocok dengan agregat SIE.

---

## BAGIAN 7 — Kalau deploy error (troubleshooting)

| Gejala di log Vercel / browser | Penyebab & solusi |
|---|---|
| `@prisma/client did not initialize` / *engine not found* | Pastikan `DATABASE_URL` terisi & schema punya `binaryTargets = ["native","rhel-openssl-3.0.x"]` (sudah diset). **Redeploy**. |
| Build gagal di `tsc` backend | `prisma generate` tak jalan. Pastikan `backend/package.json` punya `"postinstall": "prisma generate"` (sudah ada) & Install Command = `npm install`. Redeploy. |
| `500` saat login / cookie tak nyangkut | `CORS_ORIGINS` harus **persis** domainmu, dan akses lewat `https://suarapsi.my.id` (bukan IP/preview URL). |
| Bukti bayar yang **lama** tak tampil | Bukti sebelum perubahan ini (dulu di disk) memang tak ada di DB — unggah ulang. Yang baru aman. |
| Fungsi `/api` tidak terbentuk / `/api/health` 404 | Pastikan file `vercel.json` dan `api/[...path].ts` ada di **root repo** (bukan di dalam `frontend`/`backend`). |
| `/api/docs` (Swagger) tak tampil | Wajar di serverless — aset Swagger tak selalu ikut terpaket. Semua endpoint API tetap jalan. Untuk demo Swagger, jalankan backend lokal. |

Kalau masih error, salin pesan dari **Vercel → Deployments → (klik build) → Logs** dan kirim ke aku.

---

## BAGIAN 8 — Update kode selanjutnya

Setiap kali ada perubahan kode:
```bash
git add .
git commit -m "pesan perubahan"
git push
```
Vercel otomatis build & deploy versi baru. **Kalau mengubah schema Prisma**, jalankan lagi `npx prisma db push` dari laptop (Bagian 2.2) sebelum/sesudah push.

---

## Ringkas batasan serverless (jujur, biar siap ditanya dosen)
1. Pengumuman muncul lewat refresh otomatis 15 dtk (bukan push instan).
2. Fungsi backend jalan di region US; frontend tetap cepat via CDN global (latency API dari Asia ~200–300ms — aman untuk demo).
3. Cold start 1–2 dtk pada request pertama setelah idle.
4. Lampiran dosen menyarankan Render + Supabase/Cloudinary; pendekatan kita (Vercel + bukti di DB Neon) **memenuhi tujuan yang sama** (bukti persisten), hanya caranya beda.
