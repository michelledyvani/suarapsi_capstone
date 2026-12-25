import {
  PrismaClient,
  DuesStatus as PDues,
  ProofStatus as PProof,
  MutationDirection as PDir,
  UserStatus as PUser,
  Prisma,
} from '@prisma/client';
import { DUES_DEFINITIONS, POS_TO_POCKET } from '../../config/dues.js';
import type {
  ApproveResult,
  BillFilter,
  CreateExpenseInput,
  CreateProofInput,
  ExpenseResult,
  FinanceRepo,
  Paginated,
} from '../interfaces.js';
import type {
  BillRecord,
  DuesPos,
  DuesStatus,
  MutationRecord,
  PaymentMethod,
  PocketRecord,
  PocketType,
  ProofRecord,
} from '../../types/domain.js';

type BillWithRt = {
  id: string; userId: string; pos: string; period: string; amount: bigint;
  dueDate: Date; status: string; paidAt: Date | null; user: { rtId: string | null };
};
const mapBill = (b: BillWithRt): BillRecord => ({
  id: b.id, userId: b.userId, userRtId: b.user.rtId, pos: b.pos as DuesPos,
  period: b.period, amount: b.amount, dueDate: b.dueDate, status: b.status as DuesStatus,
  paidAt: b.paidAt,
});

type ProofWithRt = {
  id: string; billId: string; userId: string; method: string; amount: bigint;
  filePath: string; fileMime: string; status: string; verifiedById: string | null;
  bill: { user: { rtId: string | null } };
};
const mapProof = (p: ProofWithRt): ProofRecord => ({
  id: p.id, billId: p.billId, userId: p.userId, userRtId: p.bill.user.rtId,
  method: p.method as PaymentMethod, amount: p.amount, filePath: p.filePath,
  fileMime: p.fileMime, status: p.status as ProofRecord['status'], verifiedById: p.verifiedById,
});

const mapMutation = (m: {
  id: string; pocketId: string; direction: string; amount: bigint; balanceAfter: bigint;
  description: string; category: string | null; occurredAt: Date; createdById: string;
}): MutationRecord => ({
  id: m.id, pocketId: m.pocketId, direction: m.direction as MutationRecord['direction'],
  amount: m.amount, balanceAfter: m.balanceAfter, description: m.description,
  category: m.category, occurredAt: m.occurredAt, createdById: m.createdById,
});

const BILL_INC = { user: { select: { rtId: true } } } as const;

export function createFinanceRepo(prisma: PrismaClient): FinanceRepo {
  function billWhere(filter: BillFilter): Prisma.DuesBillWhereInput {
    return {
      ...(filter.status ? { status: filter.status as PDues } : {}),
      ...(filter.period ? { period: filter.period } : {}),
    };
  }

  return {
    async listBillsForUser(userId, filter, page, pageSize): Promise<Paginated<BillRecord>> {
      const where = { userId, ...billWhere(filter) };
      const [items, total] = await Promise.all([
        prisma.duesBill.findMany({ where, include: BILL_INC, orderBy: [{ period: 'desc' }, { pos: 'asc' }], skip: (page - 1) * pageSize, take: pageSize }),
        prisma.duesBill.count({ where }),
      ]);
      return { items: items.map(mapBill), total };
    },

    async listBillsByRt(rtId, filter, page, pageSize): Promise<Paginated<BillRecord>> {
      const where = { user: { rtId }, ...billWhere(filter) };
      const [items, total] = await Promise.all([
        prisma.duesBill.findMany({ where, include: BILL_INC, orderBy: [{ period: 'desc' }], skip: (page - 1) * pageSize, take: pageSize }),
        prisma.duesBill.count({ where }),
      ]);
      return { items: items.map(mapBill), total };
    },

    async getBillById(id) {
      const b = await prisma.duesBill.findUnique({ where: { id }, include: BILL_INC });
      return b ? mapBill(b) : null;
    },

    async generateBills(rtId, period, dueDate) {
      const [y, m] = period.split('-').map(Number);
      const warga = await prisma.user.findMany({
        where: { rtId, status: PUser.ACTIVE, houseCode: { not: null } },
        select: { id: true },
      });
      const data: Prisma.DuesBillCreateManyInput[] = [];
      for (const u of warga) {
        for (const d of DUES_DEFINITIONS) {
          data.push({
            userId: u.id, pos: d.pos as DuesPos as never, period,
            periodYear: y!, periodMonth: m!, amount: BigInt(d.amount), dueDate,
            status: PDues.BELUM_BAYAR,
          });
        }
      }
      const res = await prisma.duesBill.createMany({ data, skipDuplicates: true });
      return { created: res.count };
    },

    async createProof(input: CreateProofInput) {
      return prisma.$transaction(async (tx) => {
        const proof = await tx.duesPaymentProof.create({
          data: {
            billId: input.billId, userId: input.userId, method: input.method as never,
            amount: input.amount, filePath: input.filePath, fileMime: input.fileMime,
            fileData: input.fileData ? new Uint8Array(input.fileData) : null,
            status: PProof.MENUNGGU,
          },
          include: { bill: { select: { user: { select: { rtId: true } } } } },
        });
        await tx.duesBill.update({ where: { id: input.billId }, data: { status: PDues.MENUNGGU_VERIFIKASI } });
        return mapProof(proof);
      });
    },

    async getProofById(id) {
      const p = await prisma.duesPaymentProof.findUnique({
        where: { id }, include: { bill: { select: { user: { select: { rtId: true } } } } },
      });
      return p ? mapProof(p) : null;
    },

    async getProofBytes(id) {
      const p = await prisma.duesPaymentProof.findUnique({
        where: { id }, select: { fileData: true, fileMime: true },
      });
      if (!p || !p.fileData) return null;
      return { fileData: Buffer.from(p.fileData), fileMime: p.fileMime };
    },

    async listPendingProofsByRt(rtId, page, pageSize): Promise<Paginated<ProofRecord>> {
      const where: Prisma.DuesPaymentProofWhereInput = { status: PProof.MENUNGGU, bill: { user: { rtId } } };
      const [items, total] = await Promise.all([
        prisma.duesPaymentProof.findMany({ where, include: { bill: { select: { user: { select: { rtId: true } } } } }, orderBy: { createdAt: 'asc' }, skip: (page - 1) * pageSize, take: pageSize }),
        prisma.duesPaymentProof.count({ where }),
      ]);
      return { items: items.map(mapProof), total };
    },

    async approveProof(proofId, verifierId): Promise<ApproveResult> {
      return prisma.$transaction(async (tx) => {
        // Anti double-approve: hanya transisi dari MENUNGGU yang berhasil.
        const cas = await tx.duesPaymentProof.updateMany({
          where: { id: proofId, status: PProof.MENUNGGU },
          data: { status: PProof.DISETUJUI, verifiedById: verifierId, verifiedAt: new Date() },
        });
        if (cas.count === 0) return { applied: false };

        const proof = await tx.duesPaymentProof.findUniqueOrThrow({
          where: { id: proofId }, include: { bill: { include: { user: { select: { rtId: true } } } } },
        });
        const pocketType = POS_TO_POCKET[proof.bill.pos as DuesPos];
        const pocket = await tx.cashPocket.findUniqueOrThrow({
          where: { rtId_type: { rtId: proof.bill.user.rtId!, type: pocketType as never } },
        });
        const balanceAfter = pocket.balance + proof.amount;
        const mutation = await tx.cashMutation.create({
          data: {
            pocketId: pocket.id, direction: PDir.MASUK, amount: proof.amount, balanceAfter,
            description: `Iuran ${proof.bill.pos} ${proof.bill.period}`, relatedProofId: proof.id,
            createdById: verifierId, occurredAt: new Date(),
          },
        });
        await tx.cashPocket.update({ where: { id: pocket.id }, data: { balance: balanceAfter } });
        await tx.duesPaymentProof.update({ where: { id: proofId }, data: { mutationId: mutation.id } });
        await tx.duesBill.update({ where: { id: proof.billId }, data: { status: PDues.LUNAS, paidAt: new Date() } });
        return { applied: true, mutation: mapMutation(mutation), billId: proof.billId };
      });
    },

    async rejectProof(proofId, verifierId, reason) {
      return prisma.$transaction(async (tx) => {
        const cas = await tx.duesPaymentProof.updateMany({
          where: { id: proofId, status: PProof.MENUNGGU },
          data: { status: PProof.DITOLAK, verifiedById: verifierId, verifiedAt: new Date(), rejectionReason: reason },
        });
        if (cas.count === 0) return { applied: false };
        const proof = await tx.duesPaymentProof.findUniqueOrThrow({ where: { id: proofId }, include: { bill: true } });
        const back = proof.bill.dueDate.getTime() < Date.now() ? PDues.TERLAMBAT : PDues.BELUM_BAYAR;
        await tx.duesBill.update({ where: { id: proof.billId }, data: { status: back } });
        return { applied: true };
      });
    },

    async listPocketsByRt(rtId): Promise<PocketRecord[]> {
      const rows = await prisma.cashPocket.findMany({ where: { rtId }, orderBy: { type: 'asc' } });
      return rows.map((p) => ({ id: p.id, rtId: p.rtId, type: p.type as PocketType, balance: p.balance }));
    },

    async createExpense(input: CreateExpenseInput): Promise<ExpenseResult> {
      return prisma.$transaction(async (tx) => {
        const pocket = await tx.cashPocket.findUnique({
          where: { rtId_type: { rtId: input.rtId, type: input.pocketType as never } },
        });
        if (!pocket) return { ok: false, reason: 'KANTONG_TIDAK_ADA' };
        if (pocket.balance < input.amount) return { ok: false, reason: 'SALDO_KURANG', balance: pocket.balance };
        const balanceAfter = pocket.balance - input.amount;
        const mutation = await tx.cashMutation.create({
          data: {
            pocketId: pocket.id, direction: PDir.KELUAR, amount: input.amount, balanceAfter,
            description: input.description, category: input.category, createdById: input.createdById,
            occurredAt: input.occurredAt,
          },
        });
        await tx.cashPocket.update({ where: { id: pocket.id }, data: { balance: balanceAfter } });
        return { ok: true, mutation: mapMutation(mutation) };
      });
    },

    async listMutationsByRt(rtId, pocketType, page, pageSize): Promise<Paginated<MutationRecord>> {
      const where: Prisma.CashMutationWhereInput = {
        pocket: { rtId, ...(pocketType ? { type: pocketType as never } : {}) },
      };
      const [items, total] = await Promise.all([
        prisma.cashMutation.findMany({ where, orderBy: { occurredAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
        prisma.cashMutation.count({ where }),
      ]);
      return { items: items.map(mapMutation), total };
    },
  };
}
