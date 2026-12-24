import { z } from 'zod';

export const pageSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

// akun
export const correctionSchema = z.object({
  field: z.enum(['block', 'phone', 'fullName']),
  oldValue: z.string().max(200).default(''),
  newValue: z.string().min(1, 'Nilai baru wajib diisi').max(200),
});
export const decideSchema = z.object({ decision: z.enum(['DISETUJUI', 'DITOLAK']) });
export const revealNikSchema = z.object({ password: z.string().min(1, 'Kata sandi wajib diisi') });

// kegiatan
export const createEventSchema = z.object({
  title: z.string().min(3).max(120),
  description: z.string().min(1).max(1000),
  startsAt: z.string().datetime({ message: 'Waktu mulai harus ISO-8601' }),
  location: z.string().min(1).max(120),
  quota: z.coerce.number().int().positive().optional(),
});
export const rsvpSchema = z.object({
  status: z.enum(['HADIR', 'TIDAK_HADIR', 'MUNGKIN']),
  guests: z.coerce.number().int().min(0).max(10).default(0),
});
export const checkInSchema = z.object({ token: z.string().min(3) });
export const manualCheckInSchema = z.object({ userId: z.string().min(1) });

// pengumuman
export const createAnnouncementSchema = z.object({
  level: z.enum(['NORMAL', 'PENTING', 'DARURAT']),
  title: z.string().min(3).max(120),
  body: z.string().min(1).max(2000),
});

// aduan
export const createComplaintSchema = z.object({
  category: z.enum(['KEAMANAN', 'KEBERSIHAN', 'FASILITAS_UMUM', 'SOSIAL', 'LAINNYA']),
  title: z.string().min(3).max(120),
  description: z.string().min(1).max(2000),
  isAnonymous: z.coerce.boolean().default(false),
  targetHours: z.coerce.number().int().refine((v) => [24, 48, 72].includes(v), 'Target harus 24, 48, atau 72 jam'),
});
export const complaintListSchema = pageSchema.extend({
  category: z.enum(['KEAMANAN', 'KEBERSIHAN', 'FASILITAS_UMUM', 'SOSIAL', 'LAINNYA']).optional(),
});
export const complaintStatusSchema = z.object({ status: z.enum(['BARU', 'DIPROSES', 'SELESAI', 'DITOLAK']) });

// surat
export const requestLetterSchema = z.object({
  type: z.enum(['DOMISILI', 'PENGANTAR_KTP', 'SKTM', 'KETERANGAN_USAHA', 'KELAHIRAN', 'KEMATIAN', 'LAINNYA']),
  purpose: z.string().min(3, 'Keperluan wajib diisi').max(300),
});

// arsip
export const meetingSearchSchema = pageSchema.extend({ q: z.string().max(100).optional() });
