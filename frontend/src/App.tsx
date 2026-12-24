import { useQuery } from '@tanstack/react-query';
import { HeartPulse, ShieldCheck, Database } from 'lucide-react';

interface Health {
  status: string;
  db: string;
  latencyMs: number;
  time: string;
}

async function fetchHealth(): Promise<Health> {
  const res = await fetch('/api/health');
  if (!res.ok) throw new Error('Layanan belum siap');
  return res.json();
}

export function App() {
  const { data, isLoading, isError } = useQuery({ queryKey: ['health'], queryFn: fetchHealth });

  return (
    <main className="mx-auto max-w-2xl px-5 py-12">
      <header className="mb-8">
        <h1 className="text-3xl font-bold">Sistem Manajemen RT Digital</h1>
        <p className="mt-2 text-slate-600">
          1 RW &middot; 5 RT &middot; 300 KK. Tahap 1 (setup, schema, seed) siap.
        </p>
      </header>

      <section className="rounded-2xl border border-slate-200 p-6 shadow-sm">
        <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold">
          <HeartPulse className="h-5 w-5 text-blue-700" aria-hidden /> Status Layanan
        </h2>

        {isLoading && <p className="text-slate-500">Memeriksa koneksi…</p>}
        {isError && (
          <p className="text-amber-700">
            Backend belum berjalan. Jalankan <code>npm run dev:backend</code> terlebih dahulu.
          </p>
        )}
        {data && (
          <ul className="space-y-2">
            <li className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-green-600" aria-hidden />
              API: <strong>{data.status}</strong>
            </li>
            <li className="flex items-center gap-2">
              <Database className="h-5 w-5 text-green-600" aria-hidden />
              Database: <strong>{data.db}</strong> ({data.latencyMs} ms)
            </li>
          </ul>
        )}
      </section>

      <p className="mt-8 text-sm text-slate-500">
        Halaman & fitur lengkap (login, iuran, dashboard, dsb.) dibangun pada tahap berikutnya.
      </p>
    </main>
  );
}
