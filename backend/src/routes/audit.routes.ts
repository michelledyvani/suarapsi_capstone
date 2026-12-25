import { Router } from 'express';
import { asyncHandler } from '../lib/asyncHandler.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';
import { makeAuditController } from '../controllers/auditController.js';
import type { Services } from '../services/index.js';

export function auditRoutes(services: Services): Router {
  const r = Router();
  const c = makeAuditController(services);
  r.get('/verify', requireAuth, requireRole('KETUA_RT', 'KETUA_RW'), asyncHandler(c.verify));
  r.get('/logs', requireAuth, requireRole('KETUA_RT', 'KETUA_RW'), asyncHandler(c.list));
  return r;
}
