import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Wallet, Megaphone, FileCheck2, UserCheck, type LucideIcon } from 'lucide-react';
import { apiGet } from '../lib/api';
import { useAuth } from '../store/auth';
import { ROLE_LABEL } from '../lib/types';
import { navFor } from '../app/nav';

interface Total { total: number }
interface Unread { unread: number }
interface Kpi { key: string; title: string; display: string; label: 'AMAN' | 'WASPADA' | 'BAHAYA' }

const KPI_TONE: Record<string, string> = {
  AMAN: 'bg-green-100 text-green-800',
  WASPADA: 'bg-amber-100 text-amber-800',
  BAHAYA: 'bg-red-100 text-red-800',
};

function TaskCard({ icon: Icon, label, value, hint }: { icon: LucideIcon; label: string; value: number; hint?: string }) {
  const urgent = value > 0;
  return (
    <div className="card flex items-center gap-4">
      <div className={`rounded-xl p-3 ${urgent ? 'bg-brand-100 text-brand-700' : 'bg-slate-100 text-slate-600 dark:text-slate-400'}`}>
        <Icon className="h-6 w-6" aria-hidden />
      </div>
      <div>
        <div className="text-3xl font-bold tabular-nums">{value}</div>
        <div className="text-slate-600 dark:text-slate-300">{label}</div>
        {hint && <div className="text-sm text-slate-600 dark:text-slate-400">{hint}</div>}
      </div>
    </div>
  );
}

export function BerandaPage() {
  const user = useAuth((s) => s.user)!;
  const isWarga = user.role === 'WARGA';
  const isAdmin = user.role === 'PENGURUS' || user.role === 'KETUA_RT';
  const isKetua = user.role === 'KETUA_RT';
  const isExec = user.role === 'KETUA_RT' || user.role === 'KETUA_RW';

  const belum = useQuery({ queryKey: ['tagihan', 'BELUM_BAYAR'], queryFn: () => apiGet<Total>('/api/keuangan/tagihan?status=BELUM_BAYAR&pageSize=1'), enabled: isWarga });
  const telat = useQuery({ queryKey: ['tagihan', 'TERLAMBAT'], queryFn: () => apiGet<Total>('/api/keuangan/tagihan?status=TERLAMBAT&pageSize=1'), enabled: isWarga });
  const unread = useQuery({ queryKey: ['pengumuman', 'unread'], queryFn: () => apiGet<Unread>('/api/pengumuman/unread'), enabled: !!user.rtId });
  const bukti = useQuery({ queryKey: ['admin', 'bukti'], queryFn: () => apiGet<Total>('/api/admin/keuangan/bukti?pageSize=1'), enabled: isAdmin });
  const wargaPending = useQuery({ queryKey: ['admin', 'warga'], queryFn: () => apiGet<Total>('/api/admin/warga?pageSize=1'), enabled: isKetua });
  const sie = useQuery({ queryKey: ['sie'], queryFn: () => apiGet<{ kpis: Kpi[] }>('/api/executive/sie'), enabled: isExec });

  const n = (q: { data?: Total }) => q.data?.total ?? 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Halo, {user.fullName.split(' ')[0]}</h1>
        <p className="text-slate-600 dark:text-slate-400">{ROLE_LABEL[user.role]}{user.houseCode ? ` · ${user.houseCode}` : ''}</p>
      </div>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Yang perlu dikerjakan</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {isWarga && (
            <>
              <TaskCard icon={Wallet} label="Tagihan belum dibayar" value={n(belum) + n(telat)} hint="Buka menu Iuran untuk membayar" />
              <TaskCard icon={Megaphone} label="Pengumuman belum dibaca" value={unread.data?.unread ?? 0} />
            </>
          )}
          {isAdmin && <TaskCard icon={FileCheck2} label="Bukti bayar menunggu verifikasi" value={n(bukti)} />}
          {isKetua && <TaskCard icon={UserCheck} label="Warga menunggu persetujuan" value={n(wargaPending)} />}
        </div>
      </section>

      {isExec && (
        <section>
          <h2 className="mb-3 text-lg font-semibold">Ringkasan keuangan (KPI)</h2>
          {sie.isLoading && <p className="text-slate-600 dark:text-slate-400">Memuat…</p>}
          {sie.data && (
            <div className="grid gap-3 sm:grid-cols-2">
              {sie.data.kpis.map((k) => (
                <div key={k.key} className="card flex items-center justify-between">
                  <div>
                    <div className="font-semibold">{k.title}</div>
                    <div className="text-slate-600 dark:text-slate-400">{k.display}</div>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-sm font-semibold ${KPI_TONE[k.label]}`}>{k.label}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <section>
        <h2 className="mb-3 text-lg font-semibold">Menu</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {navFor(user.role).filter((i) => i.to !== '/').map((it) => (
            <Link key={it.to} to={it.to} className="card flex flex-col items-center gap-2 py-5 text-center hover:bg-slate-50 dark:hover:bg-slate-800">
              <it.icon className="h-6 w-6 text-brand-700" aria-hidden />
              <span className="font-semibold">{it.label}</span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
