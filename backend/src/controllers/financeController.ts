import type { Request, Response } from 'express';
import { AppError } from '../middleware/error.js';
import { sanitizeImage } from '../lib/imageSanitize.js';
import { saveUploadBuffer, resolveUploadPath } from '../lib/storage.js';
import { paginationSchema } from '../validation/admin.schemas.js';
import {
  billQuerySchema,
  generateBillsSchema,
  submitProofSchema,
  verifyProofSchema,
  expenseSchema,
  mutationQuerySchema,
} from '../validation/finance.schemas.js';
import type { Services } from '../services/index.js';

export function makeFinanceController(services: Services) {
  return {
    // ---- Warga (/keuangan) ----
    async listMyBills(req: Request, res: Response) {
      const q = billQuerySchema.parse(req.query);
      res.json(await services.finance.listMyBills(req.user!, { status: q.status, period: q.period }, q.page, q.pageSize));
    },

    async submitProof(req: Request, res: Response) {
      const { method } = submitProofSchema.parse(req.body);
      if (!req.file) throw new AppError(400, 'BERKAS', 'Mohon lampirkan foto bukti bayar (JPG/PNG).');
      const clean = sanitizeImage(req.file.buffer); // melempar InvalidImageError bila bukan JPG/PNG
      const filename = await saveUploadBuffer(clean.buffer, clean.ext);
      const result = await services.finance.submitProof(req.user!, req.params.id!, {
        method, filePath: filename, fileMime: clean.mime,
      });
      res.status(201).json(result);
    },

    async getProofFile(req: Request, res: Response) {
      const { filePath, mime } = await services.finance.getProofFile(req.user!, req.params.id!);
      res.type(mime);
      res.sendFile(resolveUploadPath(filePath), (err) => {
        if (err && !res.headersSent) {
          res.status(404).json({ error: { code: 'TIDAK_DITEMUKAN', message: 'Berkas tidak ditemukan.' } });
        }
      });
    },

    // ---- Pengurus/Ketua (/admin/keuangan) ----
    async generateBills(req: Request, res: Response) {
      const { period } = generateBillsSchema.parse(req.body);
      const result = await services.finance.generateBills(req.user!, period);
      res.status(201).json({ ...result, message: `Tagihan periode ${period} dibuat (${result.created} tagihan).` });
    },

    async listRtBills(req: Request, res: Response) {
      const q = billQuerySchema.parse(req.query);
      res.json(await services.finance.listRtBills(req.user!, { status: q.status, period: q.period }, q.page, q.pageSize));
    },

    async listPendingProofs(req: Request, res: Response) {
      const { page, pageSize } = paginationSchema.parse(req.query);
      res.json(await services.finance.listPendingProofs(req.user!, page, pageSize));
    },

    async verifyProof(req: Request, res: Response) {
      const { decision, reason } = verifyProofSchema.parse(req.body);
      res.json(await services.finance.verifyProof(req.user!, req.params.id!, decision, reason));
    },

    async listPockets(req: Request, res: Response) {
      res.json(await services.finance.listPockets(req.user!));
    },

    async createExpense(req: Request, res: Response) {
      const data = expenseSchema.parse(req.body);
      res.status(201).json(await services.finance.createExpense(req.user!, data));
    },

    async listMutations(req: Request, res: Response) {
      const q = mutationQuerySchema.parse(req.query);
      res.json(await services.finance.listMutations(req.user!, q.pocketType, q.page, q.pageSize));
    },
  };
}
