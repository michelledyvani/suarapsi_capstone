import type { RtFinanceSummary } from '../types/domain.js';

export type KpiLabel = 'AMAN' | 'WASPADA' | 'BAHAYA';
export type KpiUnit = 'persen' | 'rasio' | 'bulan' | 'jumlah' | 'rupiah';
/** Perspektif Balanced Scorecard (BSC). */
export type KpiPerspective = 'Keuangan' | 'Layanan Warga' | 'Proses Internal' | 'Partisipasi & Transparansi';

export interface KpiDefinition {
  key: string;
  title: string;
  unit: KpiUnit;
  /** true: makin besar makin baik; false: makin kecil makin baik. */
  higherBetter: boolean;
  /** Ambang: nilai >= aman -> AMAN; >= waspada -> WASPADA (bila higherBetter). */
  aman: number;
  waspada: number;
  formula: string;
  /** Perspektif BSC untuk pengelompokan di dashboard. */
  perspective: KpiPerspective;
}

export interface KpiResult extends KpiDefinition {
  value: number;
  display: string;
  label: KpiLabel;
  thresholds: { aman: number; waspada: number };
}

export const KPI_DEFINITIONS: Record<string, KpiDefinition> = {
  tingkat_penagihan: {
    key: 'tingkat_penagihan', title: 'Tingkat Penagihan', unit: 'persen', higherBetter: true,
    aman: 0.85, waspada: 0.6,
    formula: 'tagihan lunas ÷ total tagihan (periode berjalan). AMAN ≥ 85%, WASPADA 60–85%, BAHAYA < 60%.',
    perspective: 'Partisipasi & Transparansi',
  },
  rasio_tunggakan: {
    key: 'rasio_tunggakan', title: 'Rasio Tunggakan', unit: 'persen', higherBetter: false,
    aman: 0.15, waspada: 0.4,
    formula: '(terlambat + belum bayar) ÷ total tagihan. AMAN ≤ 15%, WASPADA 15–40%, BAHAYA > 40%.',
    perspective: 'Partisipasi & Transparansi',
  },
  likuiditas_kas: {
    key: 'likuiditas_kas', title: 'Likuiditas Kas', unit: 'bulan', higherBetter: true,
    aman: 3, waspada: 1,
    formula: 'saldo total ÷ rata-rata pengeluaran bulanan (6 bln). AMAN ≥ 3 bln, WASPADA 1–3 bln, BAHAYA < 1 bln.',
    perspective: 'Keuangan',
  },
  dana_darurat: {
    key: 'dana_darurat', title: 'Kecukupan Dana Darurat', unit: 'rasio', higherBetter: true,
    aman: 1, waspada: 0.5,
    formula: 'saldo kantong Darurat ÷ (jumlah KK × Rp100.000). AMAN ≥ 1, WASPADA 0,5–1, BAHAYA < 0,5.',
    perspective: 'Keuangan',
  },
  antrean_verifikasi: {
    key: 'antrean_verifikasi', title: 'Antrean Verifikasi Bukti', unit: 'jumlah', higherBetter: false,
    aman: 5, waspada: 20,
    formula: 'jumlah bukti bayar berstatus menunggu. AMAN ≤ 5, WASPADA 6–20, BAHAYA > 20.',
    perspective: 'Layanan Warga',
  },
  arus_kas_bersih: {
    key: 'arus_kas_bersih', title: 'Arus Kas Bersih', unit: 'persen', higherBetter: true,
    aman: 0, waspada: -0.25,
    formula: '(pemasukan − pengeluaran) ÷ pemasukan (bulan berjalan). AMAN ≥ 0%, WASPADA −25–0%, BAHAYA < −25%.',
    perspective: 'Keuangan',
  },
  ketepatan_bayar: {
    key: 'ketepatan_bayar', title: 'Ketepatan Waktu Bayar', unit: 'persen', higherBetter: true,
    aman: 0.9, waspada: 0.7,
    formula: 'tagihan lunas tepat waktu ÷ (lunas + terlambat). AMAN ≥ 90%, WASPADA 70–90%, BAHAYA < 70%.',
    perspective: 'Proses Internal',
  },
  beban_per_kk: {
    key: 'beban_per_kk', title: 'Beban Operasional per KK', unit: 'rupiah', higherBetter: false,
    aman: 50_000, waspada: 100_000,
    formula: 'rata-rata pengeluaran bulanan ÷ jumlah KK. AMAN ≤ Rp50.000, WASPADA Rp50–100 rb, BAHAYA > Rp100.000.',
    perspective: 'Proses Internal',
  },
  saldo_per_kk: {
    key: 'saldo_per_kk', title: 'Cakupan Saldo per KK', unit: 'rupiah', higherBetter: true,
    aman: 300_000, waspada: 100_000,
    formula: 'saldo kas total ÷ jumlah KK. AMAN ≥ Rp300.000, WASPADA Rp100–300 rb, BAHAYA < Rp100.000.',
    perspective: 'Keuangan',
  },
};

function label(def: KpiDefinition, value: number): KpiLabel {
  if (def.higherBetter) {
    if (value >= def.aman) return 'AMAN';
    if (value >= def.waspada) return 'WASPADA';
    return 'BAHAYA';
  }
  if (value <= def.aman) return 'AMAN';
  if (value <= def.waspada) return 'WASPADA';
  return 'BAHAYA';
}

function display(def: KpiDefinition, value: number): string {
  switch (def.unit) {
    case 'persen': return `${(value * 100).toFixed(1)}%`;
    case 'bulan': return `${value.toFixed(1)} bln`;
    case 'rasio': return value.toFixed(2);
    case 'jumlah': return String(Math.round(value));
    case 'rupiah': return 'Rp' + Math.round(value).toLocaleString('id-ID');
  }
}

function result(key: string, value: number): KpiResult {
  const def = KPI_DEFINITIONS[key]!;
  return { ...def, value, display: display(def, value), label: label(def, value), thresholds: { aman: def.aman, waspada: def.waspada } };
}

/** Bangun satu KpiResult dari key + nilai (dipakai mis. untuk rata-rata RW). */
export function buildKpiResult(key: string, value: number): KpiResult {
  return result(key, value);
}

const n = (v: bigint) => Number(v);
const safeDiv = (a: number, b: number) => (b === 0 ? 0 : a / b);

/** Hitung 6 KPI dari ringkasan keuangan satu RT (atau agregat). */
export function computeKpis(s: RtFinanceSummary): KpiResult[] {
  const totalBills = s.bills.total || 0;
  const collection = safeDiv(s.bills.lunas, totalBills);
  const arrears = safeDiv(s.bills.terlambat + s.bills.belumBayar, totalBills);
  const liquidity = safeDiv(n(s.pockets.total), Math.max(n(s.avgMonthlyOutflow), 1));
  const emergency = safeDiv(n(s.pockets.DARURAT), Math.max(s.kkCount * 100_000, 1));
  const backlog = s.pendingProofCount;
  const netRate = s.month.inflow > 0n ? safeDiv(n(s.month.net), n(s.month.inflow)) : 0;
  const punctuality = safeDiv(s.bills.lunas, s.bills.lunas + s.bills.terlambat);
  const kk = Math.max(s.kkCount, 1);
  const bebanPerKk = safeDiv(n(s.avgMonthlyOutflow), kk);
  const saldoPerKk = safeDiv(n(s.pockets.total), kk);
  return [
    result('tingkat_penagihan', collection),
    result('rasio_tunggakan', arrears),
    result('likuiditas_kas', liquidity),
    result('dana_darurat', emergency),
    result('antrean_verifikasi', backlog),
    result('arus_kas_bersih', netRate),
    result('ketepatan_bayar', punctuality),
    result('beban_per_kk', bebanPerKk),
    result('saldo_per_kk', saldoPerKk),
  ];
}
