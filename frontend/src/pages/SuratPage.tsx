import { useState, type FormEvent } from 'react';
import { Toast } from '../components/Toast';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, ShieldCheck } from 'lucide-react';
import { apiGet, apiPost, apiBlob, ApiError } from '../lib/api';
import { useAuth } from '../store/auth';

interface Letter { id: string; type: string; purpose: string; status: string; code: string }
const TYPES = ['DOMISILI', 'PENGANTAR_KTP', 'SKTM', 'KETERANGAN_USAHA', 'KELAHIRAN', 'KEMATIAN', 'LAINNYA'];
const TONE: Record<string, string> = {
  DIAJUKAN: 'bg-slate-100 text-slate-700', DIPROSES: 'bg-amber-100 text-amber-800',
  DISETUJUI: 'bg-green-100 text-green-800', SELESAI: 'bg-green-100 text-green-800', DITOLAK: 'bg-red-100 text-red-800',
};

export function SuratPage() {
  const qc = useQueryClient();
  const user = useAuth((s) => s.user)!;
  const isAdmin = user.role === 'PENGURUS' || user.role === 'KETUA_RT';
  const [toast, setToast] = useState<string | null>(null);
  const flash = (m: string) => setToast(m);
  const list = useQuery({ queryKey: ['surat', 'list'], queryFn: () => apiGet<{ items: Letter[] }>('/api/surat?pageSize=50') });

  async function act(id: string, path: 'setujui' | 'tolak') {
    try { await apiPost(`/api/surat/${id}/${path}`); flash(path === 'setujui' ? 'Surat disetujui.' : 'Surat ditolak.'); qc.invalidateQueries({ queryKey: ['surat'] }); }
    catch (e) { flash(e instanceof ApiError ? e.message : 'Gagal.'); }
  }
  async function unduh(id: string) {
    try { const { blob, filename } = await apiBlob(`/api/surat/${id}/pdf`); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url); }
    catch (e) { flash(e instanceof ApiError ? e.message : 'Gagal mengunduh.'); }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Surat</h1>
      {toast && <Toast message={toast} onClose={() => setToast(null)} />}

      <RequestForm onDone={() => { flash('Permohonan surat terkirim.'); qc.invalidateQueries({ queryKey: ['surat'] }); }} />

      {list.isLoading && <p className="text-slate-600 dark:text-slate-400">Memuat…</p>}
      <div className="space-y-3">
        {list.data?.items.map((l) => {
          const done = l.status === 'DISETUJUI' || l.status === 'SELESAI';
          return (
            <div key={l.id} className="card space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold">{l.type.replace(/_/g, ' ')}</h3>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${TONE[l.status]}`}>{l.status}</span>
              </div>
              <p className="text-slate-600 dark:text-slate-300">{l.purpose}</p>
              <div className="text-sm text-slate-600 dark:text-slate-400">Kode: <code>{l.code}</code></div>
              <div className="flex flex-wrap gap-2 pt-1">
                {done && <button className="btn btn-ghost px-3" onClick={() => unduh(l.id)}><Download className="h-4 w-4" aria-hidden /> Unduh PDF</button>}
                {done && <a className="btn btn-ghost px-3" href={`/api/verifikasi-surat/${l.code}`} target="_blank" rel="noreferrer"><ShieldCheck className="h-4 w-4" aria-hidden /> Cek keaslian</a>}
                {isAdmin && l.status === 'DIAJUKAN' && (
                  <>
                    <button className="btn btn-primary px-3" onClick={() => act(l.id, 'setujui')}>Setujui</button>
                    <button className="btn btn-ghost px-3" onClick={() => act(l.id, 'tolak')}>Tolak</button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function RequestForm({ onDone }: { onDone: () => void }) {
  const [type, setType] = useState('DOMISILI');
  const [purpose, setPurpose] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault(); setErr(null); setLoading(true);
    try { await apiPost('/api/surat', { type, purpose }); setPurpose(''); onDone(); }
    catch (e2) { setErr(e2 instanceof ApiError ? e2.message : 'Gagal mengajukan.'); }
    finally { setLoading(false); }
  }

  return (
    <form onSubmit={submit} className="card space-y-3">
      <h3 className="font-semibold">Ajukan Surat</h3>
      {err && <div role="alert" className="rounded-xl bg-red-50 px-4 py-2 text-red-800">{err}</div>}
      <div>
        <label className="label" htmlFor="ty">Jenis surat</label>
        <select id="ty" className="input" value={type} onChange={(e) => setType(e.target.value)}>
          {TYPES.map((t) => <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="pp">Keperluan</label>
        <input id="pp" className="input" value={purpose} onChange={(e) => setPurpose(e.target.value)} required />
      </div>
      <button className="btn btn-primary" disabled={loading}>{loading ? 'Mengirim…' : 'Ajukan'}</button>
    </form>
  );
}
