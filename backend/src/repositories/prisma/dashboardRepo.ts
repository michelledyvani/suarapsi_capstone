import {
  PrismaClient,
  UserStatus as PUser,
  ProofStatus as PProof,
  MutationDirection as PDir,
} from '@prisma/client';
import type { BlockBillView, DashboardRepo, Paginated } from '../interfaces.js';
import type {
  BlockBreakdownPoint,
  CashHistoryPoint,
  DuesStatus,
  PocketType,
  RtFinanceSummary,
} from '../../types/domain.js';

function periodRange(period: string): { start: Date; end: Date } {
  const [y, m] = period.split('-').map(Number);
  return { start: new Date(Date.UTC(y!, m! - 1, 1)), end: new Date(Date.UTC(y!, m!, 1)) };
}
function shiftPeriod(period: string, deltaMonths: number): string {
  const [y, m] = period.split('-').map(Number);
  const d = new Date(Date.UTC(y!, m! - 1 + deltaMonths, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

const ZERO_POCKETS = (): Record<PocketType, bigint> & { total: bigint } => ({
  OPERASIONAL: 0n, SOSIAL_KEMATIAN: 0n, PEMBANGUNAN: 0n, DARURAT: 0n, total: 0n,
});

export function createDashboardRepo(prisma: PrismaClient): DashboardRepo {
  async function monthFlow(rtId: string, period: string): Promise<{ inflow: bigint; outflow: bigint }> {
    const { start, end } = periodRange(period);
    const grouped = await prisma.cashMutation.groupBy({
      by: ['direction'],
      where: { pocket: { rtId }, occurredAt: { gte: start, lt: end } },
      _sum: { amount: true },
    });
    let inflow = 0n, outflow = 0n;
    for (const g of grouped) {
      const v = g._sum.amount ?? 0n;
      if (g.direction === PDir.MASUK) inflow = v; else outflow = v;
    }
    return { inflow, outflow };
  }

  return {
    async listRts() {
      return prisma.rT.findMany({ select: { id: true, number: true }, orderBy: { number: 'asc' } });
    },

    async rtFinanceSummary(rtId, period): Promise<RtFinanceSummary> {
      const rt = await prisma.rT.findUniqueOrThrow({ where: { id: rtId }, select: { number: true } });

      const [kkCount, billGroups, pocketRows, pendingProofCount, month] = await Promise.all([
        prisma.user.count({ where: { rtId, status: PUser.ACTIVE, houseCode: { not: null } } }),
        prisma.duesBill.groupBy({ by: ['status'], where: { period, user: { rtId } }, _count: { _all: true } }),
        prisma.cashPocket.findMany({ where: { rtId }, select: { type: true, balance: true } }),
        prisma.duesPaymentProof.count({ where: { status: PProof.MENUNGGU, bill: { user: { rtId } } } }),
        monthFlow(rtId, period),
      ]);

      const bills = { total: 0, lunas: 0, terlambat: 0, belumBayar: 0, menunggu: 0 };
      for (const g of billGroups) {
        const c = g._count._all;
        bills.total += c;
        if (g.status === 'LUNAS') bills.lunas = c;
        else if (g.status === 'TERLAMBAT') bills.terlambat = c;
        else if (g.status === 'BELUM_BAYAR') bills.belumBayar = c;
        else if (g.status === 'MENUNGGU_VERIFIKASI') bills.menunggu = c;
      }

      const pockets = ZERO_POCKETS();
      for (const p of pocketRows) {
        pockets[p.type as PocketType] = p.balance;
        pockets.total += p.balance;
      }

      // rata-rata pengeluaran 6 bulan
      const startWindow = periodRange(shiftPeriod(period, -5)).start;
      const endWindow = periodRange(period).end;
      const out6 = await prisma.cashMutation.aggregate({
        _sum: { amount: true },
        where: { pocket: { rtId }, direction: PDir.KELUAR, occurredAt: { gte: startWindow, lt: endWindow } },
      });
      const avgMonthlyOutflow = (out6._sum.amount ?? 0n) / 6n;

      return {
        rtId, rtNumber: rt.number, period, kkCount, bills, pockets, pendingProofCount,
        month: { inflow: month.inflow, outflow: month.outflow, net: month.inflow - month.outflow },
        avgMonthlyOutflow,
      };
    },

    async blockBreakdown(rtId, period): Promise<BlockBreakdownPoint[]> {
      const rows = await prisma.duesBill.findMany({
        where: { period, user: { rtId } },
        select: { status: true, user: { select: { block: true } } },
      });
      const map = new Map<string, { total: number; lunas: number }>();
      for (const r of rows) {
        const b = r.user.block ?? '-';
        const cur = map.get(b) ?? { total: 0, lunas: 0 };
        cur.total += 1;
        if (r.status === 'LUNAS') cur.lunas += 1;
        map.set(b, cur);
      }
      return [...map.entries()].map(([block, v]) => ({ block, ...v })).sort((a, b) => a.block.localeCompare(b.block));
    },

    async cashHistory(rtId, endPeriod, months): Promise<CashHistoryPoint[]> {
      const out: CashHistoryPoint[] = [];
      for (let i = months - 1; i >= 0; i--) {
        const period = shiftPeriod(endPeriod, -i);
        const { inflow, outflow } = await monthFlow(rtId, period);
        out.push({ period, inflow, outflow, net: inflow - outflow });
      }
      return out;
    },

    async billsByBlock(rtId, period, block, page, pageSize): Promise<Paginated<BlockBillView>> {
      const where = { period, user: { rtId, ...(block ? { block } : {}) } };
      const [items, total] = await Promise.all([
        prisma.duesBill.findMany({
          where, select: { id: true, pos: true, amount: true, status: true, user: { select: { houseCode: true, block: true } } },
          orderBy: [{ user: { houseCode: 'asc' } }], skip: (page - 1) * pageSize, take: pageSize,
        }),
        prisma.duesBill.count({ where }),
      ]);
      return {
        items: items.map((b) => ({
          id: b.id, houseCode: b.user.houseCode, block: b.user.block,
          pos: b.pos, amount: b.amount, status: b.status as DuesStatus,
        })),
        total,
      };
    },
  };
}
