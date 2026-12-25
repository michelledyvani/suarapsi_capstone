import type { Request, Response } from 'express';
import type { Services } from '../services/index.js';

export function makeAuditController(services: Services) {
  return {
    async verify(_req: Request, res: Response) {
      const result = await services.audit.verify();
      res.status(result.ok ? 200 : 409).json({
        valid: result.ok,
        checked: result.checked,
        brokenSeq: result.brokenSeq,
        message: result.ok
          ? 'Rantai audit utuh dan tidak ada manipulasi.'
          : 'Rantai audit terdeteksi tidak konsisten.',
      });
    },

    async list(req: Request, res: Response) {
      const page = Math.max(1, Number(req.query.page ?? 1) || 1);
      const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize ?? 25) || 25));
      res.json(await services.audit.list(page, pageSize));
    },
  };
}
