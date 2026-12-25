import { Router } from 'express';
import { asyncHandler } from '../lib/asyncHandler.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';
import { makeAccountController } from '../controllers/accountController.js';
import type { Services } from '../services/index.js';

export function akunRoutes(services: Services): Router {
  const r = Router();
  const c = makeAccountController(services);
  r.use(requireAuth);
  r.get('/', asyncHandler(c.biodata));
  r.post('/koreksi', asyncHandler(c.submitCorrection));
  r.patch('/password', asyncHandler(c.changePassword)); // ganti kata sandi sendiri

  // MFA/TOTP — khusus Ketua RT/RW.
  const ketuaMfa = requireRole('KETUA_RT', 'KETUA_RW');
  r.get('/mfa', ketuaMfa, asyncHandler(c.mfaStatus));
  r.post('/mfa/setup', ketuaMfa, asyncHandler(c.mfaSetup));
  r.post('/mfa/aktifkan', ketuaMfa, asyncHandler(c.mfaEnable));
  r.post('/mfa/nonaktifkan', ketuaMfa, asyncHandler(c.mfaDisable));
  // Aksi Ketua RT
  const ketua = requireRole('KETUA_RT');
  r.get('/admin/koreksi', ketua, asyncHandler(c.listCorrections));
  r.post('/admin/koreksi/:id', ketua, asyncHandler(c.decideCorrection));
  r.post('/admin/:id/buka-nik', ketua, asyncHandler(c.revealNik));
  r.post('/admin/:id/hapus', ketua, asyncHandler(c.pseudonymize));
  return r;
}
