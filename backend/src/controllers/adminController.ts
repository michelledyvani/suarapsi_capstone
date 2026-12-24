import type { Request, Response } from 'express';
import { paginationSchema, verifyWargaSchema, rejectWargaSchema } from '../validation/admin.schemas.js';
import type { Services } from '../services/index.js';

export function makeAdminController(services: Services) {
  return {
    async listPendingWarga(req: Request, res: Response) {
      const { page, pageSize } = paginationSchema.parse(req.query);
      const result = await services.admin.listPending(req.user!, page, pageSize);
      res.json({ ...result, page, pageSize });
    },

    async verifyWarga(req: Request, res: Response) {
      const data = verifyWargaSchema.parse(req.body);
      const user = await services.admin.verifyWarga(req.user!, req.params.id!, data);
      res.json({
        message: 'Warga berhasil diverifikasi.',
        user: { id: user.id, status: user.status, houseCode: user.houseCode, block: user.block },
      });
    },

    async rejectWarga(req: Request, res: Response) {
      const { reason } = rejectWargaSchema.parse(req.body);
      const result = await services.admin.rejectWarga(req.user!, req.params.id!, reason);
      res.json({ message: 'Pendaftaran warga ditolak.', id: result.id });
    },
  };
}
