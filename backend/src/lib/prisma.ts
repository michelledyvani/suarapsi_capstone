import { PrismaClient } from '@prisma/client';

/**
 * Singleton PrismaClient. Hindari membuat banyak koneksi saat hot-reload (tsx).
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

// Cache di global SELALU (termasuk produksi): di serverless/Vercel tiap invocation
// "hangat" memakai ulang client yang sama → hindari ledakan koneksi ke Postgres.
globalForPrisma.prisma = prisma;
