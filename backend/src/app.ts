import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { openApiDocument } from './config/swagger.js';
import { generalLimiter } from './middleware/rateLimit.js';
import { errorHandler, notFound } from './middleware/error.js';
import { healthRoutes } from './routes/health.js';
import { clientErrorsRoutes } from './routes/clientErrors.routes.js';
import { authRoutes } from './routes/auth.routes.js';
import { adminRoutes } from './routes/admin.routes.js';
import { auditRoutes } from './routes/audit.routes.js';
import { executiveRoutes } from './routes/executive.routes.js';
import { keuanganRoutes } from './routes/keuangan.routes.js';
import { adminKeuanganRoutes } from './routes/adminKeuangan.routes.js';
import { akunRoutes } from './routes/akun.routes.js';
import { kegiatanRoutes } from './routes/kegiatan.routes.js';
import { pengumumanRoutes } from './routes/pengumuman.routes.js';
import { arsipRoutes, laporanRoutes, suratRoutes, publicRoutes } from './routes/community.routes.js';
import type { Services } from './services/index.js';

export interface AppDeps {
  /** Cek koneksi DB untuk /api/health (produksi: `SELECT 1`). */
  pingDb: () => Promise<void>;
}

export function createApp(services: Services, deps: AppDeps) {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());

  app.use(
    cors({
      origin(origin, cb) {
        if (!origin || env.CORS_ORIGINS.includes(origin)) return cb(null, true);
        // Selalu izinkan domain produksi sendiri (www, apex, dan preview Vercel pada domain ini),
        // tanpa bergantung pada env var yang mudah salah ketik/terlewat saat deploy.
        try {
          const host = new URL(origin).hostname;
          if (host === 'suarapsi.my.id' || host.endsWith('.suarapsi.my.id')) return cb(null, true);
        } catch {
          /* origin tidak valid → tolak di bawah */
        }
        return cb(new Error('Origin tidak diizinkan oleh CORS'));
      },
      credentials: true,
    }),
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  // Rate limit umum untuk seluruh /api (limiter ketat per-route di dalamnya).
  app.use('/api', generalLimiter);

  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiDocument));

  app.use('/api', healthRoutes(deps.pingDb));
  app.use('/api', clientErrorsRoutes());
  app.use('/api/auth', authRoutes(services));
  // /api/admin/keuangan HARUS didaftarkan sebelum /api/admin (yang membatasi KETUA_RT).
  app.use('/api/admin/keuangan', adminKeuanganRoutes(services));
  app.use('/api/admin', adminRoutes(services));
  app.use('/api/keuangan', keuanganRoutes(services));
  app.use('/api/audit', auditRoutes(services));
  app.use('/api/executive', executiveRoutes(services));
  app.use('/api/akun', akunRoutes(services));
  app.use('/api/kegiatan', kegiatanRoutes(services));
  app.use('/api/pengumuman', pengumumanRoutes(services));
  app.use('/api/arsip-rapat', arsipRoutes(services));
  app.use('/api/laporan', laporanRoutes(services));
  app.use('/api/surat', suratRoutes(services));
  app.use('/api', publicRoutes(services));

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
