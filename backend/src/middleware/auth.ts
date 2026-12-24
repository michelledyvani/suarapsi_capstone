import type { NextFunction, Request, Response } from 'express';
import { verifyAccessToken } from '../lib/jwt.js';
import { AppError } from './error.js';

/** Wajib login: verifikasi Bearer access token lalu isi req.user. */
export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return next(new AppError(401, 'AUTH', 'Silakan masuk terlebih dahulu.'));
  }
  const token = header.slice('Bearer '.length).trim();
  try {
    const claims = verifyAccessToken(token);
    req.user = { id: claims.sub, role: claims.role, rtId: claims.rtId };
    return next();
  } catch {
    return next(new AppError(401, 'SESI', 'Sesi Anda sudah berakhir. Silakan masuk kembali.'));
  }
}
