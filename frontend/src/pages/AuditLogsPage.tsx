import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ShieldCheck, ShieldAlert, RefreshCw } from 'lucide-react';
import { apiGet } from '../lib/api';
import { useAuth } from '../store/auth';

interface VerifyResult { valid: boolean; checked: number; brokenSeq: string | null; message: string }
interface LogRow { seq: string; action: string; entity: string; entityId: string | null; actorId: string | null; rtId: string | null; createdAt: string; hash: string }
interface LogPage { items: LogRow[]; total: number; page: number; pageSize: number }

export function AuditLogsPage() {
  const user = useAuth((s) => s.user)!;
  const allowed = user.role === 'KETUA_RT' || user.role === 'KETUA_RW';
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const verify = useQuery({
    queryKey: ['audit', 'verify'],
    queryFn: () => apiGet<VerifyResult>('/api/audit/verify'),
    enabled: allowed,
  });
  const logs = useQuery({
    queryKey: ['audit', 'logs', page],
    queryFn: () => apiGet<LogPage>(`/api/audit/logs?page=${page}&pageSize=${pageSize}`),
    enabled: allowed,
  });

  if (!allowed) {
    return <p className="text-slate-600 dark:text-slate-400">Halaman ini khusus Ketua RT/RW.</p>;
  }

  const totalPages = logs.data ? Math.max(1, Math.ceil(logs.data.total / pageSize)) : 1;
  const v = verify.data;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Log Audit</h1>
        <button className="btn btn-ghost px-3" onClick={() => verify.refetch()} disabled={verify.isFetching}>
          <RefreshCw className={`h-4 w-4 ${verify.isFetching ? 'animate-spin' : ''}`} aria-hidden /> Verifikasi ulang
        </button>
      </div>

      {/* Banner status rantai */}
      {verify.isLoading && <p className="text-slate-600 dark:text-slate-400">Memeriksa rantai…</p>}
      {v && (
        <div
          className={`card flex items-start gap-3 ${v.valid ? 'border-l-4 border-l-emerald-500' : 'border-l-4 border-l-red-500'}`}
          role="status"
          aria-live="polite"
        >
          {v.valid
            ? <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" aria-hidden />
            : <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-red-600" aria-hidden />}
          <div>
            <p className="font-bold">
              <span className={`rounded-full px-3 py-1 text-xs font-semibold ${v.valid ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>
                {v.valid ? 'VALID' : 'TAMPERED'}
              </span>
            </p>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{v.message}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {v.checked.toLocaleString('id-ID')} entri diperiksa (SHA-256 hash-chain)
              {v.brokenSeq ? ` · putus di seq #${v.brokenSeq}` : ''}
            </p>
          </div>
        </div>
      )}

      {/* Tabel log */}
      <div className="card overflow-x-auto p-0">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left dark:border-slate-700">
              <th className="p-3">#</th>
              <th className="p-3">Waktu</th>
              <th className="p-3">Aksi</th>
              <th className="p-3">Entitas</th>
              <th className="p-3">Pelaku</th>
              <th className="p-3">Hash</th>
            </tr>
          </thead>
          <tbody>
            {logs.isLoading && (
              <tr><td className="p-3 text-slate-500 dark:text-slate-400" colSpan={6}>Memuat…</td></tr>
            )}
            {logs.data?.items.length === 0 && (
              <tr><td className="p-3 text-slate-500 dark:text-slate-400" colSpan={6}>Belum ada entri audit.</td></tr>
            )}
            {logs.data?.items.map((r) => (
              <tr key={r.seq} className="border-b border-slate-100 dark:border-slate-800">
                <td className="p-3 font-mono text-xs">{r.seq}</td>
                <td className="p-3 whitespace-nowrap">{new Date(r.createdAt).toLocaleString('id-ID')}</td>
                <td className="p-3 font-medium">{r.action}</td>
                <td className="p-3">{r.entity}{r.entityId ? <span className="text-slate-400"> ·{r.entityId.slice(0, 6)}</span> : null}</td>
                <td className="p-3 text-xs">{r.actorId ? r.actorId.slice(0, 8) : '—'}</td>
                <td className="p-3 font-mono text-xs text-slate-500 dark:text-slate-400">{r.hash.slice(0, 12)}…</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Paginasi */}
      <div className="flex items-center justify-between">
        <span className="text-sm text-slate-600 dark:text-slate-400">
          Halaman {page} / {totalPages} · {logs.data?.total.toLocaleString('id-ID') ?? 0} entri
        </span>
        <div className="flex gap-2">
          <button className="btn btn-ghost px-3" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Sebelumnya</button>
          <button className="btn btn-ghost px-3" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Berikutnya</button>
        </div>
      </div>
    </div>
  );
}
