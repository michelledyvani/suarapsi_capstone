import { PrismaClient, Prisma } from '@prisma/client';
import { GENESIS_HASH } from '../../lib/audit.js';
import type { AuditRepo } from '../interfaces.js';
import type { AuditRow } from '../../types/domain.js';

// Kunci advisory tetap untuk serialisasi penulisan rantai audit.
const AUDIT_LOCK_KEY = 918_273_645n;

const map = (r: {
  id: string; seq: bigint; actorId: string | null; action: string; entity: string;
  entityId: string | null; rtId: string | null; payload: Prisma.JsonValue;
  prevHash: string; hash: string; createdAt: Date;
}): AuditRow => ({ ...r, payload: r.payload });

export function createAuditRepo(prisma: PrismaClient): AuditRepo {
  return {
    async append(input, compute) {
      // pg_advisory_xact_lock + ambil seq/prevHash terakhir + insert, atomik.
      return prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(${AUDIT_LOCK_KEY})`;
        const last = await tx.auditLog.findFirst({ orderBy: { seq: 'desc' } });
        const seq = (last?.seq ?? 0n) + 1n;
        const prevHash = last?.hash ?? GENESIS_HASH;
        const createdAt = new Date();
        const { id, hash } = compute(seq, prevHash, createdAt);
        const row = await tx.auditLog.create({
          data: {
            id, seq, actorId: input.actorId, action: input.action, entity: input.entity,
            entityId: input.entityId, rtId: input.rtId,
            payload: input.payload as Prisma.InputJsonValue, prevHash, hash, createdAt,
          },
        });
        return map(row);
      });
    },
    async listOrdered(afterSeq, limit) {
      const rows = await prisma.auditLog.findMany({
        where: { seq: { gt: afterSeq } },
        orderBy: { seq: 'asc' },
        take: limit,
      });
      return rows.map(map);
    },
    async listRecent(page, pageSize) {
      const [rows, total] = await Promise.all([
        prisma.auditLog.findMany({ orderBy: { seq: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
        prisma.auditLog.count(),
      ]);
      return { items: rows.map(map), total };
    },
    async count() {
      return prisma.auditLog.count();
    },
  };
}
