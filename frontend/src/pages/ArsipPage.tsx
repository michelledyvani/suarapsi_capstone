import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, Download } from 'lucide-react';
import { apiGet, apiBlob } from '../lib/api';

interface Meeting { id: string; title: string; heldAt: string; notesText: string; hasAttachment: boolean }

export function ArsipPage() {
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const list = useQuery({
    queryKey: ['arsip', query],
    queryFn: () => apiGet<{ items: Meeting[]; total: number }>(`/api/arsip-rapat?pageSize=50${query ? `&q=${encodeURIComponent(query)}` : ''}`),
  });

  async function unduh(id: string) {
    const { blob, filename } = await apiBlob(`/api/arsip-rapat/${id}/lampiran`);
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Arsip Rapat</h1>
      <form onSubmit={(e) => { e.preventDefault(); setQuery(q); }} className="flex gap-2">
        <input className="input" placeholder="Cari notulen…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn btn-primary px-4"><Search className="h-5 w-5" aria-hidden /> Cari</button>
      </form>

      {list.isLoading && <p className="text-slate-600 dark:text-slate-400">Memuat…</p>}
      {list.data && list.data.items.length === 0 && <p className="text-slate-600 dark:text-slate-400">Tidak ada notulen ditemukan.</p>}
      <div className="space-y-3">
        {list.data?.items.map((m) => (
          <div key={m.id} className="card space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold">{m.title}</h3>
              <span className="text-xs text-slate-600 dark:text-slate-400">{new Date(m.heldAt).toLocaleDateString('id-ID')}</span>
            </div>
            <p className="text-slate-600 dark:text-slate-300">{m.notesText}</p>
            {m.hasAttachment && (
              <button className="btn btn-ghost px-3" onClick={() => unduh(m.id)}><Download className="h-4 w-4" aria-hidden /> Unduh lampiran</button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
