import { useState } from 'react';
import { Bell } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiGet } from '../lib/api';

interface Ann { id: string; level: 'NORMAL' | 'PENTING' | 'DARURAT'; title: string; createdAt: string }
const LEVEL_DOT: Record<string, string> = { NORMAL: 'bg-slate-400', PENTING: 'bg-amber-500', DARURAT: 'bg-red-600' };
const SEEN_KEY = 'notif_seen_at';

/** Notifikasi dalam aplikasi: lonceng + daftar pengumuman terbaru, penanda belum dibaca. */
export function NotifBell() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const { data } = useQuery({
    queryKey: ['notif', 'bell'],
    queryFn: () => apiGet<{ items: Ann[] }>('/api/pengumuman?pageSize=5'),
    refetchInterval: 60_000,
  });
  const items = data?.items ?? [];
  const seenAt = Number(localStorage.getItem(SEEN_KEY) ?? 0);
  const unread = items.filter((a) => new Date(a.createdAt).getTime() > seenAt).length;

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next) localStorage.setItem(SEEN_KEY, String(Date.now())); // tandai terlihat saat dibuka
  }

  return (
    <div className="relative">
      <button className="btn-icon btn-ghost relative" onClick={toggle} aria-label={`Notifikasi${unread ? `, ${unread} belum dibaca` : ''}`} aria-expanded={open}>
        <Bell className="h-5 w-5" aria-hidden />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-xs font-bold text-white" aria-hidden>
            {unread}
          </span>
        )}
      </button>

      {open && (
        <>
          <button className="fixed inset-0 z-20 cursor-default" aria-hidden tabIndex={-1} onClick={() => setOpen(false)} />
          <div role="menu" aria-label="Pengumuman terbaru" className="absolute right-0 z-30 mt-2 w-72 rounded-xl border border-slate-300 bg-white p-2 shadow-lg dark:border-slate-700 dark:bg-slate-900">
            <div className="px-2 py-1 text-sm font-semibold">Pengumuman Terbaru</div>
            {items.length === 0 ? (
              <p className="px-2 py-3 text-sm text-slate-600 dark:text-slate-400">Belum ada pengumuman.</p>
            ) : (
              <ul className="max-h-80 overflow-y-auto">
                {items.map((a) => (
                  <li key={a.id}>
                    <button
                      className="flex w-full items-start gap-2 rounded-lg px-2 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
                      onClick={() => { setOpen(false); navigate('/pengumuman'); }}
                    >
                      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${LEVEL_DOT[a.level]}`} aria-hidden />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{a.title}</span>
                        <span className="block text-xs text-slate-600 dark:text-slate-400">{new Date(a.createdAt).toLocaleDateString('id-ID')}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <button className="mt-1 w-full rounded-lg px-2 py-2 text-center text-sm font-semibold text-brand-700 hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => { setOpen(false); navigate('/pengumuman'); }}>
              Lihat semua
            </button>
          </div>
        </>
      )}
    </div>
  );
}
