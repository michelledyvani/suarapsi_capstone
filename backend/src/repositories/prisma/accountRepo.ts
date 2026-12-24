import { PrismaClient, UserStatus as PUser, CorrectionStatus as PCorr } from '@prisma/client';
import { decrypt, encrypt, currentKeyVersion } from '../../lib/crypto.js';
import { maskNik, maskPhone } from '../../lib/mask.js';
import type { AccountRepo, CorrectionItem, Paginated } from '../interfaces.js';
import type { BiodataView, CorrectionStatus } from '../../types/domain.js';

export function createAccountRepo(prisma: PrismaClient): AccountRepo {
  async function decodeCorrection(c: {
    id: string; userId: string; field: string; oldValueEnc: Buffer | Uint8Array; newValueEnc: Buffer | Uint8Array;
    status: string; createdAt: Date; user?: { rtId: string | null };
  }): Promise<CorrectionItem> {
    return {
      id: c.id, userId: c.userId, userRtId: c.user?.rtId ?? null, field: c.field,
      oldValue: decrypt(Buffer.from(c.oldValueEnc)) ?? '', newValue: decrypt(Buffer.from(c.newValueEnc)) ?? '',
      status: c.status as CorrectionStatus, createdAt: c.createdAt,
    };
  }

  return {
    async getBiodata(userId): Promise<BiodataView | null> {
      const u = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, fullName: true, email: true, block: true, houseCode: true, nikEnc: true, phoneEnc: true },
      });
      if (!u) return null;
      return {
        id: u.id, fullName: u.fullName, email: u.email, block: u.block, houseCode: u.houseCode,
        nikMasked: maskNik(u.nikEnc ? decrypt(Buffer.from(u.nikEnc)) : null),
        phoneMasked: maskPhone(u.phoneEnc ? decrypt(Buffer.from(u.phoneEnc)) : null),
      };
    },
    async revealNik(userId) {
      const u = await prisma.user.findUnique({ where: { id: userId }, select: { nikEnc: true } });
      return u?.nikEnc ? decrypt(Buffer.from(u.nikEnc)) : null;
    },
    async submitCorrection(input) {
      const c = await prisma.biodataCorrection.create({
        data: {
          userId: input.userId, field: input.field, requestedById: input.userId,
          oldValueEnc: encrypt(input.oldValue), newValueEnc: encrypt(input.newValue), keyVersion: currentKeyVersion(),
        },
      });
      return decodeCorrection(c);
    },
    async listPendingCorrectionsByRt(rtId, page, pageSize): Promise<Paginated<CorrectionItem>> {
      const where = { status: PCorr.DIAJUKAN, user: { rtId } };
      const [rows, total] = await Promise.all([
        prisma.biodataCorrection.findMany({ where, include: { user: { select: { rtId: true } } }, orderBy: { createdAt: 'asc' }, skip: (page - 1) * pageSize, take: pageSize }),
        prisma.biodataCorrection.count({ where }),
      ]);
      return { items: await Promise.all(rows.map(decodeCorrection)), total };
    },
    async getCorrection(id) {
      const c = await prisma.biodataCorrection.findUnique({ where: { id }, include: { user: { select: { rtId: true } } } });
      return c ? decodeCorrection(c) : null;
    },
    async decideCorrection(id, decision) {
      const c = await prisma.biodataCorrection.findUniqueOrThrow({ where: { id } });
      await prisma.biodataCorrection.update({
        where: { id }, data: { status: decision === 'DISETUJUI' ? PCorr.DISETUJUI : PCorr.DITOLAK, reviewedAt: new Date() },
      });
      if (decision === 'DISETUJUI') {
        const newValue = decrypt(Buffer.from(c.newValueEnc)) ?? '';
        if (c.field === 'block') await prisma.user.update({ where: { id: c.userId }, data: { block: newValue } });
        else if (c.field === 'fullName') await prisma.user.update({ where: { id: c.userId }, data: { fullName: newValue } });
        else if (c.field === 'phone') await prisma.user.update({ where: { id: c.userId }, data: { phoneEnc: encrypt(newValue) } });
      }
    },
    async pseudonymize(userId) {
      await prisma.user.update({
        where: { id: userId },
        data: { status: PUser.ERASED, nikEnc: null, kkEnc: null, phoneEnc: null, nikBlindIndex: null, fullName: 'Warga Dihapus', erasedAt: new Date() },
      });
    },
  };
}
