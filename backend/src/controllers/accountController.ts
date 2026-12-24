import type { Request, Response } from 'express';
import { z } from 'zod';
import { pageSchema, correctionSchema, decideSchema, revealNikSchema } from '../validation/stage5.schemas.js';
import type { Services } from '../services/index.js';

const codeSchema = z.object({ code: z.string().min(6).max(6) });
const passwordSchema = z.object({ password: z.string().min(1) });

export function makeAccountController(services: Services) {
  const a = services.account;
  return {
    async biodata(req: Request, res: Response) {
      res.json(await a.myBiodata(req.user!));
    },
    async submitCorrection(req: Request, res: Response) {
      const d = correctionSchema.parse(req.body);
      res.status(201).json(await a.submitCorrection(req.user!, d.field, d.oldValue, d.newValue));
    },
    async listCorrections(req: Request, res: Response) {
      const { page, pageSize } = pageSchema.parse(req.query);
      res.json(await a.listCorrections(req.user!, page, pageSize));
    },
    async decideCorrection(req: Request, res: Response) {
      const { decision } = decideSchema.parse(req.body);
      res.json(await a.decideCorrection(req.user!, req.params.id!, decision));
    },
    async revealNik(req: Request, res: Response) {
      const { password } = revealNikSchema.parse(req.body);
      res.json(await a.revealNik(req.user!, req.params.id!, password));
    },
    async pseudonymize(req: Request, res: Response) {
      res.json({ ...(await a.pseudonymize(req.user!, req.params.id!)), message: 'Data warga telah dipseudonimisasi.' });
    },
    async mfaStatus(req: Request, res: Response) {
      res.json(await a.mfaStatus(req.user!));
    },
    async mfaSetup(req: Request, res: Response) {
      res.json(await a.mfaSetup(req.user!));
    },
    async mfaEnable(req: Request, res: Response) {
      const { code } = codeSchema.parse(req.body);
      res.json(await a.mfaEnable(req.user!, code));
    },
    async mfaDisable(req: Request, res: Response) {
      const { password } = passwordSchema.parse(req.body);
      res.json(await a.mfaDisable(req.user!, password));
    },
  };
}
