import { Router } from 'express';
import { asyncHandler } from '../lib/asyncHandler.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';
import { makeEventController } from '../controllers/eventController.js';
import type { Services } from '../services/index.js';

export function kegiatanRoutes(services: Services): Router {
  const r = Router();
  const c = makeEventController(services);
  const pengurus = requireRole('PENGURUS', 'KETUA_RT');
  r.use(requireAuth);
  r.get('/', asyncHandler(c.list));
  r.get('/:id', asyncHandler(c.detail));
  r.post('/', pengurus, asyncHandler(c.create));
  r.post('/:id/rsvp', asyncHandler(c.rsvp));
  r.post('/:id/checkin', asyncHandler(c.checkInQr));
  r.get('/:id/qr', pengurus, asyncHandler(c.qrToken));
  r.post('/:id/checkin-manual', pengurus, asyncHandler(c.manualCheckIn));
  r.get('/:id/presensi', pengurus, asyncHandler(c.attendance));
  return r;
}
