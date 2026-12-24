import { z } from 'zod';

const period = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Periode harus format YYYY-MM').optional();
const pocketType = z.enum(['OPERASIONAL', 'SOSIAL_KEMATIAN', 'PEMBANGUNAN', 'DARURAT']).optional();

export const sieQuerySchema = z.object({ period });
export const keuanganQuerySchema = z.object({ rtId: z.string().optional(), period });
export const tagihanQuerySchema = z.object({
  rtId: z.string().optional(),
  period,
  block: z.string().regex(/^[A-F]$/, 'Blok A-F').optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export const mutasiQuerySchema = z.object({
  rtId: z.string().optional(),
  pocketType,
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export const proyeksiQuerySchema = z.object({ rtId: z.string().optional(), period });
export const exportQuerySchema = z.object({
  rtId: z.string().optional(),
  period,
  format: z.enum(['csv', 'pdf']).default('csv'),
});
