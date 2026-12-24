import { z } from 'zod';

export const verifyWargaSchema = z.object({
  houseCode: z
    .string()
    .regex(/^W-\d{3}$/, 'Kode warga harus format W-001')
    .optional(),
  block: z
    .string()
    .regex(/^[A-F]$/, 'Blok harus A sampai F')
    .optional(),
});
export type VerifyWargaInput = z.infer<typeof verifyWargaSchema>;

export const rejectWargaSchema = z.object({
  reason: z.string().min(3, 'Alasan penolakan wajib diisi').max(300),
});

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type Pagination = z.infer<typeof paginationSchema>;
