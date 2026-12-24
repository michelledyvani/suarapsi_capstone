import { useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { apiGet, apiBlob } from '../lib/api';
import { useAuth } from '../store/auth';
import { formatRupiah } from '../lib/format';

type Tab = 'kpi' | 'whatif' | 'proyeksi' | 'presensi' | 'aduan';
interface Kpi { key: string; title: string; display: string; label: 'AMAN' | 'WASPADA' | 'BAHAYA'; formula: string }
interface Overview {
  scope: 'RT' | 'RW';
  kpis: Kpi[];
  ringkasan: { kas: Record<string, number> };
  perRt?: { rtId: string; rtNumber: number; kpis: { key: string; label: string; display: string }[] }[];
}
const TONE: Record<string, string> = { AMAN: 'bg-green-100 text-green-800', WASPADA: 'bg-amber-100 text-amber-800', BAHAYA: 'bg-red-100 text-red-800' };
const POCKET_LABEL: Record<string, string> = { OPERASIONAL: 'Operasional', SOSIAL_KEMATIAN: 'Sosial/Kematian', PEMBANGUNAN: 'Pembangunan', DARURAT: 'Darurat', total: 'Total' };

export function DashboardPage() {
  const user = useAuth((s) => s.user)!;
  const [tab, setTab] = useState<Tab>('kpi');
  const overview = useQuery({ queryKey: ['dash', 'overview'], queryFn: () => apiGet<Overview>('/api/executive/sie') });

  // RT yang sedang dilihat untuk drill-down (KETUA_RT: miliknya; RW: pilih dari daftar).
  const [selRt, setSelRt] = useState<string>('');
  const rtId = user.role === 'KETUA_RW' ? selRt : (user.rtId ?? '');
  const rtOptions = overview.data?.perRt ?? [];
  const effectiveRt = rtId || (user.role === 'KETUA_RW' ? rtOptions[0]?.rtId ?? '' : rtId);
  const rtParam = effectiveRt ? `?rtId=${effectiveRt}` : '';

  async function download(format: 'csv' | 'pdf') {
    const { blob, filename } = await apiBlob(`/api/executive/sie/export?format=${format}${effectiveRt ? `&rtId=${effectiveRt}` : ''}`);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Dashboard {overview.data?.scope === 'RW' ? 'RW' : 'RT'}</h1>
        <div className="flex gap-2">
          <button className="btn btn-ghost px-4" onClick={() => download('csv')}><Download className="h-5 w-5" aria-hidden /> CSV</button>
          <button className="btn btn-ghost px-4" onClick={() => download('pdf')}><Download className="h-5 w-5" aria-hidden /> PDF</button>
        </div>
      </div>

      {user.role === 'KETUA_RW' && rtOptions.length > 0 && (
        <div className="flex items-center gap-2">
          <span className="text-sm text-slate-600 dark:text-slate-400">Rincian RT:</span>
          <select className="input max-w-xs" value={effectiveRt} onChange={(e) => setSelRt(e.target.value)}>
            {rtOptions.map((r) => <option key={r.rtId} value={r.rtId}>RT {String(r.rtNumber).padStart(2, '0')}</option>)}
          </select>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {([['kpi', 'KPI'], ['whatif', 'What-if'], ['proyeksi', 'Proyeksi Kas'], ['presensi', 'Presensi'], ['aduan', 'Aduan']] as [Tab, string][]).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`rounded-full px-4 py-2 text-sm font-semibold ${tab === k ? 'bg-brand-700 text-white' : 'btn-ghost'}`}>{l}</button>
        ))}
      </div>

      {tab === 'kpi' && (
        <div className="space-y-4">
          {overview.isLoading && <p className="text-slate-600 dark:text-slate-400">Memuat…</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            {overview.data?.kpis.map((k) => (
              <div key={k.key} className="card">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{k.title}</span>
                  <span className={`rounded-full px-3 py-1 text-sm font-semibold ${TONE[k.label]}`}>{k.label}</span>
                </div>
                <div className="mt-1 text-3xl font-bold tabular-nums">{k.display}</div>
                <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">{k.formula}</div>
              </div>
            ))}
          </div>
          {overview.data && <Rekomendasi kpis={overview.data.kpis} />}
          {overview.data && (
            <div>
              <h3 className="mb-2 font-semibold">Saldo Kas</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {Object.entries(overview.data.ringkasan.kas).map(([k, v]) => (
                  <div key={k} className="card flex items-center justify-between py-3">
                    <span className="text-slate-600 dark:text-slate-400">{POCKET_LABEL[k] ?? k}</span>
                    <span className="font-bold">{formatRupiah(v)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'whatif' && <WhatIf rtParam={rtParam} />}
      {tab === 'proyeksi' && <ProyeksiKas rtParam={rtParam} />}
      {tab === 'presensi' && <Presensi rtParam={rtParam} />}
      {tab === 'aduan' && <Aduan rtParam={rtParam} />}
    </div>
  );
}

// Rekomendasi tindakan otomatis dari status KPI (hanya yang WASPADA/BAHAYA).
const REKOMENDASI: Record<string, string> = {
  tingkat_penagihan: 'Tingkat penagihan rendah — kirim pengingat massal & jadwalkan penagihan door-to-door untuk KK menunggak.',
  rasio_tunggakan: 'Tunggakan tinggi — prioritaskan follow-up KK menunggak dan tawarkan opsi cicilan.',
  likuiditas_kas: 'Likuiditas tipis — tunda pengeluaran non-prioritas dan jaga saldo setara ≥3 bulan belanja.',
  dana_darurat: 'Dana darurat kurang — alokasikan surplus bulan ini ke kantong Darurat.',
  antrean_verifikasi: 'Antrean verifikasi menumpuk — tambah pengurus verifikator atau jadwalkan sesi verifikasi harian.',
  arus_kas_bersih: 'Arus kas negatif — tinjau pengeluaran rutin dan tingkatkan penagihan bulan berjalan.',
  ketepatan_bayar: 'Banyak pembayaran telat — aktifkan pengingat H-3 sebelum jatuh tempo.',
  beban_per_kk: 'Beban operasional per KK tinggi — audit pos pengeluaran terbesar dan cari efisiensi.',
  saldo_per_kk: 'Saldo per KK rendah — pertimbangkan penyesuaian iuran atau penggalangan dana kegiatan.',
};
function Rekomendasi({ kpis }: { kpis: Kpi[] }) {
  const perlu = kpis.filter((k) => k.label !== 'AMAN');
  return (
    <div className="card">
      <h3 className="mb-2 font-semibold">Rekomendasi Tindakan</h3>
      {perlu.length === 0 ? (
        <p className="text-green-800 dark:text-green-300">Semua indikator Aman — pertahankan rutinitas pencatatan dan verifikasi.</p>
      ) : (
        <ul className="space-y-2">
          {perlu.map((k) => (
            <li key={k.key} className="flex items-start gap-2 rounded-xl border border-slate-300 p-3 dark:border-slate-700">
              <span className={`mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${TONE[k.label]}`}>{k.label}</span>
              <span className="text-sm"><strong>{k.title}:</strong> {REKOMENDASI[k.key] ?? 'Perlu perhatian.'}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ——— What-if interaktif: kas, logistik acara, keterlambatan aduan ———
function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-600 dark:text-slate-400">{hint}</span>}
    </label>
  );
}

function WhatIf({ rtParam }: { rtParam: string }) {
  return (
    <div className="space-y-4">
      <p className="text-slate-600 dark:text-slate-400">Ubah asumsi di bawah untuk melihat dampaknya secara langsung. Simulasi tidak mengubah data asli.</p>
      <WhatIfKas rtParam={rtParam} />
      <WhatIfLogistik />
      <WhatIfAduan rtParam={rtParam} />
    </div>
  );
}

function WhatIfKas({ rtParam }: { rtParam: string }) {
  interface P { saldoAwal: number; rataRataArusBersih: number; rataRataPemasukan: number }
  const { data, isLoading } = useQuery({ queryKey: ['dash', 'whatif-kas', rtParam], queryFn: () => apiGet<P>(`/api/executive/sie/proyeksi-kas${rtParam}`) });
  const [dInflow, setDInflow] = useState(0); // % perubahan pemasukan
  const [dOutflow, setDOutflow] = useState(0); // % perubahan pengeluaran
  const [oneOff, setOneOff] = useState(0); // suntikan dana sekali
  if (isLoading) return <div className="card"><p className="text-slate-600 dark:text-slate-400">Memuat…</p></div>;
  if (!data) return null;
  const inflow = data.rataRataPemasukan;
  const outflow = inflow - data.rataRataArusBersih; // pengeluaran rata-rata
  const newInflow = inflow * (1 + dInflow / 100);
  const newOutflow = outflow * (1 + dOutflow / 100);
  const newNet = newInflow - newOutflow;
  const saldo = (m: number) => Math.round(data.saldoAwal + oneOff + newNet * m);
  const bulan6 = saldo(6);
  const minusAt = [1, 2, 3, 4, 5, 6].find((m) => saldo(m) < 0);
  return (
    <div className="card space-y-4">
      <h3 className="font-semibold">1. Simulasi Kas (6 bulan)</h3>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={`Pemasukan: ${dInflow > 0 ? '+' : ''}${dInflow}%`} hint={`Basis ${formatRupiah(inflow)}/bln`}>
          <input type="range" min={-30} max={30} step={5} value={dInflow} onChange={(e) => setDInflow(Number(e.target.value))} className="w-full" aria-label="Perubahan pemasukan persen" />
        </Field>
        <Field label={`Pengeluaran: ${dOutflow > 0 ? '+' : ''}${dOutflow}%`} hint={`Basis ${formatRupiah(outflow)}/bln`}>
          <input type="range" min={-30} max={30} step={5} value={dOutflow} onChange={(e) => setDOutflow(Number(e.target.value))} className="w-full" aria-label="Perubahan pengeluaran persen" />
        </Field>
        <Field label="Suntikan dana sekali (Rp)" hint="mis. hasil penggalangan">
          <input type="number" min={0} step={100000} value={oneOff} onChange={(e) => setOneOff(Number(e.target.value) || 0)} className="input" />
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-300 p-3 dark:border-slate-700">
          <div className="text-sm text-slate-600 dark:text-slate-400">Arus bersih baru / bulan</div>
          <div className={`text-2xl font-bold tabular-nums ${newNet < 0 ? 'text-red-700' : 'text-green-700'}`}>{formatRupiah(Math.round(newNet))}</div>
        </div>
        <div className="rounded-xl border border-slate-300 p-3 dark:border-slate-700">
          <div className="text-sm text-slate-600 dark:text-slate-400">Perkiraan saldo bulan ke-6</div>
          <div className={`text-2xl font-bold tabular-nums ${bulan6 < 0 ? 'text-red-700' : ''}`}>{formatRupiah(bulan6)}</div>
        </div>
      </div>
      {minusAt
        ? <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">⚠ Kas diperkirakan minus mulai bulan ke-{minusAt}. Kurangi pengeluaran atau tambah pemasukan.</p>
        : <p className="rounded-xl bg-green-50 p-3 text-sm text-green-800 dark:bg-green-950 dark:text-green-200">Kas tetap positif sepanjang 6 bulan pada asumsi ini.</p>}
    </div>
  );
}

function WhatIfLogistik() {
  const [diundang, setDiundang] = useState(100);
  const [rsvp, setRsvp] = useState(70); // % hadir
  const [buffer, setBuffer] = useState(15); // % cadangan
  const [biaya, setBiaya] = useState(25000); // per orang
  const hadir = Math.round(diundang * (rsvp / 100));
  const porsi = Math.ceil(hadir * (1 + buffer / 100));
  const total = porsi * biaya;
  return (
    <div className="card space-y-4">
      <h3 className="font-semibold">2. Simulasi Logistik Acara</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Jumlah diundang (KK/orang)"><input type="number" min={0} value={diundang} onChange={(e) => setDiundang(Number(e.target.value) || 0)} className="input" /></Field>
        <Field label={`Perkiraan hadir: ${rsvp}%`}><input type="range" min={10} max={100} step={5} value={rsvp} onChange={(e) => setRsvp(Number(e.target.value))} className="w-full" aria-label="Persen kehadiran" /></Field>
        <Field label={`Cadangan logistik: ${buffer}%`} hint="default 15%"><input type="range" min={0} max={50} step={5} value={buffer} onChange={(e) => setBuffer(Number(e.target.value))} className="w-full" aria-label="Persen cadangan" /></Field>
        <Field label="Biaya per orang (Rp)"><input type="number" min={0} step={1000} value={biaya} onChange={(e) => setBiaya(Number(e.target.value) || 0)} className="input" /></Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-300 p-3 dark:border-slate-700"><div className="text-sm text-slate-600 dark:text-slate-400">Perkiraan hadir</div><div className="text-2xl font-bold tabular-nums">{hadir}</div></div>
        <div className="rounded-xl border border-slate-300 p-3 dark:border-slate-700"><div className="text-sm text-slate-600 dark:text-slate-400">Porsi disiapkan (+{buffer}%)</div><div className="text-2xl font-bold tabular-nums">{porsi}</div></div>
        <div className="rounded-xl border border-slate-300 p-3 dark:border-slate-700"><div className="text-sm text-slate-600 dark:text-slate-400">Estimasi biaya</div><div className="text-2xl font-bold tabular-nums">{formatRupiah(total)}</div></div>
      </div>
    </div>
  );
}

function WhatIfAduan({ rtParam }: { rtParam: string }) {
  interface P { proyeksi: { perkiraanAduan: number }[] }
  const { data } = useQuery({ queryKey: ['dash', 'whatif-aduan', rtParam], queryFn: () => apiGet<P>(`/api/executive/sie/proyeksi-aduan${rtParam}`) });
  const baseMasuk = data?.proyeksi?.[0]?.perkiraanAduan ?? 10;
  const [masuk, setMasuk] = useState<number | null>(null);
  const [kapasitas, setKapasitas] = useState(10);
  const [backlogAwal, setBacklogAwal] = useState(0);
  const masukEff = masuk ?? baseMasuk;
  let b = backlogAwal;
  const seri = [1, 2, 3, 4, 5, 6].map((m) => { b = Math.max(0, b + masukEff - kapasitas); return { m, backlog: b }; });
  const akhir = seri[seri.length - 1]!.backlog;
  const lunasBulan = masukEff > kapasitas ? null : [1, 2, 3, 4, 5, 6].find((m) => seri[m - 1]!.backlog === 0);
  return (
    <div className="card space-y-4">
      <h3 className="font-semibold">3. Simulasi Keterlambatan Aduan</h3>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Aduan masuk / bulan" hint={`basis ${baseMasuk}`}><input type="number" min={0} value={masukEff} onChange={(e) => setMasuk(Number(e.target.value) || 0)} className="input" /></Field>
        <Field label="Kapasitas selesai / bulan"><input type="number" min={0} value={kapasitas} onChange={(e) => setKapasitas(Number(e.target.value) || 0)} className="input" /></Field>
        <Field label="Tunggakan awal"><input type="number" min={0} value={backlogAwal} onChange={(e) => setBacklogAwal(Number(e.target.value) || 0)} className="input" /></Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-300 p-3 dark:border-slate-700"><div className="text-sm text-slate-600 dark:text-slate-400">Tunggakan bulan ke-6</div><div className={`text-2xl font-bold tabular-nums ${akhir > 0 ? 'text-red-700' : 'text-green-700'}`}>{akhir}</div></div>
        <div className="rounded-xl border border-slate-300 p-3 dark:border-slate-700"><div className="text-sm text-slate-600 dark:text-slate-400">Status</div>
          <div className="text-sm font-semibold">
            {masukEff > kapasitas ? '⚠ Beban melebihi kapasitas — tunggakan menumpuk.' : lunasBulan ? `Tunggakan habis di bulan ke-${lunasBulan}.` : 'Beban seimbang dengan kapasitas.'}
          </div>
        </div>
      </div>
    </div>
  );
}

function ProyeksiKas({ rtParam }: { rtParam: string }) {
  interface P { saldoAwal: number; proyeksi: { terbaik: { bulanKe: number; saldo: number }[]; dasar: { bulanKe: number; saldo: number }[]; terburuk: { bulanKe: number; saldo: number }[] } }
  const { data, isLoading } = useQuery({ queryKey: ['dash', 'proyeksi-kas', rtParam], queryFn: () => apiGet<P>(`/api/executive/sie/proyeksi-kas${rtParam}`) });
  if (isLoading) return <p className="text-slate-600 dark:text-slate-400">Memuat…</p>;
  if (!data) return null;
  return (
    <div className="card overflow-x-auto">
      <p className="mb-2 text-slate-600 dark:text-slate-400">Saldo awal: <strong>{formatRupiah(data.saldoAwal)}</strong></p>
      <table className="w-full text-sm">
        <thead><tr className="text-left text-slate-600 dark:text-slate-400"><th className="py-2">Bulan</th><th>Terbaik</th><th>Dasar</th><th>Terburuk</th></tr></thead>
        <tbody>
          {data.proyeksi.dasar.map((_, i) => (
            <tr key={i} className="border-t border-slate-100 dark:border-slate-800">
              <td className="py-2">+{data.proyeksi.dasar[i]!.bulanKe}</td>
              <td className="text-green-700">{formatRupiah(data.proyeksi.terbaik[i]!.saldo)}</td>
              <td>{formatRupiah(data.proyeksi.dasar[i]!.saldo)}</td>
              <td className="text-red-700">{formatRupiah(data.proyeksi.terburuk[i]!.saldo)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Presensi({ rtParam }: { rtParam: string }) {
  interface R { acara: { eventId: string; judul: string; mulai: string; rsvpHadir: number; hadir: number }[] }
  const { data, isLoading } = useQuery({ queryKey: ['dash', 'presensi', rtParam], queryFn: () => apiGet<R>(`/api/executive/sie/presensi${rtParam}`) });
  if (isLoading) return <p className="text-slate-600 dark:text-slate-400">Memuat…</p>;
  if (!data || data.acara.length === 0) return <p className="text-slate-600 dark:text-slate-400">Belum ada data presensi.</p>;
  return (
    <div className="space-y-2">
      {data.acara.map((a) => (
        <div key={a.eventId} className="card flex items-center justify-between py-3">
          <div><div className="font-medium">{a.judul}</div><div className="text-sm text-slate-600 dark:text-slate-400">{new Date(a.mulai).toLocaleDateString('id-ID')}</div></div>
          <div className="text-right text-sm">Hadir <strong>{a.hadir}</strong> / RSVP {a.rsvpHadir}</div>
        </div>
      ))}
    </div>
  );
}

function Aduan({ rtParam }: { rtParam: string }) {
  interface R { kategori: { kategori: string; total: number; tepatWaktu: number; terlambat: number; ketepatan: number }[] }
  const { data, isLoading } = useQuery({ queryKey: ['dash', 'aduan', rtParam], queryFn: () => apiGet<R>(`/api/executive/sie/aduan${rtParam}`) });
  const rows = useMemo(() => data?.kategori ?? [], [data]);
  if (isLoading) return <p className="text-slate-600 dark:text-slate-400">Memuat…</p>;
  if (rows.length === 0) return <p className="text-slate-600 dark:text-slate-400">Belum ada aduan.</p>;
  return (
    <div className="space-y-2">
      {rows.map((c) => (
        <div key={c.kategori} className="card flex items-center justify-between py-3">
          <div><div className="font-medium">{c.kategori}</div><div className="text-sm text-slate-600 dark:text-slate-400">{c.total} aduan · tepat waktu {c.tepatWaktu}, telat {c.terlambat}</div></div>
          <span className={`rounded-full px-3 py-1 text-sm font-semibold ${c.ketepatan >= 0.8 ? TONE.AMAN : c.ketepatan >= 0.5 ? TONE.WASPADA : TONE.BAHAYA}`}>
            {(c.ketepatan * 100).toFixed(0)}%
          </span>
        </div>
      ))}
    </div>
  );
}
