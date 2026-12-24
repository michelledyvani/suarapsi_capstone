export type DuesStatus = 'BELUM_BAYAR' | 'TERLAMBAT' | 'MENUNGGU_VERIFIKASI' | 'LUNAS';

/** Nominal rupiah integer -> "Rp1.234.567" (bahasa sehari-hari, tanpa desimal). */
export function formatRupiah(amount: number): string {
  return `Rp${Math.round(amount).toLocaleString('id-ID')}`;
}

/** Label status iuran ramah warga (tanpa istilah teknis). */
export const DUES_STATUS_LABEL: Record<DuesStatus, string> = {
  BELUM_BAYAR: 'Belum Dibayar',
  TERLAMBAT: 'Terlambat',
  MENUNGGU_VERIFIKASI: 'Sedang Dicek Pengurus',
  LUNAS: 'Sudah Lunas',
};

export function duesStatusLabel(status: DuesStatus): string {
  return DUES_STATUS_LABEL[status] ?? status;
}

export const POS_LABEL: Record<string, string> = {
  KAS_RT: 'Kas RT',
  KEBERSIHAN: 'Kebersihan',
  KEAMANAN: 'Keamanan',
  SOSIAL: 'Sosial',
};

/** "2026-12" -> "Desember 2026" */
export function periodLabel(period: string): string {
  const [y, m] = period.split('-').map(Number);
  const bulan = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  return `${bulan[(m ?? 1) - 1] ?? ''} ${y ?? ''}`.trim();
}
