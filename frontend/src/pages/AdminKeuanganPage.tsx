import { useState, type FormEvent } from 'react';
import { Toast } from '../components/Toast';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost, ApiError } from '../lib/api';
import { formatRupiah } from '../lib/format';

type Tab = 'verifikasi' | 'kas' | 'tagihan';
interface Proof { id: string; billId: string; method: string; amount: number; status: string }
interface Pocket { id: string; type: string; balance: number }
interface Mutation { id: string; direction: 'MASUK' | 'KELUAR'; amount: number; balanceAfter: number; description: string; occurredAt: string }

const POCKET_LABEL: Record<string, string> = {
  OPERASIONAL: 'Operasional', SOSIAL_KEMATIAN: 'Sosial/Kematian', PEMBANGUNAN: 'Pembangunan', DARURAT: 'Darurat',
};

export function AdminKeuanganPage() {
  const [tab, setTab] = useState<Tab>('verifikasi');
  const [toast, setToast] = useState<string | null>(null);
  const flash = (m: string) => setToast(m);

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Keuangan RT</h1>
      {toast && <Toast message={toast} onClose={() => setToast(null)} />}

      <div className="flex gap-2">
        {([['verifikasi', 'Verifikasi Bukti'], ['kas', 'Kas'], ['tagihan', 'Tagihan Massal']] as [Tab, string][]).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`rounded-full px-4 py-2 text-sm font-semibold ${tab === k ? 'bg-brand-700 text-white' : 'btn-ghost'}`}>{l}</button>
        ))}
      </div>

      {tab === 'verifikasi' && <VerifikasiTab flash={flash} />}
      {tab === 'kas' && <KasTab flash={flash} />}
      {tab === 'tagihan' && <TagihanTab flash={flash} />}
    </div>
  );
}

function VerifikasiTab({ flash }: { flash: (m: string) => void }) {
  const qc = useQueryClient();
  const [err, setErr] = useState<string | null>(null);
  const { data, isLoading } = useQuery({ queryKey: ['kv', 'bukti'], queryFn: () => apiGet<{ items: Proof[]; total: number }>('/api/admin/keuangan/bukti?pageSize=50') });

  async function decide(p: Proof, decision: 'APPROVE' | 'REJECT') {
    try {
      let reason: string | undefined;
      if (decision === 'REJECT') { const r = window.prompt('Alasan menolak bukti?'); if (!r || r.trim().length < 3) return; reason = r; }
      await apiPost(`/api/admin/keuangan/bukti/${p.id}/verifikasi`, { decision, reason });
      flash(decision === 'APPROVE' ? 'Pembayaran disetujui.' : 'Bukti ditolak.');
      qc.invalidateQueries({ queryKey: ['kv'] }); qc.invalidateQueries({ queryKey: ['admin', 'bukti'] });
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Gagal memproses.'); }
  }

  return (
    <div className="space-y-3">
      {err && <div role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-red-800">{err}</div>}
      {isLoading && <p className="text-slate-600 dark:text-slate-400">Memuat…</p>}
      {data && data.items.length === 0 && <p className="text-slate-600 dark:text-slate-400">Tidak ada bukti menunggu verifikasi.</p>}
      {data?.items.map((p) => (
        <div key={p.id} className="card flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-semibold">{formatRupiah(p.amount)}</div>
            <div className="text-sm text-slate-600 dark:text-slate-400">Metode: {p.method}</div>
          </div>
          <div className="flex gap-2">
            <button className="btn btn-primary px-4" onClick={() => decide(p, 'APPROVE')}>Setujui</button>
            <button className="btn btn-ghost px-4" onClick={() => decide(p, 'REJECT')}>Tolak</button>
          </div>
        </div>
      ))}
    </div>
  );
}

function KasTab({ flash }: { flash: (m: string) => void }) {
  const qc = useQueryClient();
  const pockets = useQuery({ queryKey: ['kv', 'kas'], queryFn: () => apiGet<{ items: Pocket[] }>('/api/admin/keuangan/kas') });
  const mutasi = useQuery({ queryKey: ['kv', 'mutasi'], queryFn: () => apiGet<{ items: Mutation[] }>('/api/admin/keuangan/mutasi?pageSize=10') });
  const [pocketType, setPocketType] = useState('OPERASIONAL');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault(); setErr(null); setLoading(true);
    try {
      await apiPost('/api/admin/keuangan/pengeluaran', { pocketType, amount: Number(amount), description });
      flash('Pengeluaran kas dicatat.'); setAmount(''); setDescription('');
      qc.invalidateQueries({ queryKey: ['kv'] });
    } catch (e2) { setErr(e2 instanceof ApiError ? e2.message : 'Gagal mencatat.'); }
    finally { setLoading(false); }
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2">
        {pockets.data?.items.map((p) => (
          <div key={p.id} className="card">
            <div className="text-slate-600 dark:text-slate-400">{POCKET_LABEL[p.type] ?? p.type}</div>
            <div className="text-xl font-bold">{formatRupiah(p.balance)}</div>
          </div>
        ))}
      </div>

      <form onSubmit={submit} className="card space-y-3">
        <h3 className="font-semibold">Catat Pengeluaran</h3>
        {err && <div role="alert" className="rounded-xl bg-red-50 px-4 py-2 text-red-800">{err}</div>}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="pt">Kantong</label>
            <select id="pt" className="input" value={pocketType} onChange={(e) => setPocketType(e.target.value)}>
              {Object.entries(POCKET_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="amt">Nominal (Rp)</label>
            <input id="amt" type="number" min={1} className="input" value={amount} onChange={(e) => setAmount(e.target.value)} required />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="desc">Keterangan</label>
          <input id="desc" className="input" value={description} onChange={(e) => setDescription(e.target.value)} required />
        </div>
        <button className="btn btn-primary" disabled={loading}>{loading ? 'Menyimpan…' : 'Catat Pengeluaran'}</button>
      </form>

      <div>
        <h3 className="mb-2 font-semibold">Mutasi Terbaru</h3>
        <div className="space-y-2">
          {mutasi.data?.items.map((m) => (
            <div key={m.id} className="card flex items-center justify-between py-3">
              <div>
                <div className="font-medium">{m.description}</div>
                <div className="text-sm text-slate-600 dark:text-slate-400">{new Date(m.occurredAt).toLocaleDateString('id-ID')}</div>
              </div>
              <div className={m.direction === 'MASUK' ? 'font-bold text-green-700' : 'font-bold text-red-700'}>
                {m.direction === 'MASUK' ? '+' : '−'}{formatRupiah(m.amount)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function TagihanTab({ flash }: { flash: (m: string) => void }) {
  const [period, setPeriod] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault(); setErr(null); setLoading(true);
    try {
      const r = await apiPost<{ created: number; period: string }>('/api/admin/keuangan/tagihan/generate', { period });
      flash(`Tagihan periode ${r.period} dibuat: ${r.created} tagihan.`);
    } catch (e2) { setErr(e2 instanceof ApiError ? e2.message : 'Gagal membuat tagihan.'); }
    finally { setLoading(false); }
  }

  return (
    <form onSubmit={submit} className="card max-w-md space-y-3">
      <h3 className="font-semibold">Buat Tagihan Massal</h3>
      <p className="text-sm text-slate-600 dark:text-slate-400">Membuat 4 pos iuran untuk semua warga aktif pada satu periode.</p>
      {err && <div role="alert" className="rounded-xl bg-red-50 px-4 py-2 text-red-800">{err}</div>}
      <div>
        <label className="label" htmlFor="per">Periode (YYYY-MM)</label>
        <input id="per" className="input" placeholder="2026-12" value={period} onChange={(e) => setPeriod(e.target.value)} required />
      </div>
      <button className="btn btn-primary" disabled={loading}>{loading ? 'Memproses…' : 'Buat Tagihan'}</button>
    </form>
  );
}
