# Deploy B — Frontend Vercel + Backend Node (SSE tetap hidup)

Arsitektur: **Database Neon** · **Backend di host Node sungguhan** (SSE & upload jalan) · **Frontend React di Vercel**. Domain: apex → Vercel, subdomain `api` → backend.

## 0. Prasyarat
- Repo sudah di GitHub.
- Neon aktif; punya `DATABASE_URL` (pakai **connection string pooled** Neon) & `DIRECT_URL`.
- Kunci: `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `ENCRYPTION_KEY` (base64 32 byte), `BLIND_INDEX_KEY` (base64 32 byte).
  - Buat kunci: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`

## 1. Backend → Railway (langkah pasti)
1. Buka **railway.com** → **New Project** → **Deploy from GitHub repo** → pilih repo-mu.
2. Masuk ke service → **Settings → Root Directory** isi **`backend`**.
3. Railway auto-deteksi Node (Nixpacks). Berkat `postinstall: prisma generate`, Prisma client tergenerate saat install, dan `npm run build` (tsc) berhasil. **Start command** otomatis `npm start`. (Kalau perlu set manual: Settings → Deploy → Custom Start Command = `npm start`.)
4. **Variables** (tab Variables, tempel satu per satu) — JANGAN set `PORT` (Railway isi otomatis):
   ```
   NODE_ENV=production
   DATABASE_URL=...      # Neon POOLED connection string
   DIRECT_URL=...        # Neon direct connection string
   JWT_ACCESS_SECRET=...
   JWT_REFRESH_SECRET=...
   ACCESS_TOKEN_TTL_MIN=15
   REFRESH_TOKEN_TTL_DAYS=7
   LOGIN_MAX_ATTEMPTS=5
   LOGIN_LOCK_MINUTES=15
   ENCRYPTION_KEY=...    # base64 32 byte
   ENCRYPTION_KEY_VERSION=1
   BLIND_INDEX_KEY=...   # base64 32 byte
   CORS_ORIGINS=https://NAMADOMAIN.my.id,https://www.NAMADOMAIN.my.id
   UPLOAD_DIR=./uploads
   MAX_UPLOAD_BYTES=2097152
   DEMO_PASSWORD=...     # kata sandi akun demo
   SEED_MIN_ROWS=100000
   ```
5. Setelah deploy pertama **sukses**, dorong skema & isi data (proyek ini pakai `db push`, belum ada migrations):
   - Buka terminal Railway (service → ... → **Shell**) ATAU di komputermu: `npm i -g @railway/cli && railway login && railway link && railway shell`
   - Jalankan: `npx prisma db push`  lalu (opsional) `npm run db:seed`
6. **Networking → Generate Domain** → dapat `xxxx.up.railway.app`. Cek `https://xxxx.up.railway.app/api/health` = `ok` dan `/api/docs` tampil.
7. **Custom domain:** Settings → Networking → Custom Domain → `api.NAMADOMAIN.my.id` → Railway beri **target CNAME** (catat untuk DNS).

> Catatan: untuk pertama kali kamu bisa pakai URL `*.up.railway.app` langsung sebagai `VITE_API_BASE` (tanpa domain), lalu ganti ke `api.NAMADOMAIN.my.id` setelah DNS jadi.

## 2. Frontend → Vercel
- New Project → import repo → **Root Directory: `frontend`**.
- Framework: Vite. Build: `npm run build`. Output: `dist`.
- **Environment Variable:** `VITE_API_BASE = https://api.NAMADOMAIN.my.id`
- Deploy. Lalu Settings → Domains → tambah `NAMADOMAIN.my.id` dan `www.NAMADOMAIN.my.id`.

## 3. DNS di IDCloudHost (matikan Proxied / DNS only)
| Tipe | Nama | Nilai | Proxy |
|---|---|---|---|
| A | @ | 76.76.21.21 (ikuti yang ditunjukkan Vercel) | OFF |
| CNAME | www | cname.vercel-dns.com | OFF |
| CNAME | api | <target CNAME dari host backend> | OFF |

Tunggu propagasi (5–30 mnt). HTTPS terbit otomatis di Vercel & host backend.

## 4. Uji akhir
- Buka `https://NAMADOMAIN.my.id` → landing tampil.
- Login warga/ketua → masuk (cek: cookie refresh terkirim; sesi bertahan setelah refresh halaman).
- Buat pengumuman → muncul **real-time** (SSE hidup) di sesi warga.
- Unggah bukti bayar → tampil (ingat: filesystem host bisa non-persisten; untuk arsip permanen gunakan object storage).

## Kenapa perubahan kode ini perlu
- **Frontend `VITE_API_BASE`**: SPA di Vercel memanggil backend di domain lain.
- **Cookie `SameSite=None; Secure` di produksi**: agar refresh token terkirim lintas-domain (otomatis aktif saat `NODE_ENV=production`).
- **CORS**: sudah mengizinkan origin dari `CORS_ORIGINS` dengan credentials.
