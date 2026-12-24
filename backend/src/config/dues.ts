import type { DuesPos, PocketType } from '../types/domain.js';

/** Definisi 4 pos iuran: nominal bulanan (rupiah) & kantong tujuan. */
export const DUES_DEFINITIONS: ReadonlyArray<{
  pos: DuesPos;
  amount: number;
  pocket: PocketType;
  label: string;
}> = [
  { pos: 'KAS_RT', amount: 15_000, pocket: 'OPERASIONAL', label: 'Kas RT' },
  { pos: 'KEBERSIHAN', amount: 20_000, pocket: 'OPERASIONAL', label: 'Kebersihan' },
  { pos: 'KEAMANAN', amount: 25_000, pocket: 'OPERASIONAL', label: 'Keamanan' },
  { pos: 'SOSIAL', amount: 10_000, pocket: 'SOSIAL_KEMATIAN', label: 'Sosial' },
];

export const POS_TO_POCKET: Record<DuesPos, PocketType> = Object.fromEntries(
  DUES_DEFINITIONS.map((d) => [d.pos, d.pocket]),
) as Record<DuesPos, PocketType>;

/** Label status untuk warga (tanpa istilah teknis). */
export const DUES_STATUS_LABEL: Record<string, string> = {
  BELUM_BAYAR: 'Belum Dibayar',
  TERLAMBAT: 'Terlambat',
  MENUNGGU_VERIFIKASI: 'Sedang Dicek Pengurus',
  LUNAS: 'Sudah Lunas',
};
