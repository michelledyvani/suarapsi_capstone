import { useState, type FormEvent } from 'react';
import { Toast } from '../components/Toast';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Upload } from 'lucide-react';
import { Modal } from '../components/Modal';
import { apiGet, apiUpload, ApiError } from '../lib/api';
import { StatusBadge } from '../components/StatusBadge';
import { formatRupiah, POS_LABEL, periodLabel, type DuesStatus } from '../lib/format';

interface Bill {
  id: string;
  pos: string;
  period: string;
  amount: number;
  dueDate: string;
  status: DuesStatus;
  statusLabel: string;
}
interface BillPage {
  items: Bill[];
  total: number;
  page: number;
  pageSize: number;
}

const FILTERS: { key: string; label: string }[] = [
  { key: '', label: 'Semua' },
  { key: 'BELUM_BAYAR', label: 'Belum Dibayar' },
  { key: 'TERLAMBAT', label: 'Terlambat' },
  { key: 'MENUNGGU_VERIFIKASI', label: 'Sedang Dicek' },
  { key: 'LUNAS', label: 'Sudah Lunas' },
];
const PAGE_SIZE = 10;
const MAX_BYTES = 2 * 1024 * 1024;

export function IuranPage() {
  const qc = useQueryClient();
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [payBill, setPayBill] = useState<Bill | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const query = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
  if (status) query.set('status', status);
  const { data, isLoading } = useQuery({
    queryKey: ['bills', status, page],
    queryFn: () => apiGet<BillPage>(`/api/keuangan/tagihan?${query.toString()}`),
  });

  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  function onPaid() {
    setPayBill(null);
    setToast('Bukti bayar terkirim. Status menjadi "Sedang Dicek Pengurus".');
    qc.invalidateQueries({ queryKey: ['bills'] });
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Iuran Saya</h1>

      {toast && <Toast message={toast} onClose={() => setToast(null)} />}

      {/* Filter status */}
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => { setStatus(f.key); setPage(1); }}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${status === f.key ? 'bg-brand-700 text-white' : 'btn-ghost'}`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {isLoading && <p className="text-slate-600 dark:text-slate-400">Memuat tagihan…</p>}
      {data && data.items.length === 0 && <p className="text-slate-600 dark:text-slate-400">Tidak ada tagihan pada kategori ini.</p>}

      {/* Daftar tagihan (kartu, ramah mobile) */}
      <div className="space-y-3">
        {data?.items.map((b) => {
          const payable = b.status === 'BELUM_BAYAR' || b.status === 'TERLAMBAT';
          return (
            <div key={b.id} className="card flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-semibold">{POS_LABEL[b.pos] ?? b.pos} · {periodLabel(b.period)}</div>
                <div className="text-lg font-bold">{formatRupiah(b.amount)}</div>
                <div className="text-sm text-slate-600 dark:text-slate-400">Jatuh tempo: {new Date(b.dueDate).toLocaleDateString('id-ID')}</div>
              </div>
              <div className="flex flex-col items-end gap-2">
                <StatusBadge status={b.status} />
                {payable && (
                  <button className="btn btn-primary px-4" onClick={() => setPayBill(b)}>
                    <Upload className="h-5 w-5" aria-hidden /> Bayar
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Pagination */}
      {data && totalPages > 1 && (
        <div className="flex items-center justify-between">
          <button className="btn btn-ghost px-4" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>← Sebelumnya</button>
          <span className="text-sm text-slate-600 dark:text-slate-400">Halaman {page} dari {totalPages}</span>
          <button className="btn btn-ghost px-4" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Berikutnya →</button>
        </div>
      )}

      {payBill && <PayModal bill={payBill} onClose={() => setPayBill(null)} onPaid={onPaid} />}
    </div>
  );
}

function PayModal({ bill, onClose, onPaid }: { bill: Bill; onClose: () => void; onPaid: () => void }) {
  const [method, setMethod] = useState('TRANSFER');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!file) { setError('Mohon lampirkan foto bukti bayar (JPG/PNG).'); return; }
    if (file.size > MAX_BYTES) { setError('Ukuran berkas maksimal 2 MB.'); return; }
    const form = new FormData();
    form.set('method', method);
    form.set('file', file);
    setLoading(true);
    try {
      await apiUpload(`/api/keuangan/tagihan/${bill.id}/bukti`, form);
      onPaid();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal mengirim bukti. Coba lagi.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal title="Unggah Bukti Bayar" onClose={onClose}>
      <p className="text-sm text-slate-600 dark:text-slate-400">{POS_LABEL[bill.pos] ?? bill.pos} · {periodLabel(bill.period)} · {formatRupiah(bill.amount)}</p>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="label" htmlFor="method">Cara bayar</label>
          <select id="method" className="input" value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="TRANSFER">Transfer</option>
            <option value="QRIS">QRIS</option>
            <option value="TUNAI">Tunai</option>
          </select>
        </div>

        <div>
          <label className="label" htmlFor="file">Foto bukti (JPG/PNG, maks 2 MB)</label>
          <input id="file" type="file" accept="image/jpeg,image/png" className="input py-2"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </div>

        {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-red-800 dark:bg-red-950 dark:text-red-200">{error}</p>}

        <button type="submit" className="btn btn-primary w-full" disabled={loading}>
          {loading ? 'Mengirim…' : 'Kirim Bukti Bayar'}
        </button>
      </form>
    </Modal>
  );
}
