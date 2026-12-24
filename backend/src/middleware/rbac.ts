import type { NextFunction, Request, Response } from 'express';
import { AppError } from './error.js';
import type { Role } from '../types/domain.js';

const FORBIDDEN = () => new AppError(403, 'AKSES', 'Anda tidak memiliki akses ke halaman ini.');

/** Wajib salah satu role. */
export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(new AppError(401, 'AUTH', 'Silakan masuk terlebih dahulu.'));
    if (!roles.includes(req.user.role)) return next(FORBIDDEN());
    return next();
  };
}

/**
 * Akses /executive/sie:
 *  - KETUA_RT: hanya RT-nya sendiri (scope diperiksa di service).
 *  - KETUA_RW: semua RT, namun HANYA BACA (tolak metode tulis).
 *  - WARGA & PENGURUS: 403.
 */
export function executiveAccess(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) return next(new AppError(401, 'AUTH', 'Silakan masuk terlebih dahulu.'));
  const { role } = req.user;
  if (role !== 'KETUA_RT' && role !== 'KETUA_RW') return next(FORBIDDEN());
  const isWrite = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
  if (role === 'KETUA_RW' && isWrite) {
    return next(new AppError(403, 'HANYA_BACA', 'Ketua RW hanya dapat melihat data (tidak mengubah).'));
  }
  return next();
}

/**
 * Cegah IDOR lintas RT pada resource ber-scope RT.
 * KETUA_RW boleh lintas RT (read-only, lihat executiveAccess).
 */
export function assertRtScope(user: { role: Role; rtId: string | null }, resourceRtId: string | null) {
  if (user.role === 'KETUA_RW') return; // rekap semua RT
  if (!user.rtId || user.rtId !== resourceRtId) throw FORBIDDEN();
}
