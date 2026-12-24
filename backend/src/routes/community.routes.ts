import { Router } from 'express';
import { asyncHandler } from '../lib/asyncHandler.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';
import { makeCommunityController } from '../controllers/communityController.js';
import type { Services } from '../services/index.js';

const pengurus = requireRole('PENGURUS', 'KETUA_RT');

/** /api/arsip-rapat */
export function arsipRoutes(services: Services): Router {
  const r = Router();
  const c = makeCommunityController(services);
  r.use(requireAuth);
  r.get('/', asyncHandler(c.searchMeetings));
  r.get('/:id/lampiran', asyncHandler(c.meetingAttachment));
  return r;
}

/** /api/laporan (aduan) */
export function laporanRoutes(services: Services): Router {
  const r = Router();
  const c = makeCommunityController(services);
  r.use(requireAuth);
  r.get('/', asyncHandler(c.listComplaints));
  r.post('/', asyncHandler(c.createComplaint));
  r.post('/:id/upvote', asyncHandler(c.upvote));
  r.post('/:id/status', pengurus, asyncHandler(c.setStatus));
  return r;
}

/** /api/surat */
export function suratRoutes(services: Services): Router {
  const r = Router();
  const c = makeCommunityController(services);
  r.use(requireAuth);
  r.get('/', asyncHandler(c.listMyLetters));
  r.post('/', asyncHandler(c.requestLetter));
  r.get('/:id/pdf', asyncHandler(c.letterPdf));
  r.post('/:id/setujui', pengurus, asyncHandler(c.approveLetter));
  r.post('/:id/tolak', pengurus, asyncHandler(c.rejectLetter));
  return r;
}

/** Publik (tanpa auth): /api/verifikasi-surat/:code & /api/transparansi */
export function publicRoutes(services: Services): Router {
  const r = Router();
  const c = makeCommunityController(services);
  r.get('/verifikasi-surat/:code', asyncHandler(c.verifyLetter));
  r.get('/transparansi', asyncHandler(c.transparency));
  return r;
}
