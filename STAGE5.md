# Tahap 5 — Fitur Lanjutan

## Endpoint

**Akun** (`/api/akun`): `GET /` biodata (NIK & HP disensor); `POST /koreksi` usul koreksi (lama vs baru, terenkripsi); `GET /admin/koreksi`, `POST /admin/koreksi/:id` (KETUA_RT); `POST /admin/:id/buka-nik` (buka NIK — **wajib password ulang Ketua RT + audit**); `POST /admin/:id/hapus` (pseudonimisasi).

**Kegiatan** (`/api/kegiatan`): `GET /`, `GET /:id` (estimasi logistik = (hadir+tamu)×1,15), `POST /` (pengurus), `POST /:id/rsvp` (kuota ditegakkan), `POST /:id/checkin` (QR), `GET /:id/qr` (token HMAC rotasi 60 dtk, pengurus), `POST /:id/checkin-manual`, `GET /:id/presensi`.

**Pengumuman** (`/api/pengumuman`): `GET /`, `GET /unread`, `GET /stream` (SSE), `POST /` (pengurus, Normal/Penting/Darurat), `POST /:id/baca`. Daftar menyertakan `waShareUrl` (wa.me). SSE memakai fetch-stream + header Authorization Bearer (tanpa token di URL).

**Arsip** (`/api/arsip-rapat`): `GET /?q=` cari notulen; `GET /:id/lampiran` unduh.

**Aduan** (`/api/laporan`): `GET /`, `POST /` (anonim opsional → identitas disembunyikan dari warga lain, terlihat pengurus; target 24/48/72 jam), `POST /:id/upvote` (1× per akun), `POST /:id/status` (pengurus).

**Surat** (`/api/surat`): `GET /`, `POST /`, `GET /:id/pdf` (PDF + QR + checksum SHA-256), `POST /:id/setujui`/`tolak` (pengurus). Publik: `GET /api/verifikasi-surat/:code`.

**Transparansi** (publik): `GET /api/transparansi` — saldo & kas per RT tanpa data pribadi.

**Dashboard tambahan** (`/api/executive/sie`): `GET /presensi` (RT › acara › kehadiran), `GET /aduan` (RT › kategori › ketepatan 24–72 jam), `GET /proyeksi-aduan` (proyeksi keterlambatan 3 bulan).

## Catatan keamanan

- NIK/KK/HP tetap terenkripsi; biodata hanya menampilkan 4 digit terakhir. Buka NIK memverifikasi ulang kata sandi Ketua RT dan mencatat `nik.revealed` (tanpa NIK di payload audit).
- Pseudonimisasi menghapus NIK/KK/HP + blind index, mengubah status ERASED & nama menjadi "Warga Dihapus".
- Presensi QR: `HMAC-SHA256(ENCRYPTION_KEY, eventId:windowIndex)` berotasi tiap 60 detik; verifikasi menerima jendela saat ini & sebelumnya; perbandingan waktu-konstan.
- Surat: QR digambar sebagai vektor dalam PDF; hash SHA-256 disimpan saat disetujui dan dicocokkan ulang saat unduh (PDF dibuat deterministik). Ini verifikasi keaslian, **bukan** tanda tangan elektronik tersertifikasi.

## Hasil tes (dijalankan di sini)

`npm test` → **70/70 lulus** (+17 Tahap 5):

| Area | Cakupan |
| --- | --- |
| Akun | NIK disensor `************9999`; **buka NIK: password salah 401, benar 200 + audit**; lintas RT 404; pseudonimisasi hapus data; WARGA 403 |
| Kegiatan | **RSVP kuota penuh → 409**; **QR: check-in 200, ulang 409, token palsu 400**; presensi manual |
| Pengumuman | buat + wa.me + tandai dibaca (unread turun) |
| Arsip | cari notulen (hit/miss) |
| Aduan | **anonim: "Anonim" utk warga lain, nama utk ketua**; **upvote 1× (ulang 409)**; target non-24/48/72 → 400 |
| Surat | ajukan → setujui (hash 64 hex) → **verifikasi publik cocok** → **PDF unduh checksum == hash** |
| Transparansi | akses tanpa login; tanpa data pribadi |
| Dashboard | drill-down presensi (hadir tercatat), aduan per kategori, proyeksi aduan 3 bulan |

Typecheck seluruh graf non-Prisma **EXIT=0**.

## Catatan pembuatan

Repo Prisma & server **belum dijalankan terhadap database** di lingkungan ini (host engine Prisma diblokir); semua logika diverifikasi via repo in-memory + Supertest. Di mesin Anda: `npm run db:migrate && npm run db:seed` lalu `npm run dev:backend`.

## Belum dikerjakan (Tahap 6)

Testing final (RTL, Playwright, k6 p95 < 500 ms), Dockerfile Alpine non-root, docker-compose, GitHub Actions; serta halaman frontend.
