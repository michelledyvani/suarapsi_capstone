import { PrismaClient } from '@prisma/client';
import type { RefreshTokenRepo } from '../interfaces.js';
import type { RefreshTokenRecord } from '../../types/domain.js';

const SELECT = {
  id: true, userId: true, tokenHash: true, familyId: true,
  expiresAt: true, revokedAt: true, replacedById: true,
} as const;

export function createRefreshTokenRepo(prisma: PrismaClient): RefreshTokenRepo {
  return {
    async create(input): Promise<RefreshTokenRecord> {
      return prisma.refreshToken.create({
        data: {
          userId: input.userId,
          tokenHash: input.tokenHash,
          familyId: input.familyId,
          expiresAt: input.expiresAt,
          userAgent: input.userAgent ?? null,
          ip: input.ip ?? null,
        },
        select: SELECT,
      });
    },
    async findByHash(tokenHash) {
      return prisma.refreshToken.findUnique({ where: { tokenHash }, select: SELECT });
    },
    async markReplaced(id, replacedById) {
      await prisma.refreshToken.update({ where: { id }, data: { replacedById } });
    },
    async revoke(id) {
      await prisma.refreshToken.update({ where: { id }, data: { revokedAt: new Date() } });
    },
    async revokeFamily(familyId) {
      await prisma.refreshToken.updateMany({
        where: { familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    },
    async revokeAllForUser(userId) {
      await prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    },
  };
}
