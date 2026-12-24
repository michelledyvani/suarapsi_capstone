import { z } from 'zod';

const period = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Periode harus format YYYY-MM');
const posStatus = z.enum(['BELUM_BAYAR', 'TERLAMBAT', 'MENUNGGU_VERIFIKASI', 'LUNAS']);
const pocketType = z.enum(['OPERASIONAL', 'SOSIAL_KEMATIAN', 'PEMBANGUNAN', 'DARURAT']);

export const billQuerySchema = z.object({
  status: posStatus.optional(),
  period: period.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const generateBillsSchema = z.object({ period });

export const submitProofSchema = z.object({
  method: z.enum(['QRIS', 'TRANSFER', 'TUNAI']),
});

export const verifyProofSchema = z
  .object({
    decision: z.enum(['APPROVE', 'REJECT']),
    reason: z.string().max(300).optional(),
  })
  .refine((v) => v.decision !== 'REJECT' || (v.reason && v.reason.trim().length >= 3), {
    message: 'Alasan penolakan wajib diisi (minimal 3 karakter)',
    path: ['reason'],
  });

export const expenseSchema = z.object({
  pocketType,
  amount: z.coerce.number().int().positive('Nominal harus lebih dari 0'),
  description: z.string().min(3, 'Keterangan wajib diisi').max(200),
  category: z.string().max(50).optional(),
});

export const mutationQuerySchema = z.object({
  pocketType: pocketType.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
