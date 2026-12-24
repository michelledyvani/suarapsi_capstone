import { Router } from 'express';
import { asyncHandler } from '../lib/asyncHandler.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';
import { makeAdminController } from '../controllers/adminController.js';
import type { Services } from '../services/index.js';

export function adminRoutes(services: Services): Router {
  const r = Router();
  const c = makeAdminController(services);
  // Hanya KETUA_RT yang boleh verifikasi warga di RT-nya.
  r.use(requireAuth, requireRole('KETUA_RT'));
  r.get('/warga', asyncHandler(c.listPendingWarga));
  r.post('/warga/:id/verify', asyncHandler(c.verifyWarga));
  r.post('/warga/:id/reject', asyncHandler(c.rejectWarga));
  return r;
}
