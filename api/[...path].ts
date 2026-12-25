// Vercel serverless entry — membungkus seluruh aplikasi Express sebagai satu fungsi.
// Semua permintaan /api/* diarahkan ke sini oleh Vercel (folder /api = functions).
// req.url tetap berisi path asli (mis. /api/health) sehingga router Express cocok.
//
// Catatan: impor dari HASIL BUILD backend (dist/src/*.js), bukan sumber .ts,
// agar resolusi modul di runtime Vercel stabil. buildCommand membangun backend
// lebih dulu (lihat vercel.json), jadi file-file ini sudah ada saat fungsi dipaket.
import { createApp } from '../backend/dist/src/app.js';
import { services } from '../backend/dist/src/container.js';
import { prisma } from '../backend/dist/src/lib/prisma.js';

const app = createApp(services, {
  async pingDb() {
    await prisma.$queryRaw`SELECT 1`;
  },
});

export default app;
