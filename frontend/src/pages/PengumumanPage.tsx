import { useEffect, useState, type FormEvent } from 'react';
import { Toast } from '../components/Toast';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Megaphone, Check, Share2 } from 'lucide-react';
import { apiGet, apiPost, streamAnnouncements, ApiError } from '../lib/api';
import { useAuth } from '../store/auth';

interface Ann { id: string; level: 'NORMAL' | 'PENTING' | 'DARURAT'; title: string; body: string; createdAt: string; waShareUrl: string }
const LEVEL_TONE: Record<string, string> = {
  NORMAL: 'bg-slate-100 text-slate-700', PENTING: 'bg-amber-100 text-amber-800', DARURAT: 'bg-red-100 text-red-800',
};

export function PengumumanPage() {
  const qc = useQueryClient();
  const user = useAuth((s) => s.user)!;
  const isAdmin = user.role === 'PENGURUS' || user.role === 'KETUA_RT';
  const [live, setLive] = useState<string | null>(null);
  const list = useQuery({ queryKey: ['peng', 'list'], queryFn: () => apiGet<{ items: Ann[] }>('/api/pengumuman?pageSize=50') });

  // SSE: pengumuman baru langsung muncul.
  useEffect(() => {
    const stop = streamAnnouncements((a) => {
      setLive(`Pengumuman baru: ${a.title}`);
      qc.invalidateQueries({ queryKey: ['peng'] });
      qc.invalidateQueries({ queryKey: ['pengumuman', 'unread'] });
      });
    return stop;
  }, [qc]);

  async function markRead(id: string) {
    await apiPost(`/api/pengumuman/${id}/baca`);
    qc.invalidateQueries({ queryKey: ['pengumuman', 'unread'] });
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Pengumuman</h1>
      {live && <Toast message={live} tone="info" onClose={() => setLive(null)} />}

      {isAdmin && <CreateForm onDone={() => qc.invalidateQueries({ queryKey: ['peng'] })} />}

      {list.isLoading && <p className="text-slate-600 dark:text-slate-400">Memuat…</p>}
      <div className="space-y-3">
        {list.data?.items.map((a) => (
          <div key={a.id} className="card space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className={`rounded-full px-3 py-1 text-xs font-semibold ${LEVEL_TONE[a.level]}`}>{a.level}</span>
              <span className="text-xs text-slate-600 dark:text-slate-400">{new Date(a.createdAt).toLocaleDateString('id-ID')}</span>
            </div>
            <h3 className="font-bold">{a.title}</h3>
            <p className="whitespace-pre-wrap text-slate-600 dark:text-slate-300">{a.body}</p>
            <div className="flex gap-2 pt-1">
              <button className="btn btn-ghost px-3" onClick={() => markRead(a.id)}><Check className="h-4 w-4" aria-hidden /> Tandai dibaca</button>
              <a className="btn btn-ghost px-3" href={a.waShareUrl} target="_blank" rel="noreferrer"><Share2 className="h-4 w-4" aria-hidden /> Bagikan</a>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function CreateForm({ onDone }: { onDone: () => void }) {
  const [level, setLevel] = useState('NORMAL');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault(); setErr(null); setLoading(true);
    try {
      await apiPost('/api/pengumuman', { level, title, body });
      setTitle(''); setBody(''); onDone();
    } catch (e2) { setErr(e2 instanceof ApiError ? e2.message : 'Gagal mengirim.'); }
    finally { setLoading(false); }
  }

  return (
    <form onSubmit={submit} className="card space-y-3">
      <h3 className="flex items-center gap-2 font-semibold"><Megaphone className="h-5 w-5" aria-hidden /> Buat Pengumuman</h3>
      {err && <div role="alert" className="rounded-xl bg-red-50 px-4 py-2 text-red-800">{err}</div>}
      <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
        <div>
          <label className="label" htmlFor="lv">Tingkat</label>
          <select id="lv" className="input" value={level} onChange={(e) => setLevel(e.target.value)}>
            <option value="NORMAL">Normal</option><option value="PENTING">Penting</option><option value="DARURAT">Darurat</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="jd">Judul</label>
          <input id="jd" className="input" value={title} onChange={(e) => setTitle(e.target.value)} required />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="is">Isi</label>
        <textarea id="is" className="input py-2" rows={3} value={body} onChange={(e) => setBody(e.target.value)} required />
      </div>
      <button className="btn btn-primary" disabled={loading}>{loading ? 'Mengirim…' : 'Kirim Pengumuman'}</button>
    </form>
  );
}
