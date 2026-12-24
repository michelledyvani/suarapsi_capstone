import { z } from 'zod';

const digits = (len: number, label: string) =>
  z.string().regex(new RegExp(`^\\d{${len}}$`), `${label} harus ${len} digit angka`);

export const registerSchema = z.object({
  rtJoinCode: z.string().min(3, 'Kode RT wajib diisi'),
  email: z.string().email('Format email tidak valid'),
  password: z
    .string()
    .min(8, 'Kata sandi minimal 8 karakter')
    .max(128, 'Kata sandi terlalu panjang'),
  fullName: z.string().min(2, 'Nama lengkap wajib diisi').max(120),
  nik: digits(16, 'NIK'),
  kk: digits(16, 'Nomor KK'),
  phone: z
    .string()
    .regex(/^08\d{8,13}$/, 'Nomor HP harus diawali 08 dan 10-15 digit'),
  agreePrivacy: z.literal(true, {
    errorMap: () => ({ message: 'Persetujuan privasi wajib dicentang' }),
  }),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string().email('Format email tidak valid'),
  password: z.string().min(1, 'Kata sandi wajib diisi'),
  code: z.string().optional(), // kode TOTP bila MFA aktif
});
export type LoginInput = z.infer<typeof loginSchema>;
