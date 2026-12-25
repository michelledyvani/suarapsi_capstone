import { useState, type FormEvent } from 'react';
import { Toast } from '../components/Toast';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ThumbsUp, ShieldAlert, Trash2, Wrench, HeartHandshake, HelpCircle, Clock, type LucideIcon } from 'lucide-react';
import { apiGet, apiPost, ApiError } from '../lib/api';
import { useAuth } from '../store/auth';

interface Complaint {
  id: string; category: string; title: string; description: string; anonim: boolean;
  pelapor: string | null; status: string; targetHours: number; targetDueAt: string;
  tepatWaktu: boolean | null; terlambat: boolean; upvotes: number;
}

// Label huruf biasa + ikon + target penyelesaian otomatis per kategori.
interface CatMeta { label: string; icon: LucideIcon; hours: number }
const CAT_META: Record<string, CatMeta> = {
  KEAMANAN: { label: 'Keamanan', icon: ShieldAlert, hours: 24 },
  KEBERSIHAN: { label: 'Kebersihan', icon: Trash2, hours: 48 },
  FASILITAS_UMUM: { label: 'Fasilitas Umum', icon: Wrench, hours: 72 },
  SOSIAL: { label: 'Sosial', icon: HeartHandshake, hours: 72 },
  LAINNYA: { label: 'Lainnya', icon: HelpCircle, hours: 72 },
};
const CATS = Object.keys(CAT_META);
const catLabel = (c: string) => CAT_META[c]?.label ?? c;
const STATUS_TONE: Record<string, string> = {
  BARU: 'bg-slate-100 text-slate-700', DIPROSES: 'bg-amber-100 text-amber-800',
  SELESAI: 'bg-green-100 text-green-800', DITOLAK: 'bg-red-100 text-red-800',
};

export function LaporPage() {
  const qc = useQueryClient();
  const user = useAuth((s) => s.user)!;
  const isAdmin = user.role === 'PENGURUS' || user.role === 'KETUA_RT';
  const [toast, setToast] = useState<string | null>(null);
  const flash = (m: string) => setToast(m);
  const list = useQuery({ queryKey: ['lapor', 'list'], queryFn: () => apiGet<{ items: Complaint[] }>('/api/laporan?pageSize=50') });

  async function upvote(id: string) {
    try { await apiPost(`/api/laporan/${id}/upvote`); qc.invalidateQueries({ queryKey: ['lapor'] }); }
    catch (e) { flash(e instanceof ApiError ? e.message : 'Gagal.'); }
  }
  async function setStatus(id: string, status: string) {
    try { await apiPost(`/api/laporan/${id}/status`, { status }); qc.invalidateQueries({ queryKey: ['lapor'] }); }
    catch (e) { flash(e instanceof ApiError ? e.message : 'Gagal.'); }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Lapor / Aduan</h1>
      {toast && <Toast message={toast} onClose={() => setToast(null)} />}

      <CreateForm onDone={() => { flash('Aduan terkirim.'); qc.invalidateQueries({ queryKey: ['lapor'] }); }} />

      {list.isLoading && <p className="text-slate-600 dark:text-slate-400">Memuat…</p>}
      <div className="space-y-3">
        {list.data?.items.map((c) => (
          <div key={c.id} className="card space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-orange-100 px-3 py-1 text-xs font-semibold text-orange-800 dark:bg-orange-950 dark:text-orange-200">
                {(() => { const I = CAT_META[c.category]?.icon ?? HelpCircle; return <I className="h-3.5 w-3.5" aria-hidden />; })()}
                {catLabel(c.category)}
              </span>
              <span className={`rounded-full px-3 py-1 text-xs font-semibold ${STATUS_TONE[c.status]}`}>{c.status}</span>
            </div>
            <h3 className="font-bold">{c.title}</h3>
            <p className="text-slate-600 dark:text-slate-300">{c.description}</p>
            <div className="flex flex-wrap items-center gap-3 text-sm text-slate-600 dark:text-slate-400">
              <span>Pelapor: {c.pelapor ?? '—'}</span>
              <span>Target: {c.targetHours} jam</span>
              {c.terlambat && c.status !== 'SELESAI' && <span className="text-red-600">terlambat</span>}
              <button className="btn btn-ghost ml-auto px-3" onClick={() => upvote(c.id)}><ThumbsUp className="h-4 w-4" aria-hidden /> {c.upvotes}</button>
            </div>
            {isAdmin && (
              <div className="flex gap-2 border-t border-slate-100 pt-2 dark:border-slate-800">
                {['DIPROSES', 'SELESAI', 'DITOLAK'].map((s) => (
                  <button key={s} className="btn btn-ghost px-3 text-sm" onClick={() => setStatus(c.id, s)}>{s}</button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function CreateForm({ onDone }: { onDone: () => void }) {
  const [category, setCategory] = useState('KEAMANAN');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [isAnonymous, setAnon] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Target penyelesaian ditentukan OTOMATIS dari kategori (bukan dipilih warga).
  const autoHours = CAT_META[category]!.hours;

  async function submit(e: FormEvent) {
    e.preventDefault(); setErr(null); setLoading(true);
    try {
      await apiPost('/api/laporan', { category, title, description, isAnonymous, targetHours: autoHours });
      setTitle(''); setDescription(''); setAnon(false); onDone();
    } catch (e2) { setErr(e2 instanceof ApiError ? e2.message : 'Gagal mengirim aduan.'); }
    finally { setLoading(false); }
  }

  return (
    <form onSubmit={submit} className="card space-y-4">
      <h3 className="font-semibold">Buat Aduan Baru</h3>
      {err && <div role="alert" className="rounded-xl bg-red-50 px-4 py-2 text-red-800">{err}</div>}

      <div>
        <span className="label">Kategori</span>
        <div className="mt-1 grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Kategori aduan">
          {CATS.map((c) => {
            const m = CAT_META[c]!; const Icon = m.icon; const active = category === c;
            return (
              <button type="button" key={c} role="radio" aria-checked={active} onClick={() => setCategory(c)}
                className={`flex w-full items-center justify-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold transition ${active ? 'border-orange-500 bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-200' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'}`}
                style={{ minHeight: 'var(--touch-min)' }}>
                <Icon className="h-4 w-4 shrink-0" aria-hidden /> <span className="truncate">{m.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Target otomatis — hanya informasi, tak bisa diubah warga. */}
      <div className="inline-flex items-center gap-2 rounded-xl bg-brand-50 px-4 py-2 text-sm font-medium text-brand-800 dark:bg-brand-900/40 dark:text-brand-100">
        <Clock className="h-4 w-4" aria-hidden />
        Target penyelesaian otomatis: <strong>{autoHours} jam</strong> (sesuai kategori {catLabel(category)})
      </div>

      <div>
        <label className="label" htmlFor="judul">Judul aduan</label>
        <input id="judul" className="input" placeholder="Ringkas masalahnya" value={title} onChange={(e) => setTitle(e.target.value)} required />
      </div>
      <div>
        <label className="label" htmlFor="desc">Keterangan</label>
        <textarea id="desc" className="input py-2" rows={3} placeholder="Jelaskan keluhan Anda" value={description} onChange={(e) => setDescription(e.target.value)} required />
      </div>
      <label className="flex items-center gap-2 font-medium">
        <input type="checkbox" checked={isAnonymous} onChange={(e) => setAnon(e.target.checked)} className="h-5 w-5" />
        Sembunyikan nama saya dari warga lain (anonim)
      </label>
      <button className="btn btn-primary" disabled={loading}>{loading ? 'Mengirim…' : 'Kirim Aduan'}</button>
    </form>
  );
}
