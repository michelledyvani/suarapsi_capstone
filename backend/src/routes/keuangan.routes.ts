import { Router } from 'express';
import { asyncHandler } from '../lib/asyncHandler.js';
import { requireAuth } from '../middleware/auth.js';
import { uploadProof } from '../middleware/upload.js';
import { makeFinanceController } from '../controllers/financeController.js';
import type { Services } from '../services/index.js';

/** /api/keuangan - untuk warga (data miliknya sendiri). */
export function keuanganRoutes(services: Services): Router {
  const r = Router();
  const c = makeFinanceController(services);
  r.use(requireAuth);
  r.get('/tagihan', asyncHandler(c.listMyBills));
  r.post('/tagihan/:id/bukti', uploadProof, asyncHandler(c.submitProof));
  r.get('/bukti/:id/file', asyncHandler(c.getProofFile));
  return r;
}
