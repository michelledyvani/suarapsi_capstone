import { PrismaClient, Role as PRole, UserStatus as PStatus } from '@prisma/client';
import type { CreatePendingUserInput, Paginated, UserRepo } from '../interfaces.js';
import type { Role, UserRecord, UserStatus } from '../../types/domain.js';

type PrismaUser = {
  id: string; email: string; passwordHash: string; role: PRole; status: PStatus;
  rtId: string | null; fullName: string; block: string | null; houseCode: string | null;
  failedLoginCount: number; lockedUntil: Date | null;
  mfaEnabled: boolean; mfaSecret: string | null;
};

const map = (u: PrismaUser): UserRecord => ({
  id: u.id,
  email: u.email,
  passwordHash: u.passwordHash,
  role: u.role as unknown as Role,
  status: u.status as unknown as UserStatus,
  rtId: u.rtId,
  fullName: u.fullName,
  block: u.block,
  houseCode: u.houseCode,
  failedLoginCount: u.failedLoginCount,
  lockedUntil: u.lockedUntil,
  mfaEnabled: u.mfaEnabled,
  mfaSecret: u.mfaSecret,
});

const SELECT = {
  id: true, email: true, passwordHash: true, role: true, status: true, rtId: true,
  fullName: true, block: true, houseCode: true, failedLoginCount: true, lockedUntil: true,
  mfaEnabled: true, mfaSecret: true,
} as const;

export function createUserRepo(prisma: PrismaClient): UserRepo {
  return {
    async findByEmail(email) {
      const u = await prisma.user.findUnique({ where: { email }, select: SELECT });
      return u ? map(u) : null;
    },
    async findById(id) {
      const u = await prisma.user.findUnique({ where: { id }, select: SELECT });
      return u ? map(u) : null;
    },
    async findByNikBlindIndex(blindIndex) {
      const u = await prisma.user.findUnique({ where: { nikBlindIndex: blindIndex }, select: SELECT });
      return u ? map(u) : null;
    },
    async createPending(input: CreatePendingUserInput) {
      const u = await prisma.user.create({
        data: {
          email: input.email,
          passwordHash: input.passwordHash,
          role: PRole.WARGA,
          status: PStatus.PENDING,
          rtId: input.rtId,
          fullName: input.fullName,
          nikEnc: input.nikEnc,
          kkEnc: input.kkEnc,
          phoneEnc: input.phoneEnc,
          keyVersion: input.keyVersion,
          nikBlindIndex: input.nikBlindIndex,
          privacyConsentAt: input.privacyConsentAt,
        },
        select: SELECT,
      });
      return map(u);
    },
    async recordLoginSuccess(id) {
      await prisma.user.update({ where: { id }, data: { failedLoginCount: 0, lockedUntil: null } });
    },
    async recordLoginFailure(id, failedCount, lockedUntil) {
      await prisma.user.update({ where: { id }, data: { failedLoginCount: failedCount, lockedUntil } });
    },
    async activate(id, data) {
      const u = await prisma.user.update({
        where: { id },
        data: {
          status: PStatus.ACTIVE,
          verifiedAt: new Date(),
          verifiedById: data.verifiedById,
          ...(data.houseCode ? { houseCode: data.houseCode } : {}),
          ...(data.block ? { block: data.block } : {}),
        },
        select: SELECT,
      });
      return map(u);
    },
    async reject(id, data) {
      const u = await prisma.user.update({
        where: { id },
        data: { status: PStatus.ERASED, verifiedById: data.reviewedById, erasedAt: new Date() },
        select: SELECT,
      });
      return map(u);
    },
    async listPendingByRt(rtId, page, pageSize): Promise<Paginated<UserRecord>> {
      const where = { rtId, status: PStatus.PENDING } as const;
      const [items, total] = await Promise.all([
        prisma.user.findMany({
          where, select: SELECT, orderBy: { createdAt: 'asc' },
          skip: (page - 1) * pageSize, take: pageSize,
        }),
        prisma.user.count({ where }),
      ]);
      return { items: items.map(map), total };
    },
    async updateMfa(id, data) {
      await prisma.user.update({
        where: { id },
        data: {
          ...(data.secret !== undefined ? { mfaSecret: data.secret } : {}),
          ...(data.enabled !== undefined ? { mfaEnabled: data.enabled } : {}),
        },
      });
    },
    async updatePassword(id, passwordHash) {
      await prisma.user.update({ where: { id }, data: { passwordHash } });
    },
  };
}
