import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import type { AccessClaims } from '../types/domain.js';

/** Buat access token (umur pendek, default 15 menit). */
export function signAccessToken(claims: AccessClaims): string {
  return jwt.sign(claims, env.JWT_ACCESS_SECRET, {
    expiresIn: `${env.ACCESS_TOKEN_TTL_MIN}m`,
  });
}

/** Verifikasi access token; lempar error bila tidak valid/kedaluwarsa. */
export function verifyAccessToken(token: string): AccessClaims {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as jwt.JwtPayload;
  return {
    sub: String(decoded.sub),
    role: decoded.role,
    rtId: decoded.rtId ?? null,
  };
}
