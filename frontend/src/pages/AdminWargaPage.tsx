import { useState } from 'react';
import { Modal } from '../components/Modal';
import { Toast } from '../components/Toast';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost, ApiError } from '../lib/api';

interface Pending { id: string; email: string; fullName: string; rtId: string | null }
interface PendingPage { items: Pending[]; total: number }

export function AdminWargaPage() {
  const qc = useQueryClient();
  const [toast, setToast] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [verifying, setVerifying] = useState<Pending | null>(null);
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'warga-list'], queryFn: () => apiGet<PendingPage>('/api/admin/warga?pageSize=50') });

  function flash(msg: string) { setToast(msg); setErr(null); qc.invalidateQueries({ queryKey: ['admin', 'warga-list'] }); qc.invalidateQueries({ queryKey: ['admin', 'warga'] }); }

  async function reject(p: Pending) {
    const reason = window.prompt(`Alasan menolak pendaftaran ${p.fullName}?`);
    if (!reason || reason.trim().length < 3) return;
    try { await apiPost(`/api/admin/warga/${p.id}/reject`, { reason }); flash('Pendaftaran ditolak.'); }
    catch (e) { setErr(e instanceof ApiError ? e.message : 'Gagal menolak.'); }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Verifikasi Warga</h1>
      <p className="text-slate-600 dark:text-slate-400">Warga yang menunggu persetujuan untuk bergabung di RT Anda.</p>

      {toast && <Toast message={toast} onClose={() => setToast(null)} />}
      {err && <div role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-red-800 dark:bg-red-950 dark:text-red-200">{err}</div>}

      {isLoading && <p className="text-slate-600 dark:text-slate-400">Memuat…</p>}
      {data && data.items.length === 0 && <p className="text-slate-600 dark:text-slate-400">Tidak ada warga yang menunggu persetujuan. 🎉</p>}

      <div className="space-y-3">
        {data?.items.map((p) => (
          <div key={p.id} className="card flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-semibold">{p.fullName}</div>
              <div className="text-sm text-slate-600 dark:text-slate-400">{p.email}</div>
            </div>
            <div className="flex gap-2">
              <button className="btn btn-primary px-4" onClick={() => setVerifying(p)}>Setujui</button>
              <button className="btn btn-ghost px-4" onClick={() => reject(p)}>Tolak</button>
            </div>
          </div>
        ))}
      </div>

      {verifying && <VerifyModal p={verifying} onClose={() => setVerifying(null)} onDone={(m) => { setVerifying(null); flash(m); }} onError={setErr} />}
    </div>
  );
}

function VerifyModal({ p, onClose, onDone, onError }: { p: Pending; onClose: () => void; onDone: (m: string) => void; onError: (m: string) => void }) {
  const [houseCode, setHouseCode] = useState('');
  const [block, setBlock] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit() {
    setLoading(true);
    try {
      const body: Record<string, string> = {};
      if (houseCode) body.houseCode = houseCode;
      if (block) body.block = block;
      await apiPost(`/api/admin/warga/${p.id}/verify`, body);
      onDone(`${p.fullName} berhasil diverifikasi.`);
    } catch (e) { onError(e instanceof ApiError ? e.message : 'Gagal verifikasi.'); onClose(); }
    finally { setLoading(false); }
  }

  return (
    <Modal title={`Verifikasi ${p.fullName}`} onClose={onClose}>
      <p className="text-sm text-slate-600 dark:text-slate-400">Opsional: tetapkan kode warga & blok.</p>
      <div>
        <label className="label" htmlFor="hc">Kode warga (mis. W-061)</label>
        <input id="hc" className="input" placeholder="W-061" value={houseCode} onChange={(e) => setHouseCode(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="blk">Blok (A–F)</label>
        <input id="blk" className="input" placeholder="A" maxLength={1} value={block} onChange={(e) => setBlock(e.target.value.toUpperCase())} />
      </div>
      <div className="flex gap-2">
        <button className="btn btn-primary flex-1" onClick={submit} disabled={loading}>{loading ? 'Memproses…' : 'Setujui'}</button>
        <button className="btn btn-ghost px-4" onClick={onClose}>Batal</button>
      </div>
    </Modal>
  );
}
