import { createHash } from 'node:crypto';
import { AppError } from '../middleware/error.js';
import { computeKpis, buildKpiResult, type KpiResult } from '../config/kpi.js';
import { buildSimplePdf } from '../lib/pdf.js';
import type { DashboardExtraRepo, DashboardRepo, FinanceRepo } from '../repositories/interfaces.js';
import type { AuthUser, PocketType, RtFinanceSummary } from '../types/domain.js';

const n = (v: bigint) => Number(v);
const POCKET_TYPES: PocketType[] = ['OPERASIONAL', 'SOSIAL_KEMATIAN', 'PEMBANGUNAN', 'DARURAT'];

export function currentPeriod(d = new Date()): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export interface ExportFile {
  filename: string;
  mime: string;
  buffer: Buffer;
  checksum: string; // sha256 hex
}

export interface DashboardService {
  overview(u: AuthUser, period: string): Promise<unknown>;
  rtKeuangan(u: AuthUser, rtId: string | undefined, period: string): Promise<unknown>;
  rtTagihan(u: AuthUser, rtId: string | undefined, period: string, block: string | undefined, page: number, size: number): Promise<unknown>;
  rtMutasi(u: AuthUser, rtId: string | undefined, pocket: PocketType | undefined, page: number, size: number): Promise<unknown>;
  proyeksiKas(u: AuthUser, rtId: string | undefined, period: string): Promise<unknown>;
  presensi(u: AuthUser, rtId: string | undefined): Promise<unknown>;
  aduan(u: AuthUser, rtId: string | undefined): Promise<unknown>;
  proyeksiAduan(u: AuthUser, rtId: string | undefined, period: string): Promise<unknown>;
  exportReport(u: AuthUser, period: string, format: 'csv' | 'pdf', rtId?: string): Promise<ExportFile>;
}

function sumSummaries(list: RtFinanceSummary[], period: string): RtFinanceSummary {
  const agg: RtFinanceSummary = {
    rtId: 'ALL', rtNumber: 0, period, kkCount: 0,
    bills: { total: 0, lunas: 0, terlambat: 0, belumBayar: 0, menunggu: 0 },
    pockets: { OPERASIONAL: 0n, SOSIAL_KEMATIAN: 0n, PEMBANGUNAN: 0n, DARURAT: 0n, total: 0n },
    pendingProofCount: 0, month: { inflow: 0n, outflow: 0n, net: 0n }, avgMonthlyOutflow: 0n,
  };
  for (const s of list) {
    agg.kkCount += s.kkCount;
    agg.bills.total += s.bills.total; agg.bills.lunas += s.bills.lunas;
    agg.bills.terlambat += s.bills.terlambat; agg.bills.belumBayar += s.bills.belumBayar;
    agg.bills.menunggu += s.bills.menunggu;
    for (const t of POCKET_TYPES) agg.pockets[t] += s.pockets[t];
    agg.pockets.total += s.pockets.total;
    agg.pendingProofCount += s.pendingProofCount;
    agg.month.inflow += s.month.inflow; agg.month.outflow += s.month.outflow; agg.month.net += s.month.net;
    agg.avgMonthlyOutflow += s.avgMonthlyOutflow;
  }
  return agg;
}

const kpiView = (k: KpiResult) => ({
  key: k.key, title: k.title, value: Number(k.value.toFixed(4)), display: k.display,
  label: k.label, unit: k.unit, formula: k.formula, thresholds: k.thresholds,
  perspective: k.perspective,
});
const pocketsView = (s: RtFinanceSummary) => ({
  OPERASIONAL: n(s.pockets.OPERASIONAL), SOSIAL_KEMATIAN: n(s.pockets.SOSIAL_KEMATIAN),
  PEMBANGUNAN: n(s.pockets.PEMBANGUNAN), DARURAT: n(s.pockets.DARURAT), total: n(s.pockets.total),
});

export function makeDashboardService(repo: DashboardRepo, finance: FinanceRepo, extra: DashboardExtraRepo): DashboardService {
  /** Terapkan aturan akses Bagian 2 & kembalikan rtId efektif (atau null = agregat RW). */
  async function resolveScope(u: AuthUser, rtId: string | undefined, requireRt: boolean): Promise<string | null> {
    if (u.role === 'KETUA_RT') {
      if (!u.rtId) throw new AppError(403, 'AKSES', 'Akun tidak terhubung ke RT.');
      if (rtId && rtId !== u.rtId) throw new AppError(403, 'AKSES', 'Anda hanya dapat melihat data RT Anda.');
      return u.rtId;
    }
    // KETUA_RW
    if (rtId) return rtId;
    if (requireRt) throw new AppError(400, 'RT_WAJIB', 'Pilih RT untuk melihat rincian.');
    return null;
  }

  async function summariesForScope(scopeRt: string | null, period: string): Promise<RtFinanceSummary[]> {
    if (scopeRt) return [await repo.rtFinanceSummary(scopeRt, period)];
    const rts = await repo.listRts();
    return Promise.all(rts.map((rt) => repo.rtFinanceSummary(rt.id, period)));
  }

  return {
    async overview(u, period) {
      const scopeRt = await resolveScope(u, undefined, false);
      const summaries = await summariesForScope(scopeRt, period);
      const aggregate = scopeRt ? summaries[0]! : sumSummaries(summaries, period);
      const kpis = computeKpis(aggregate).map(kpiView);
      const body: Record<string, unknown> = {
        scope: scopeRt ? 'RT' : 'RW',
        rtId: scopeRt,
        readOnly: u.role === 'KETUA_RW',
        period,
        kpis,
        ringkasan: {
          kk: aggregate.kkCount,
          tagihan: aggregate.bills,
          kas: pocketsView(aggregate),
          arusKasBulanIni: { masuk: n(aggregate.month.inflow), keluar: n(aggregate.month.outflow), bersih: n(aggregate.month.net) },
        },
      };
      // Peer benchmarking: rata-rata RW per-KPI (mean lintas RT).
      // Untuk KETUA_RT, muat semua RT hanya untuk menghitung RATA-RATA (tidak membuka data per-RT lain).
      const allForAvg = scopeRt ? await summariesForScope(null, period) : summaries;
      const perRtResults = allForAvg.map((s) => computeKpis(s));
      const nRt = Math.max(perRtResults.length, 1);
      const keys = computeKpis(aggregate).map((k) => k.key);
      const rwAverage = keys.map((key, i) => {
        const mean = perRtResults.reduce((acc, r) => acc + r[i]!.value, 0) / nRt;
        return kpiView(buildKpiResult(key, mean));
      });
      body.rwAverage = rwAverage;

      if (!scopeRt) {
        body.perRt = summaries
          .sort((a, b) => a.rtNumber - b.rtNumber)
          .map((s) => ({
            rtId: s.rtId,
            rtNumber: s.rtNumber,
            kpis: computeKpis(s).map((k) => ({ key: k.key, label: k.label, display: k.display, value: Number(k.value.toFixed(4)) })),
          }));
      }
      return body;
    },

    async rtKeuangan(u, rtId, period) {
      const rt = await resolveScope(u, rtId, true);
      const [summary, blocks] = await Promise.all([repo.rtFinanceSummary(rt!, period), repo.blockBreakdown(rt!, period)]);
      return {
        rtId: rt, period,
        kantong: pocketsView(summary),
        blok: blocks.map((b) => ({ blok: b.block, total: b.total, lunas: b.lunas, tingkat: b.total ? Number((b.lunas / b.total).toFixed(4)) : 0 })),
      };
    },

    async rtTagihan(u, rtId, period, block, page, size) {
      const rt = await resolveScope(u, rtId, true);
      const res = await repo.billsByBlock(rt!, period, block, page, size);
      return {
        total: res.total, page, pageSize: size,
        items: res.items.map((b) => ({ id: b.id, houseCode: b.houseCode, blok: b.block, pos: b.pos, amount: n(b.amount), status: b.status })),
      };
    },

    async rtMutasi(u, rtId, pocket, page, size) {
      const rt = await resolveScope(u, rtId, true);
      const res = await finance.listMutationsByRt(rt!, pocket, page, size);
      return {
        total: res.total, page, pageSize: size,
        items: res.items.map((m) => ({ id: m.id, direction: m.direction, amount: n(m.amount), balanceAfter: n(m.balanceAfter), description: m.description, occurredAt: m.occurredAt.toISOString() })),
      };
    },

    async proyeksiKas(u, rtId, period) {
      const scopeRt = await resolveScope(u, rtId, false);
      // Agregat RW: jumlahkan saldo & rata-rata net seluruh RT.
      const rts = scopeRt ? [scopeRt] : (await repo.listRts()).map((r) => r.id);
      let currentBalance = 0n;
      let avgNet = 0, avgInflow = 0;
      for (const id of rts) {
        const s = await repo.rtFinanceSummary(id, period);
        currentBalance += s.pockets.total;
        const hist = await repo.cashHistory(id, period, 6);
        const net = hist.reduce((a, h) => a + n(h.net), 0) / hist.length;
        const inflow = hist.reduce((a, h) => a + n(h.inflow), 0) / hist.length;
        avgNet += net; avgInflow += inflow;
      }
      const base = currentBalance;
      const scenarios = {
        terbaik: avgNet + 0.15 * Math.abs(avgInflow),
        dasar: avgNet,
        terburuk: avgNet - 0.15 * Math.abs(avgInflow),
      };
      const months = [1, 2, 3, 4, 5, 6];
      const project = (perMonth: number) => months.map((m) => ({ bulanKe: m, saldo: Math.round(n(base) + perMonth * m) }));
      return {
        rtId: scopeRt ?? 'RW', period, saldoAwal: n(base),
        rataRataArusBersih: Math.round(avgNet),
        rataRataPemasukan: Math.round(avgInflow),
        proyeksi: {
          terbaik: project(scenarios.terbaik),
          dasar: project(scenarios.dasar),
          terburuk: project(scenarios.terburuk),
        },
      };
    },

    async presensi(u, rtId) {
      const rt = await resolveScope(u, rtId, true);
      const rows = await extra.presenceByRt(rt!);
      return {
        rtId: rt,
        acara: rows.map((e) => ({ eventId: e.eventId, judul: e.title, mulai: e.startsAt.toISOString(), rsvpHadir: e.rsvp, hadir: e.hadir, tingkatKehadiran: e.rsvp ? Number((e.hadir / e.rsvp).toFixed(4)) : 0 })),
      };
    },

    async aduan(u, rtId) {
      const rt = await resolveScope(u, rtId, true);
      const rows = await extra.complaintsByRt(rt!);
      return {
        rtId: rt,
        kategori: rows.map((c) => ({ kategori: c.category, total: c.total, tepatWaktu: c.onTime, terlambat: c.late, ketepatan: c.total ? Number((c.onTime / c.total).toFixed(4)) : 0 })),
      };
    },

    async proyeksiAduan(u, rtId, period) {
      const rt = await resolveScope(u, rtId, true);
      const hist = await extra.complaintLatenessHistory(rt!, period, 6);
      const totalAll = hist.reduce((a, h) => a + h.total, 0);
      const lateAll = hist.reduce((a, h) => a + h.late, 0);
      const avgPerMonth = totalAll / hist.length;
      const lateRate = totalAll ? lateAll / totalAll : 0;
      const proyeksi = [1, 2, 3].map((m) => {
        const [y, mo] = period.split('-').map(Number);
        const d = new Date(Date.UTC(y!, mo! - 1 + m, 1));
        return {
          period: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`,
          perkiraanAduan: Math.round(avgPerMonth),
          perkiraanTerlambat: Math.round(avgPerMonth * lateRate),
        };
      });
      return { rtId: rt, period, riwayat: hist, tingkatKeterlambatan: Number(lateRate.toFixed(4)), proyeksi };
    },

    async exportReport(u, period, format, rtId) {
      const scopeRt = await resolveScope(u, rtId, false);
      const summaries = await summariesForScope(scopeRt, period);
      const aggregate = scopeRt ? summaries[0]! : sumSummaries(summaries, period);
      const kpis = computeKpis(aggregate);
      const scopeLabel = scopeRt ? `RT ${aggregate.rtNumber}` : 'Rekap RW (5 RT)';

      let buffer: Buffer;
      let mime: string;
      let ext: string;
      if (format === 'csv') {
        const rows: string[] = [`Laporan Keuangan,${scopeLabel},Periode ${period}`, '', 'KPI,Nilai,Status'];
        for (const k of kpis) rows.push(`"${k.title}","${k.display}",${k.label}`);
        rows.push('', 'Kantong,Saldo');
        const pv = pocketsView(aggregate);
        for (const t of POCKET_TYPES) rows.push(`${t},${pv[t]}`);
        rows.push(`TOTAL,${pv.total}`);
        buffer = Buffer.from(rows.join('\r\n'), 'utf8');
        mime = 'text/csv; charset=utf-8'; ext = 'csv';
      } else {
        const lines: string[] = [`Lingkup: ${scopeLabel}`, `Periode: ${period}`, '', 'Indikator Kinerja (KPI):'];
        for (const k of kpis) lines.push(`- ${k.title}: ${k.display} [${k.label}]`);
        lines.push('', 'Saldo Kantong Kas:');
        const pv = pocketsView(aggregate);
        for (const t of POCKET_TYPES) lines.push(`- ${t}: Rp ${pv[t].toLocaleString('id-ID')}`);
        lines.push(`- TOTAL: Rp ${pv.total.toLocaleString('id-ID')}`);
        buffer = buildSimplePdf('Laporan Keuangan RT/RW', lines);
        mime = 'application/pdf'; ext = 'pdf';
      }
      const checksum = createHash('sha256').update(buffer).digest('hex');
      return { filename: `laporan-keuangan-${scopeRt ?? 'rw'}-${period}.${ext}`, mime, buffer, checksum };
    },
  };
}
