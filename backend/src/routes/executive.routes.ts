import { Router } from 'express';
import { asyncHandler } from '../lib/asyncHandler.js';
import { requireAuth } from '../middleware/auth.js';
import { executiveAccess, requireRole } from '../middleware/rbac.js';
import { makeExecutiveController } from '../controllers/executiveController.js';
import type { Services } from '../services/index.js';

export function executiveRoutes(services: Services): Router {
  const r = Router();
  const c = makeExecutiveController(services);
  // KETUA_RT (RT sendiri) & KETUA_RW (baca semua); WARGA/PENGURUS 403 (termasuk ekspor).
  r.use(requireAuth, executiveAccess);
  r.get('/sie', asyncHandler(c.summary));
  r.get('/sie/keuangan', asyncHandler(c.keuangan));
  r.get('/sie/keuangan/tagihan', asyncHandler(c.tagihan));
  r.get('/sie/keuangan/mutasi', asyncHandler(c.mutasi));
  r.get('/sie/proyeksi-kas', asyncHandler(c.proyeksiKas));
  r.get('/sie/presensi', asyncHandler(c.presensi));
  r.get('/sie/aduan', asyncHandler(c.aduan));
  r.get('/sie/proyeksi-aduan', asyncHandler(c.proyeksiAduan));
  r.get('/sie/export', asyncHandler(c.exportReport));
  r.post('/sie/etl', requireRole('KETUA_RW'), asyncHandler(c.etl));
  return r;
}
