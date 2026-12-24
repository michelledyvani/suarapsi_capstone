/**
 * Logika saldo kas - sengaja TIDAK bergantung pada @prisma/client agar
 * dapat diuji unit tanpa `prisma generate`. Nilai `direction` memakai string
 * yang identik dengan enum MutationDirection ('MASUK' | 'KELUAR').
 */
export type MutationDir = 'MASUK' | 'KELUAR';

export interface MutationIntent {
  id: string;
  pocketId: string;
  direction: MutationDir;
  amount: bigint;
  description: string;
  category: string | null;
  relatedProofId: string | null;
  createdById: string;
  occurredAt: Date;
}

export interface BalancedMutation extends MutationIntent {
  balanceAfter: bigint;
}

/**
 * Hitung saldo berjalan untuk satu kantong.
 * - Mutasi diurutkan menurut waktu.
 * - Pengeluaran (KELUAR) di-clamp agar saldo tidak pernah negatif;
 *   pengeluaran saat saldo 0 dilewati.
 * - Invarian: saldo akhir = jumlah bertanda seluruh mutasi yang tersimpan
 *   (MASUK positif, KELUAR negatif).
 */
export function computePocketBalances(list: MutationIntent[]): {
  rows: BalancedMutation[];
  finalBalance: bigint;
} {
  const sorted = [...list].sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime());
  const rows: BalancedMutation[] = [];
  let bal = 0n;
  for (const m of sorted) {
    let amt = m.amount;
    if (m.direction === 'KELUAR') {
      if (amt > bal) amt = bal;
      if (amt <= 0n) continue;
      bal -= amt;
    } else {
      bal += amt;
    }
    rows.push({ ...m, amount: amt, balanceAfter: bal });
  }
  return { rows, finalBalance: bal };
}

/** Jumlah bertanda seluruh mutasi (untuk verifikasi invarian saldo). */
export function signedSum(rows: BalancedMutation[]): bigint {
  return rows.reduce((acc, m) => acc + (m.direction === 'MASUK' ? m.amount : -m.amount), 0n);
}
