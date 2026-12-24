import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiGet } from '../lib/api';
import { formatRupiah } from '../lib/format';

interface Transparansi {
  totalSaldoRW: number;
  perRt: { rt: number; kas: Record<string, number> }[];
}
const POCKET_LABEL: Record<string, string> = { OPERASIONAL: 'Operasional', SOSIAL_KEMATIAN: 'Sosial/Kematian', PEMBANGUNAN: 'Pembangunan', DARURAT: 'Darurat', total: 'Total' };

export function TransparansiPage() {
  const { data, isLoading } = useQuery({ queryKey: ['transparansi'], queryFn: () => apiGet<Transparansi>('/api/transparansi') });

  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <header className="mb-6">
        <h1 className="text-3xl font-bold">Transparansi Keuangan RW</h1>
        <p className="mt-1 text-slate-600 dark:text-slate-400">Saldo kas publik tanpa data pribadi warga. Terbuka untuk umum.</p>
      </header>

      {isLoading && <p className="text-slate-600 dark:text-slate-400">Memuat…</p>}
      {data && (
        <div className="space-y-5">
          <div className="card">
            <div className="text-slate-600 dark:text-slate-400">Total saldo seluruh RW</div>
            <div className="text-3xl font-bold">{formatRupiah(data.totalSaldoRW)}</div>
          </div>
          {data.perRt.map((rt) => (
            <div key={rt.rt} className="card">
              <h2 className="mb-2 font-bold">RT {String(rt.rt).padStart(2, '0')}</h2>
              <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
                {Object.entries(rt.kas).filter(([k]) => k !== 'total').map(([k, v]) => (
                  <div key={k} className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
                    <div className="text-slate-600 dark:text-slate-400">{POCKET_LABEL[k] ?? k}</div>
                    <div className="font-semibold">{formatRupiah(v)}</div>
                  </div>
                ))}
                <div className="rounded-xl bg-brand-50 p-3 dark:bg-brand-900/40">
                  <div className="text-slate-600 dark:text-slate-400">Total RT</div>
                  <div className="font-bold">{formatRupiah(rt.kas.total ?? 0)}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <p className="mt-8 text-center">
        <Link to="/login" className="font-semibold text-brand-700">← Masuk ke aplikasi</Link>
      </p>
    </main>
  );
}
