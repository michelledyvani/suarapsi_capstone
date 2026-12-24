import 'dotenv/config';
import { z } from 'zod';

/**
 * Validasi environment variable dengan Zod.
 * Gagal cepat (fail-fast) bila konfigurasi tidak lengkap/salah.
 */
const base64Key32 = z
  .string()
  .min(1, 'wajib diisi')
  .refine((v) => {
    try {
      return Buffer.from(v, 'base64').length === 32;
    } catch {
      return false;
    }
  }, 'harus base64 dari 32 byte (gunakan: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'base64\'))")');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),

  DATABASE_URL: z.string().min(1),
  DIRECT_URL: z.string().min(1).optional(),

  JWT_ACCESS_SECRET: z.string().min(16),
  JWT_REFRESH_SECRET: z.string().min(16),
  ACCESS_TOKEN_TTL_MIN: z.coerce.number().int().positive().default(15),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
  LOGIN_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  LOGIN_LOCK_MINUTES: z.coerce.number().int().positive().default(15),

  ENCRYPTION_KEY: base64Key32,
  ENCRYPTION_KEY_VERSION: z.coerce.number().int().positive().default(1),
  BLIND_INDEX_KEY: base64Key32,

  CORS_ORIGINS: z
    .string()
    .default('http://localhost:5173')
    .transform((v) => v.split(',').map((s) => s.trim()).filter(Boolean)),

  UPLOAD_DIR: z.string().default('./uploads'),
  MAX_UPLOAD_BYTES: z.coerce.number().int().positive().default(2_097_152),

  DEMO_PASSWORD: z.string().min(8).default('GantiAku#2026'),
  SEED_MIN_ROWS: z.coerce.number().int().positive().default(100_000),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues
    .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
    .join('\n');
  // eslint-disable-next-line no-console
  console.error(`\n[ENV] Konfigurasi tidak valid:\n${issues}\n`);
  process.exit(1);
}

export const env = parsed.data;
export type Env = typeof env;
