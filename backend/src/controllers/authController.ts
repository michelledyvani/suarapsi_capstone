import type { Request, Response } from 'express';
import type { CookieOptions } from 'express';
import { env } from '../config/env.js';
import { COOKIE_NAME } from '../lib/tokens.js';
import { registerSchema, loginSchema } from '../validation/auth.schemas.js';
import type { Services } from '../services/index.js';

function cookieOpts(): CookieOptions {
  const prod = env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    // Produksi: 'none' agar cookie refresh terkirim lintas-domain (frontend Vercel ↔ backend host lain).
    // 'none' mewajibkan Secure. Dev lokal (http): 'lax' agar tetap jalan tanpa HTTPS.
    sameSite: prod ? 'none' : 'lax',
    secure: prod,
    path: '/api/auth',
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 86_400_000,
  };
}

export function makeAuthController(services: Services) {
  return {
    async register(req: Request, res: Response) {
      const input = registerSchema.parse(req.body);
      const result = await services.auth.register(input);
      res.status(201).json({
        ...result,
        message: 'Pendaftaran diterima. Mohon tunggu persetujuan Ketua RT.',
      });
    },

    async login(req: Request, res: Response) {
      const input = loginSchema.parse(req.body);
      const result = await services.auth.login(input, {
        userAgent: req.headers['user-agent'] ?? null,
        ip: req.ip ?? null,
      });
      res.cookie(COOKIE_NAME, result.refreshToken, cookieOpts());
      res.json({ accessToken: result.accessToken, user: result.user });
    },

    async refresh(req: Request, res: Response) {
      const raw = req.cookies?.[COOKIE_NAME] as string | undefined;
      const result = await services.auth.refresh(raw, {
        userAgent: req.headers['user-agent'] ?? null,
        ip: req.ip ?? null,
      });
      res.cookie(COOKIE_NAME, result.refreshToken, cookieOpts());
      res.json({ accessToken: result.accessToken });
    },

    async logout(req: Request, res: Response) {
      const raw = req.cookies?.[COOKIE_NAME] as string | undefined;
      await services.auth.logout(raw);
      res.clearCookie(COOKIE_NAME, { ...cookieOpts(), maxAge: undefined });
      res.status(204).send();
    },

    async me(req: Request, res: Response) {
      const user = await services.auth.me(req.user!.id);
      res.json({ user });
    },
  };
}
