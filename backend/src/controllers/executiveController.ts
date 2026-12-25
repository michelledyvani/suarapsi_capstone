import type { Request, Response } from 'express';
import { currentPeriod } from '../services/dashboardService.js';
import { runEtlAndReconcile } from '../services/etlService.js';
import {
  sieQuerySchema,
  keuanganQuerySchema,
  tagihanQuerySchema,
  mutasiQuerySchema,
  proyeksiQuerySchema,
  exportQuerySchema,
} from '../validation/dashboard.schemas.js';
import type { Services } from '../services/index.js';

export function makeExecutiveController(services: Services) {
  const d = services.dashboard;
  return {
    async summary(req: Request, res: Response) {
      const { period } = sieQuerySchema.parse(req.query);
      res.json(await d.overview(req.user!, period ?? currentPeriod()));
    },
    async keuangan(req: Request, res: Response) {
      const q = keuanganQuerySchema.parse(req.query);
      res.json(await d.rtKeuangan(req.user!, q.rtId, q.period ?? currentPeriod()));
    },
    async tagihan(req: Request, res: Response) {
      const q = tagihanQuerySchema.parse(req.query);
      res.json(await d.rtTagihan(req.user!, q.rtId, q.period ?? currentPeriod(), q.block, q.page, q.pageSize));
    },
    async mutasi(req: Request, res: Response) {
      const q = mutasiQuerySchema.parse(req.query);
      res.json(await d.rtMutasi(req.user!, q.rtId, q.pocketType, q.page, q.pageSize));
    },
    async proyeksiKas(req: Request, res: Response) {
      const q = proyeksiQuerySchema.parse(req.query);
      res.json(await d.proyeksiKas(req.user!, q.rtId, q.period ?? currentPeriod()));
    },
    async presensi(req: Request, res: Response) {
      const q = keuanganQuerySchema.parse(req.query);
      res.json(await d.presensi(req.user!, q.rtId));
    },
    async aduan(req: Request, res: Response) {
      const q = keuanganQuerySchema.parse(req.query);
      res.json(await d.aduan(req.user!, q.rtId));
    },
    async proyeksiAduan(req: Request, res: Response) {
      const q = proyeksiQuerySchema.parse(req.query);
      res.json(await d.proyeksiAduan(req.user!, q.rtId, q.period ?? currentPeriod()));
    },
    async exportReport(req: Request, res: Response) {
      const q = exportQuerySchema.parse(req.query);
      const file = await d.exportReport(req.user!, q.period ?? currentPeriod(), q.format, q.rtId);
      res.setHeader('Content-Type', file.mime);
      res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
      res.setHeader('X-Checksum-SHA256', file.checksum);
      res.send(file.buffer);
    },
    // ETL terjadwal + rekonsiliasi saldo (KETUA_RW).
    async etl(req: Request, res: Response) {
      const { period } = sieQuerySchema.parse(req.query);
      res.json(await runEtlAndReconcile(period ?? currentPeriod()));
    },
  };
}
