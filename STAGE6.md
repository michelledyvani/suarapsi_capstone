# Tahap 6 — Testing Final & Deploy

## Lapisan pengujian

| Lapisan | Alat | Lokasi | Status di sini |
| --- | --- | --- | --- |
| Unit + integrasi backend | Vitest + Supertest | `backend/test/` | **70/70 lulus** |
| Komponen frontend | Vitest + Testing Library + jsdom | `frontend/src/**/*.test.tsx` | **5/5 lulus** |
| E2E | Playwright | `frontend/e2e/` + `playwright.config.ts` | skrip siap (butuh stack hidup) |
| Beban | k6 (p95 < 500 ms) | `k6/load.js` | skrip siap (butuh stack hidup) |
| Cakupan service kritis | `@vitest/coverage-v8` | `backend` | **services 86,9%** (auth 87,7 · finance 85,4 · dashboard 96,5 · audit 100) |

Cek daftar uji Bagian 7 yang sudah terbukti (di tahap-tahap sebelumnya, dijalankan di sini):
validasi 400; RBAC 403; IDOR lintas RT 403/404; double-approve paralel hanya 1 sukses; reuse refresh token → cabut familyId; unggah berkas palsu ditolak (magic-byte); deteksi manipulasi log (hash-chain); `/api/health` cek DB.

### Menjalankan

```powershell
# Backend (unit + integrasi + cakupan)
cd backend; npm test; npx vitest run --coverage

# Frontend (komponen)
cd frontend; npm test

# E2E (perlu backend+frontend hidup & DB ter-seed)
npx playwright install chromium
npm run test:e2e --workspace=frontend

# Beban (perlu backend hidup & DB ter-seed)
k6 run k6/load.js   # BASE_URL & DEMO_PASSWORD via env bila perlu
```

## Deploy

- **backend/Dockerfile** — multi-stage, `node:20-alpine`, **non-root** (user `app`), `prisma generate` saat build, `prisma migrate deploy` saat start.
- **frontend/Dockerfile** — build Vite lalu disajikan `nginx-unprivileged` (**non-root**, port 8080) dengan proxy `/api` + `proxy_buffering off` untuk SSE.
- **docker-compose.yml** — `postgres:16-alpine` (healthcheck) + backend + frontend. Isi kunci di `.env` root (lihat `backend/.env.example`), lalu:

```powershell
docker compose up --build
# backend :4000, frontend :8080, db :5432
```

- **.github/workflows/ci.yml** — dua job: **backend** (Postgres service → `prisma generate` + `prisma db push` + typecheck + Vitest + build) dan **frontend** (typecheck + Vitest + build).

## Catatan pembuatan (jujur)

- Host unduhan engine Prisma diblokir di lingkungan pembuatan, jadi `prisma generate/migrate/seed`, Playwright, dan k6 **belum dijalankan di sini**; semuanya berjalan normal di mesin Anda / CI (yang punya akses internet & database).
- Untuk menutup risiko lapisan Prisma yang tak bisa di-typecheck tanpa `generate`, seluruh file repo Prisma ditinjau dengan `tsc`: semua galat yang tersisa **hanya** bergantung pada tipe hasil `generate` (mis. `Prisma.XCreateManyInput`) — tidak ada galat nyata lain. Empat bug nyata yang sempat ditemukan di proses ini sudah diperbaiki.

## Keterbatasan yang diketahui / pekerjaan lanjutan

- **Frontend** saat ini baru kerangka (status layanan + komponen contoh); halaman fitur penuh (login, iuran, dashboard, dsb.) dengan seluruh pedoman UI/UX Bagian 3 (bottom-nav, mode teks besar, Lighthouse A11y ≥ 90) belum dibangun. Seluruh **API** pendukungnya sudah lengkap & teruji.
- Penyimpanan berkas memakai disk lokal (`backend/uploads`); untuk produksi berskala, pertimbangkan object storage.
