import { computeKpis } from '../config/kpi.js';

// Ambil prisma + repo sepenuhnya LAZY (dynamic import) agar sekadar meng-impor
// modul ini TIDAK menarik @prisma/client / menginstansiasi PrismaClient. Penting
// untuk jalur uji & demo in-memory (memServer) yang tak punya client ter-generate.
async function deps() {
  const [{ prisma }, { createDashboardRepo }] = await Promise.all([
    import('../lib/prisma.js'),
    import('../repositories/prisma/dashboardRepo.js'),
  ]);
  return { prisma, repo: createDashboardRepo(prisma) };
}

/**
 * ETL/data-warehouse opsional untuk SIE.
 * Aplikasi utama memakai LIVE QUERY; modul ini menyediakan jalur agregasi
 * terjadwal (snapshot metrik ke FactRtMetric) + rekonsiliasi saldo:
 * membandingkan total saldo tabel operasional (live) vs total agregat SIE
 * (tabel fakta). Berdiri sendiri (pakai prisma langsung) agar tidak menyentuh
 * container services / jalur uji.
 */

export interface ReconResult {
  period: string;
  checkedRt: number;
  operationalTotal: number; // total saldo dari tabel operasional (live)
  aggregateTotal: number; // total saldo dari tabel fakta SIE (FactRtMetric)
  diff: number;
  ok: boolean;
  status: 'VALID' | 'MISMATCH';
}

/** Snapshot metrik per RT (periode) ke FactRtMetric sebagai data RIIL (isSimulated=false). */
export async function runEtl(period: string): Promise<{ rows: number; rtCount: number }> {
  const { prisma, repo } = await deps();
  const rts = await repo.listRts();
  let rows = 0;
  for (const rt of rts) {
    const s = await repo.rtFinanceSummary(rt.id, period);
    const metrics: Record<string, number> = { cash_balance: Number(s.pockets.total) };
    for (const k of computeKpis(s)) metrics[k.key] = Number(k.value.toFixed(4));
    for (const [metricKey, metricValue] of Object.entries(metrics)) {
      await prisma.factRtMetric.upsert({
        where: { rtId_period_metricKey: { rtId: rt.id, period, metricKey } },
        create: { rtId: rt.id, period, metricKey, metricValue, isSimulated: false },
        update: { metricValue, isSimulated: false, computedAt: new Date() },
      });
      rows++;
    }
  }
  return { rows, rtCount: rts.length };
}

/** Rekonsiliasi: total saldo operasional (live) vs total agregat SIE (FactRtMetric). */
export async function reconcile(period: string): Promise<ReconResult> {
  const { prisma, repo } = await deps();
  const rts = await repo.listRts();
  let operationalTotal = 0;
  for (const rt of rts) {
    const s = await repo.rtFinanceSummary(rt.id, period);
    operationalTotal += Number(s.pockets.total);
  }
  const agg = await prisma.factRtMetric.aggregate({
    where: { period, metricKey: 'cash_balance', isSimulated: false },
    _sum: { metricValue: true },
  });
  const aggregateTotal = Number(agg._sum.metricValue ?? 0);
  const diff = operationalTotal - aggregateTotal;
  const ok = Math.abs(diff) < 1; // toleransi < Rp1 (pembulatan Decimal)
  const result: ReconResult = {
    period, checkedRt: rts.length, operationalTotal, aggregateTotal, diff, ok,
    status: ok ? 'VALID' : 'MISMATCH',
  };
  // Log rekonsiliasi ke server log.
  // eslint-disable-next-line no-console
  console.log(`[ETL-REKON ${period}] operasional=${operationalTotal} agregatSIE=${aggregateTotal} diff=${diff} -> ${result.status}`);
  return result;
}

/** Jalankan ETL lalu rekonsiliasi (dipakai endpoint & skrip terjadwal). */
export async function runEtlAndReconcile(period: string): Promise<{ etl: { rows: number; rtCount: number }; recon: ReconResult }> {
  const etl = await runEtl(period);
  const recon = await reconcile(period);
  return { etl, recon };
}
