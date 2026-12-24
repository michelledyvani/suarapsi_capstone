import { Router } from 'express';
import { asyncHandler } from '../lib/asyncHandler.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';
import { makeFinanceController } from '../controllers/financeController.js';
import type { Services } from '../services/index.js';

/** /api/admin/keuangan - untuk PENGURUS & KETUA_RT (lingkup RT sendiri). */
export function adminKeuanganRoutes(services: Services): Router {
  const r = Router();
  const c = makeFinanceController(services);
  r.use(requireAuth, requireRole('PENGURUS', 'KETUA_RT'));
  r.post('/tagihan/generate', asyncHandler(c.generateBills));
  r.get('/tagihan', asyncHandler(c.listRtBills));
  r.get('/bukti', asyncHandler(c.listPendingProofs));
  r.post('/bukti/:id/verifikasi', asyncHandler(c.verifyProof));
  r.get('/kas', asyncHandler(c.listPockets));
  r.post('/pengeluaran', asyncHandler(c.createExpense));
  r.get('/mutasi', asyncHandler(c.listMutations));
  return r;
}
