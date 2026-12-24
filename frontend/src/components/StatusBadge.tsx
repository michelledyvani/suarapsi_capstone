import { duesStatusLabel, type DuesStatus } from '../lib/format';

const STYLES: Record<DuesStatus, string> = {
  LUNAS: 'bg-green-100 text-green-800',
  BELUM_BAYAR: 'bg-slate-100 text-slate-700',
  TERLAMBAT: 'bg-red-100 text-red-800',
  MENUNGGU_VERIFIKASI: 'bg-amber-100 text-amber-800',
};

/** Lencana status iuran dengan label ramah + warna kontras (WCAG). */
export function StatusBadge({ status }: { status: DuesStatus }) {
  const label = duesStatusLabel(status);
  return (
    <span
      role="status"
      aria-label={`Status: ${label}`}
      className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-semibold ${STYLES[status]}`}
    >
      {label}
    </span>
  );
}
