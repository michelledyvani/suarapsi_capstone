# Tutorial Hosting RT Digital — Lengkap (0 → Live)

Target akhir:
- **Frontend**: `https://suarapsi.my.id` (Vercel)
- **Backend API**: `https://api.suarapsi.my.id` (Northflank — gratis, tanpa kartu, selalu nyala)
- **Database**: Neon (PostgreSQL)

Susunan: Neon → GitHub → Northflank (backend) → Vercel (frontend) → DNS IDCloudHost → finalisasi & uji.

---

## TAHAP 0 — Akun yang disiapkan
Buat/siapkan akun (semua pakai login GitHub biar cepat):
- GitHub — https://github.com
- Neon — https://neon.tech (sudah punya)
- Northflank — https://northflank.com  (gratis, tanpa kartu kredit)
- Vercel — https://vercel.com
- IDCloudHost — sudah punya (domain `suarapsi.my.id`)

---

## TAHAP 1 — Database Neon (ambil 2 connection string)
1. Buka Neon → project-mu → **Dashboard / Connection Details**.
2. Salin **dua** string:
   - **Pooled** (ada kata `-pooler` di host) → untuk `DATABASE_URL`.
   - **Direct** (tanpa `-pooler`) → untuk `DIRECT_URL`.
   - Pastikan diakhiri `?sslmode=require`.
3. Simpan dulu di Notepad.

> Kalau Neon-mu sudah berisi data lama: **pakai kunci enkripsi yang sama** seperti lokal (lihat Tahap 3). Kalau mau mulai bersih, nanti kita `db push` + seed ulang.

---

## TAHAP 2 — Push kode ke GitHub (repo Private)
1. Di GitHub → **New repository** → nama mis. `rt-digital` → pilih **Private** → Create (jangan centang README/gitignore).
2. Di komputer, buka terminal di folder `suarapsi_capstone`:
   ```
   git init
   git add .
   git commit -m "RT Digital - siap deploy"
   git branch -M main
   git remote add origin https://github.com/USERNAME/rt-digital.git
   git push -u origin main
   ```
   Ganti `USERNAME/rt-digital` sesuai punyamu.
3. Cek di GitHub: pastikan **tidak ada file `.env`** yang ikut (yang boleh ada hanya `.env.example`). `.gitignore` sudah mengatur ini.

---

## TAHAP 3 — Kunci produksi
Pakai nilai ini di Northflank (Tahap 4). Kalau Neon-mu sudah ada data terenkripsi, **ganti `ENCRYPTION_KEY` & `BLIND_INDEX_KEY` dengan yang kamu pakai lokal**; kalau mulai bersih, pakai yang ini:
```
JWT_ACCESS_SECRET=17f3d6f9ad93b7eb2f8d47bf1d7f6efbb06547f3e50c65c10b74892af1ef3a63a8a378c5f71f436f72b6651194d7f20a
JWT_REFRESH_SECRET=43256c650c9a2156df4291f1f08f470faf1bc099d09c262ed1f5d12ae9f7f5432ac91db7c91ff81c033a82457106caa4
ENCRYPTION_KEY=/wv/5X8gM5lrbRs7h4zMYLCN51QWY2uieWATnXA4rTo=
BLIND_INDEX_KEY=8/QZla/eq/Ex8kNWhzGRxkxnRf6EFgDT3lmOERBT5rY=
ENCRYPTION_KEY_VERSION=1
```
(Butuh kunci baru? `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`)

---

## TAHAP 4 — Backend ke Northflank (Dockerfile, gratis)
> Northflank menjalankan backend dari **Dockerfile** yang sudah ada di `backend/Dockerfile` (multi-stage, non-root). Gratis, tanpa kartu, **selalu nyala** (SSE hidup).

1. **northflank.com** → Sign up (login dengan GitHub).
2. **Create new → Project** (beri nama, pilih region).
3. Dalam project → **Create new → Service → Combined service** (build + deploy).
4. **Source**: pilih **Git repository** → hubungkan GitHub → pilih repo `rt-digital`, branch `main`.
5. **Build**:
   - Build type: **Dockerfile**
   - **Build context**: `/`  ← (root repo, karena monorepo npm workspaces)
   - **Dockerfile path**: `backend/Dockerfile`
6. **Networking / Port**: tambah port **`4000`**, protokol **HTTP**, centang **Public** (agar dapat URL publik).
7. **Environment variables** → tambah semua ini (ganti DATABASE_URL/DIRECT_URL dengan punya Neon):
   ```
   NODE_ENV=production
   PORT=4000
   DATABASE_URL=postgresql://...-pooler...sslmode=require
   DIRECT_URL=postgresql://...(direct)...sslmode=require
   JWT_ACCESS_SECRET=17f3d6f9ad93b7eb2f8d47bf1d7f6efbb06547f3e50c65c10b74892af1ef3a63a8a378c5f71f436f72b6651194d7f20a
   JWT_REFRESH_SECRET=43256c650c9a2156df4291f1f08f470faf1bc099d09c262ed1f5d12ae9f7f5432ac91db7c91ff81c033a82457106caa4
   ACCESS_TOKEN_TTL_MIN=15
   REFRESH_TOKEN_TTL_DAYS=7
   LOGIN_MAX_ATTEMPTS=5
   LOGIN_LOCK_MINUTES=15
   ENCRYPTION_KEY=/wv/5X8gM5lrbRs7h4zMYLCN51QWY2uieWATnXA4rTo=
   ENCRYPTION_KEY_VERSION=1
   BLIND_INDEX_KEY=8/QZla/eq/Ex8kNWhzGRxkxnRf6EFgDT3lmOERBT5rY=
   CORS_ORIGINS=https://suarapsi.my.id,https://www.suarapsi.my.id
   UPLOAD_DIR=./uploads
   MAX_UPLOAD_BYTES=2097152
   DEMO_PASSWORD=GantiSandiDemo123!
   SEED_MIN_ROWS=100000
   ```
8. **Create service** → Northflank build image dari Dockerfile lalu deploy. Pantau **Build logs** → tunggu status **Running**.
9. **Dorong skema ke DB (SEKALI)** — cara termudah **dari komputermu** (Neon bisa diakses dari mana saja):
   - Di `backend/.env` lokal, set `DATABASE_URL` & `DIRECT_URL` ke **Neon produksi** (sementara).
   - Jalankan:
     ```
     cd backend
     npx prisma db push
     npm run db:seed      # opsional: data contoh + akun demo
     ```
   - (Alternatif: Northflank → service → tab **Shell/Exec** → `npx prisma db push`.)
10. **URL publik**: buka port publik yang Northflank beri (mis. `https://xxxx.code.run` atau sejenisnya). Cek `https://<url>/api/health` → `ok`, dan `/api/docs` → Swagger tampil.
11. **Custom domain backend**: service → **Networking/Domains** → **Add domain** → `api.suarapsi.my.id` → Northflank memberi **target CNAME**. **Catat** untuk DNS (Tahap 6).

## TAHAP 5 — Frontend ke Vercel
1. **vercel.com** → **Add New… → Project** → **Import** repo `rt-digital`.
2. Di layar konfigurasi:
   - **Root Directory** → klik **Edit** → pilih **`frontend`**.
   - Framework otomatis **Vite** (Build `npm run build`, Output `dist`).
3. **Environment Variables** → tambah:
   ```
   VITE_API_BASE = https://<url-publik-northflank>
   ```
   (sementara pakai URL publik Northflank dulu; nanti diganti ke `https://api.suarapsi.my.id` di Tahap 7)
4. **Deploy**. Tunggu selesai → dapat `https://rt-digital-xxx.vercel.app`. Buka — landing harus tampil.
5. **Tambah domain**: Project → **Settings → Domains** → tambah `suarapsi.my.id` **dan** `www.suarapsi.my.id`. Vercel akan menampilkan **nilai DNS yang harus dipasang** (umumnya A `76.76.21.21` untuk apex, CNAME `cname.vercel-dns.com` untuk www). **Pakai nilai yang Vercel tunjukkan.**

---

## TAHAP 6 — DNS di IDCloudHost
Buka portal IDCloudHost → **Domain** → `suarapsi.my.id` → **DNS record**. **Matikan toggle "Proxied" (DNS only) untuk ketiganya.**

| Tipe | Nama | Nilai | Proxy |
|---|---|---|---|
| A | `@` | `76.76.21.21` *(ikuti nilai Vercel)* | **OFF** |
| CNAME | `www` | `cname.vercel-dns.com` | **OFF** |
| CNAME | `api` | *(target CNAME dari Northflank, Tahap 4.11)* | **OFF** |

Langkah persis:
1. **Edit `@`** (ikon pensil): ganti `103.214.112.181` → `76.76.21.21`, matikan **Proxied**, simpan.
2. **`www`**: hapus A `www` lama → **Tambah record** → CNAME, nama `www`, nilai `cname.vercel-dns.com`, Proxied **OFF**.
   - Jika CNAME `www` tak diterima: pakai A `www` → `76.76.21.21`, Proxied OFF.
3. **Tambah record `api`**: CNAME, nama `api`, nilai = target CNAME Northflank, Proxied **OFF**.
4. Tunggu **5–30 menit** (propagasi). Status `pending_verification` akan aktif; centang domain di Vercel & Northflank jadi hijau. Cek: https://dnschecker.org (ketik `suarapsi.my.id`).

---

## TAHAP 7 — Finalisasi
1. Di **Vercel → Settings → Environment Variables**: ubah
   ```
   VITE_API_BASE = https://api.suarapsi.my.id
   ```
   lalu **Redeploy** (Deployments → ... → Redeploy) agar nilai baru terpakai.
2. Pastikan **Northflank `CORS_ORIGINS`** = `https://suarapsi.my.id,https://www.suarapsi.my.id` (sudah di Tahap 4).

---

## TAHAP 8 — Uji akhir (checklist)
- [ ] `https://api.suarapsi.my.id/api/health` → `ok`
- [ ] `https://suarapsi.my.id` → landing tampil, HTTPS (gembok) aktif
- [ ] Login warga & ketua berhasil; **refresh halaman tetap login** (cookie lintas-domain jalan)
- [ ] Bayar iuran → unggah bukti → status berubah
- [ ] Ketua: Dashboard SIE tampil, ekspor PDF/CSV jalan
- [ ] Buat pengumuman → muncul **real-time** di sesi warga (SSE hidup)
- [ ] Buka di HP (360px) → rapi

---

## TAHAP 9 — Troubleshooting
- **Login gagal / langsung ter-logout saat refresh** → biasanya cookie. Pastikan `NODE_ENV=production` di Northflank (agar cookie `SameSite=None; Secure`), dan akses lewat **HTTPS** (bukan http). Cek `CORS_ORIGINS` persis sama dengan domain Vercel (tanpa garis miring akhir).
- **CORS error di Console** → `CORS_ORIGINS` di Northflank belum memuat origin yang dipakai browser. Tambahkan domain yang tepat, simpan, Northflank redeploy.
- **Pengumuman real-time** → Northflank selalu nyala, jadi SSE tetap hidup (tak ada cold start seperti platform yang tidur).
- **500 di endpoint** → sering karena `DATABASE_URL` salah atau `prisma db push` belum dijalankan. Cek **Deploy/Run logs** Northflank.

- **Domain belum aktif** → tunggu propagasi, pastikan **Proxied OFF**, dan nilai DNS sesuai yang Vercel/Northflank minta.
- **Bukti bayar hilang setelah redeploy** → filesystem host non-persisten; untuk arsip permanen gunakan object storage (pengembangan lanjutan).

---

## Biaya ringkas (jujur)
- **Neon**: gratis (tier free).
- **Vercel**: gratis (hobby) untuk frontend static.
- **Northflank (Sandbox)**: gratis, tanpa kartu, **selalu nyala** (cocok untuk backend + SSE).
- **Domain `.my.id`**: tahun pertama murah (~Rp10–17rb), perpanjangan ~Rp28rb/tahun.

Selesai — situsmu live di `https://suarapsi.my.id`. 🎉
