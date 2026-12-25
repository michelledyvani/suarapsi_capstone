import { useMemo, useState, type FormEvent } from 'react';
import { Toast } from '../components/Toast';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, QrCode, ChevronLeft, ChevronRight, List as ListIcon } from 'lucide-react';
import { apiGet, apiPost, ApiError } from '../lib/api';
import { useAuth } from '../store/auth';

interface Event { id: string; title: string; description: string; startsAt: string; location: string; quota: number | null }
interface Detail { rsvpHadir: number; tamu: number; estimasiLogistik: number; hadirTercatat: number }

type View = 'kalender' | 'daftar';

export function KegiatanPage() {
  const qc = useQueryClient();
  const user = useAuth((s) => s.user)!;
  const isAdmin = user.role === 'PENGURUS' || user.role === 'KETUA_RT';
  const [view, setView] = useState<View>('kalender');
  const [open, setOpen] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const flash = (m: string) => setToast(m);
  const list = useQuery({ queryKey: ['keg', 'list'], queryFn: () => apiGet<{ items: Event[] }>('/api/kegiatan?pageSize=50') });
  const items = list.data?.items ?? [];
  const selected = items.find((e) => e.id === open) ?? null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Kegiatan</h1>
        {/* Segmented toggle — penanda aktif rapi & sejajar */}
        <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800" role="tablist" aria-label="Tampilan">
          {([['kalender', 'Kalender', CalendarDays], ['daftar', 'Daftar', ListIcon]] as const).map(([v, label, Icon]) => (
            <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition ${view === v ? 'bg-white text-brand-700 shadow-sm dark:bg-slate-900 dark:text-brand-300' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'}`}>
              <Icon className="h-4 w-4" aria-hidden /> {label}
            </button>
          ))}
        </div>
      </div>

      {toast && <Toast message={toast} onClose={() => setToast(null)} />}
      {isAdmin && <CreateEvent onDone={() => qc.invalidateQueries({ queryKey: ['keg'] })} />}

      {list.isLoading && <p className="text-slate-600 dark:text-slate-400">Memuat…</p>}
      {!list.isLoading && items.length === 0 && <p className="text-slate-600 dark:text-slate-400">Belum ada kegiatan.</p>}

      {view === 'kalender' && items.length > 0 && (
        <MonthCalendar events={items} selectedId={open} onPick={(id) => setOpen(open === id ? null : id)} />
      )}

      {view === 'daftar' && (
        <div className="space-y-3">
          {items.map((e) => (
            <div key={e.id} className="card space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold">{e.title}</h3>
                  <div className="text-sm text-slate-600 dark:text-slate-400">{new Date(e.startsAt).toLocaleString('id-ID')} · {e.location}</div>
                  {e.quota != null && <div className="text-sm text-slate-600 dark:text-slate-400">Kuota: {e.quota}</div>}
                </div>
                <button className="btn btn-ghost px-3" onClick={() => setOpen(open === e.id ? null : e.id)}>
                  {open === e.id ? 'Tutup' : 'Detail'}
                </button>
              </div>
              {open === e.id && <EventDetail event={e} isAdmin={isAdmin} flash={flash} />}
            </div>
          ))}
        </div>
      )}

      {/* Panel detail acara terpilih dari kalender */}
      {view === 'kalender' && selected && (
        <div className="card space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-bold">{selected.title}</h3>
              <div className="text-sm text-slate-600 dark:text-slate-400">{new Date(selected.startsAt).toLocaleString('id-ID')} · {selected.location}</div>
              {selected.quota != null && <div className="text-sm text-slate-600 dark:text-slate-400">Kuota: {selected.quota}</div>}
            </div>
            <button className="btn btn-ghost px-3" onClick={() => setOpen(null)}>Tutup</button>
          </div>
          <EventDetail event={selected} isAdmin={isAdmin} flash={flash} />
        </div>
      )}
    </div>
  );
}

const DOW = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

function MonthCalendar({ events, onPick, selectedId }: { events: Event[]; onPick: (id: string) => void; selectedId: string | null }) {
  const now = new Date();
  const [cursor, setCursor] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const monthName = cursor.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });

  const { cells, byDay } = useMemo(() => {
    const first = new Date(year, month, 1);
    const startOffset = (first.getDay() + 6) % 7; // mulai Senin
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const map = new Map<number, Event[]>();
    for (const e of events) {
      const d = new Date(e.startsAt);
      if (d.getFullYear() === year && d.getMonth() === month) {
        const k = d.getDate();
        if (!map.has(k)) map.set(k, []);
        map.get(k)!.push(e);
      }
    }
    const c: (number | null)[] = [...Array<null>(startOffset).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
    while (c.length % 7 !== 0) c.push(null);
    return { cells: c, byDay: map };
  }, [events, year, month]);

  const isToday = (day: number) => now.getFullYear() === year && now.getMonth() === month && now.getDate() === day;

  return (
    <div className="card space-y-3">
      <div className="flex items-center justify-between">
        <button className="btn btn-ghost px-2" aria-label="Bulan sebelumnya" onClick={() => setCursor(new Date(year, month - 1, 1))}><ChevronLeft className="h-5 w-5" /></button>
        <div className="font-bold capitalize">{monthName}</div>
        <button className="btn btn-ghost px-2" aria-label="Bulan berikutnya" onClick={() => setCursor(new Date(year, month + 1, 1))}><ChevronRight className="h-5 w-5" /></button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">
        {DOW.map((d) => <div key={d} className="py-1">{d}</div>)}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {cells.map((day, i) => {
          if (day === null) return <div key={i} className="min-h-16 rounded-lg" />;
          const evs = byDay.get(day) ?? [];
          return (
            <div key={i} className={`min-h-16 rounded-lg border p-1 text-left ${isToday(day) ? 'border-brand-400 bg-brand-50 dark:border-brand-600 dark:bg-brand-900/30' : 'border-slate-200 dark:border-slate-700'}`}>
              <div className={`mb-0.5 text-xs font-semibold ${isToday(day) ? 'text-brand-700 dark:text-brand-300' : 'text-slate-500 dark:text-slate-400'}`}>{day}</div>
              <div className="space-y-0.5">
                {evs.slice(0, 3).map((e) => (
                  <button key={e.id} onClick={() => onPick(e.id)} title={e.title}
                    className={`block w-full truncate rounded px-1 py-0.5 text-left text-[11px] font-medium transition ${selectedId === e.id ? 'bg-brand-600 text-white' : 'bg-brand-100 text-brand-800 hover:bg-brand-200 dark:bg-brand-900/50 dark:text-brand-200'}`}>
                    {new Date(e.startsAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} {e.title}
                  </button>
                ))}
                {evs.length > 3 && <div className="px-1 text-[10px] text-slate-500 dark:text-slate-400">+{evs.length - 3} lagi</div>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function EventDetail({ event, isAdmin, flash }: { event: Event; isAdmin: boolean; flash: (m: string) => void }) {
  const qc = useQueryClient();
  const [err, setErr] = useState<string | null>(null);
  const [token, setToken] = useState('');
  const detail = useQuery({ queryKey: ['keg', 'detail', event.id], queryFn: () => apiGet<Detail>(`/api/kegiatan/${event.id}`) });

  async function rsvp(status: string) {
    try { await apiPost(`/api/kegiatan/${event.id}/rsvp`, { status, guests: 0 }); flash('RSVP tersimpan.'); qc.invalidateQueries({ queryKey: ['keg', 'detail', event.id] }); }
    catch (e) { setErr(e instanceof ApiError ? e.message : 'Gagal RSVP.'); }
  }
  async function checkin(e: FormEvent) {
    e.preventDefault(); setErr(null);
    try { await apiPost(`/api/kegiatan/${event.id}/checkin`, { token }); flash('Kehadiran tercatat. Terima kasih!'); setToken(''); qc.invalidateQueries({ queryKey: ['keg', 'detail', event.id] }); }
    catch (e2) { setErr(e2 instanceof ApiError ? e2.message : 'Kode QR tidak valid.'); }
  }

  return (
    <div className="space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800">
      <p className="text-slate-600 dark:text-slate-300">{event.description}</p>
      {detail.data && (
        <div className="grid grid-cols-3 gap-2 text-center text-sm">
          <div className="card py-2"><div className="font-bold">{detail.data.rsvpHadir}</div><div className="text-slate-600 dark:text-slate-400">RSVP hadir</div></div>
          <div className="card py-2"><div className="font-bold">{detail.data.estimasiLogistik}</div><div className="text-slate-600 dark:text-slate-400">Estimasi logistik</div></div>
          <div className="card py-2"><div className="font-bold">{detail.data.hadirTercatat}</div><div className="text-slate-600 dark:text-slate-400">Hadir tercatat</div></div>
        </div>
      )}
      {err && <div role="alert" className="rounded-xl bg-red-50 px-4 py-2 text-red-800">{err}</div>}

      <div className="flex flex-wrap gap-2">
        <button className="btn btn-primary px-4" onClick={() => rsvp('HADIR')}>Hadir</button>
        <button className="btn btn-ghost px-4" onClick={() => rsvp('MUNGKIN')}>Mungkin</button>
        <button className="btn btn-ghost px-4" onClick={() => rsvp('TIDAK_HADIR')}>Tidak hadir</button>
      </div>

      <form onSubmit={checkin} className="flex gap-2">
        <input className="input" placeholder="Masukkan kode QR presensi" value={token} onChange={(e) => setToken(e.target.value)} />
        <button className="btn btn-primary px-4">Check-in</button>
      </form>

      {isAdmin && <AdminPresensi eventId={event.id} flash={flash} />}
    </div>
  );
}

function AdminPresensi({ eventId, flash }: { eventId: string; flash: (m: string) => void }) {
  const [show, setShow] = useState(false);
  const [userId, setUserId] = useState('');
  const qr = useQuery({
    queryKey: ['keg', 'qr', eventId],
    queryFn: () => apiGet<{ token: string; berlakuDetik: number }>(`/api/kegiatan/${eventId}/qr`),
    enabled: show, refetchInterval: 20000,
  });

  async function manual(e: FormEvent) {
    e.preventDefault();
    try { await apiPost(`/api/kegiatan/${eventId}/checkin-manual`, { userId }); flash('Kehadiran manual tercatat.'); setUserId(''); }
    catch { flash('Gagal presensi manual (periksa ID warga).'); }
  }

  return (
    <div className="space-y-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
      <button className="btn btn-ghost px-4" onClick={() => setShow((s) => !s)}><QrCode className="h-5 w-5" aria-hidden /> {show ? 'Sembunyikan' : 'Tampilkan'} kode presensi</button>
      {show && qr.data && (
        <div className="text-center">
          <div className="break-all rounded-xl bg-white p-4 font-mono text-sm dark:bg-slate-900">{qr.data.token}</div>
          <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">Kode berotasi tiap 60 detik. Warga memasukkan kode ini untuk presensi.</div>
        </div>
      )}
      <form onSubmit={manual} className="flex gap-2">
        <input className="input" placeholder="Presensi manual: ID warga" value={userId} onChange={(e) => setUserId(e.target.value)} />
        <button className="btn btn-ghost px-4">Catat</button>
      </form>
    </div>
  );
}

function CreateEvent({ onDone }: { onDone: () => void }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [location, setLocation] = useState('');
  const [quota, setQuota] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault(); setErr(null); setLoading(true);
    try {
      await apiPost('/api/kegiatan', {
        title, description, location,
        startsAt: new Date(startsAt).toISOString(),
        ...(quota ? { quota: Number(quota) } : {}),
      });
      setTitle(''); setDescription(''); setStartsAt(''); setLocation(''); setQuota(''); onDone();
    } catch (e2) { setErr(e2 instanceof ApiError ? e2.message : 'Gagal membuat kegiatan.'); }
    finally { setLoading(false); }
  }

  return (
    <form onSubmit={submit} className="card space-y-3">
      <h3 className="flex items-center gap-2 font-semibold"><CalendarDays className="h-5 w-5" aria-hidden /> Buat Kegiatan</h3>
      {err && <div role="alert" className="rounded-xl bg-red-50 px-4 py-2 text-red-800">{err}</div>}
      <input className="input" placeholder="Judul" value={title} onChange={(e) => setTitle(e.target.value)} required />
      <textarea className="input py-2" rows={2} placeholder="Deskripsi" value={description} onChange={(e) => setDescription(e.target.value)} required />
      <div className="grid gap-3 sm:grid-cols-3">
        <input className="input" type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} required />
        <input className="input" placeholder="Lokasi" value={location} onChange={(e) => setLocation(e.target.value)} required />
        <input className="input" type="number" min={1} placeholder="Kuota (opsional)" value={quota} onChange={(e) => setQuota(e.target.value)} />
      </div>
      <button className="btn btn-primary" disabled={loading}>{loading ? 'Menyimpan…' : 'Buat Kegiatan'}</button>
    </form>
  );
}
