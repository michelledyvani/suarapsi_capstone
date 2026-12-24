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
  };
}
