import { Router } from 'express';
import { asyncHandler } from '../lib/asyncHandler.js';
import { requireAuth } from '../middleware/auth.js';
import { loginLimiter, sensitiveLimiter } from '../middleware/rateLimit.js';
import { makeAuthController } from '../controllers/authController.js';
import type { Services } from '../services/index.js';

export function authRoutes(services: Services): Router {
  const r = Router();
  const c = makeAuthController(services);
  r.post('/register', sensitiveLimiter, asyncHandler(c.register));
  r.post('/login', loginLimiter, asyncHandler(c.login));
  r.post('/refresh', sensitiveLimiter, asyncHandler(c.refresh));
  r.post('/logout', asyncHandler(c.logout));
  r.get('/me', requireAuth, asyncHandler(c.me));
  return r;
}
