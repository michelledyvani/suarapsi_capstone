import { Router } from 'express';
import { asyncHandler } from '../lib/asyncHandler.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';
import { makeAnnouncementController } from '../controllers/announcementController.js';
import type { Services } from '../services/index.js';

export function pengumumanRoutes(services: Services): Router {
  const r = Router();
  const c = makeAnnouncementController(services);
  r.use(requireAuth);
  r.get('/', asyncHandler(c.list));
  r.get('/unread', asyncHandler(c.unread));
  r.get('/stream', c.stream); // SSE (tidak diakhiri)
  r.post('/', requireRole('PENGURUS', 'KETUA_RT'), asyncHandler(c.create));
  r.post('/:id/baca', asyncHandler(c.markRead));
  return r;
}
