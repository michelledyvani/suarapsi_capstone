import { useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, AlertTriangle } from 'lucide-react';
import { apiGet, apiBlob } from '../lib/api';
import { useAuth } from '../store/auth';
import { formatRupiah } from '../lib/format';

type Tab = 'kpi' | 'bsc' | 'benchmark' | 'whatif' | 'proyeksi' | 'presensi' | 'aduan';
type Label = 'AMAN' | 'WASPADA' | 'BAHAYA';
interface Kpi { key: string; title: string; display: string; value: number; label: Label; formula: string; perspective: string }
interface PerRt { rtId: string; rtNumber: number; kpis: { key: string; label: Label; display: string; value: number }[] }
interface Overview {
  scope: 'RT' | 'RW';
  kpis: Kpi[];
  rwAverage?: Kpi[];
  ringkasan: { kas: Record<string, number> };
  perRt?: PerRt[];
}
const BSC_ORDER = ['Keuangan', 'Layanan Warga', 'Proses Internal', 'Partisipasi & Transparansi'] as const;
const TONE: Record<string, string> = { AMAN: 'bg-green-100 text-green-800', WASPADA: 'bg-amber-100 text-amber-800', BAHAYA: 'bg-red-100 text-red-800' };
const BAR_TONE: Record<string, string> = { AMAN: 'bg-green-500', WASPADA: 'bg-amber-500', BAHAYA: 'bg-red-500' };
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

      {/* Management by Exception: muncul otomatis saat ada KPI BAHAYA */}
      {overview.data && <ManagementException kpis={overview.data.kpis} />}

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
        {([['kpi', 'KPI'], ['bsc', 'Balanced Scorecard'], ['benchmark', 'Benchmarking'], ['whatif', 'What-if'], ['proyeksi', 'Proyeksi Kas'], ['presensi', 'Presensi'], ['aduan', 'Aduan']] as [Tab, string][]).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} aria-pressed={tab === k}
            className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${tab === k ? 'border-brand-700 bg-brand-700 text-white shadow-sm' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'}`}>{l}</button>
        ))}
      </div>

      {tab === 'kpi' && (
        <div className="space-y-4">
          {overview.isLoading && <p className="text-slate-600 dark:text-slate-400">Memuat…</p>}
          {overview.data && <Ringkasan data={overview.data} />}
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

      {tab === 'bsc' && overview.data && <BalancedScorecard kpis={overview.data.kpis} />}
      {tab === 'benchmark' && overview.data && (
        <Benchmarking scope={overview.data.scope} kpis={overview.data.kpis} rwAverage={overview.data.rwAverage} perRt={overview.data.perRt} />
      )}
      {tab === 'whatif' && <WhatIf rtParam={rtParam} />}
      {tab === 'proyeksi' && <ProyeksiKas rtParam={rtParam} />}
      {tab === 'presensi' && <Presensi rtParam={rtParam} />}
      {tab === 'aduan' && <Aduan rtParam={rtParam} />}
    </div>
  );
}

// Band ringkasan dashboard: tile headline + grafik saldo + kesehatan KPI (tanpa library grafik).
function Ringkasan({ data }: { data: Overview }) {
  const byKey: Record<string, Kpi> = Object.fromEntries(data.kpis.map((k) => [k.key, k]));
  const kas = data.ringkasan.kas;
  const pockets = Object.entries(kas).filter(([k]) => k !== 'total');
  const maxKas = Math.max(1, ...pockets.map(([, v]) => v));
  const health: Record<Label, number> = { AMAN: 0, WASPADA: 0, BAHAYA: 0 };
  for (const k of data.kpis) health[k.label] = (health[k.label] ?? 0) + 1;

  const tiles: { label: string; value: string; tone?: Label }[] = [
    { label: 'Total Saldo Kas', value: formatRupiah(kas.total ?? pockets.reduce((a, [, v]) => a + v, 0)) },
    { label: byKey.tingkat_penagihan?.title ?? 'Tingkat Penagihan', value: byKey.tingkat_penagihan?.display ?? '—', tone: byKey.tingkat_penagihan?.label },
    { label: byKey.rasio_tunggakan?.title ?? 'Rasio Tunggakan', value: byKey.rasio_tunggakan?.display ?? '—', tone: byKey.rasio_tunggakan?.label },
    { label: byKey.antrean_verifikasi?.title ?? 'Antrean Verifikasi', value: byKey.antrean_verifikasi?.display ?? '—', tone: byKey.antrean_verifikasi?.label },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="card">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.label}</div>
            <div className="mt-1 text-2xl font-bold tabular-nums">{t.value}</div>
            {t.tone && <span className={`mt-2 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${TONE[t.tone]}`}>{t.tone}</span>}
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card">
          <h3 className="mb-3 font-semibold">Saldo per Kantong Kas</h3>
          <div className="space-y-2">
            {pockets.map(([k, v]) => (
              <div key={k}>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-600 dark:text-slate-400">{POCKET_LABEL[k] ?? k}</span>
                  <span className="font-semibold tabular-nums">{formatRupiah(v)}</span>
                </div>
                <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div className="h-full rounded-full bg-brand-600" style={{ width: `${Math.max(2, (v / maxKas) * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <h3 className="mb-3 font-semibold">Kesehatan KPI</h3>
          <div className="grid grid-cols-3 gap-2 text-center">
            {(['AMAN', 'WASPADA', 'BAHAYA'] as Label[]).map((lab) => (
              <div key={lab} className={`rounded-xl px-2 py-4 ${TONE[lab]}`}>
                <div className="text-3xl font-bold tabular-nums">{health[lab]}</div>
                <div className="text-xs font-semibold">{lab}</div>
              </div>
            ))}
          </div>
          <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            {(['AMAN', 'WASPADA', 'BAHAYA'] as Label[]).map((lab) =>
              health[lab] > 0 ? <div key={lab} className={BAR_TONE[lab]} style={{ width: `${(health[lab] / data.kpis.length) * 100}%` }} /> : null,
            )}
          </div>
        </div>
      </div>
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

// ---- Pengayaan SIE: Management by Exception, Balanced Scorecard, Peer Benchmarking ----
const ACTION: Record<string, string> = {
  tingkat_penagihan: 'Kirim pengingat & tagih ulang tunggakan.',
  rasio_tunggakan: 'Prioritaskan penagihan warga menunggak.',
  likuiditas_kas: 'Tahan pengeluaran non-esensial.',
  dana_darurat: 'Alokasikan dana ke kantong Darurat.',
  antrean_verifikasi: 'Verifikasi bukti bayar yang menumpuk.',
  arus_kas_bersih: 'Tinjau pengeluaran bulan ini.',
  ketepatan_bayar: 'Dorong pembayaran tepat waktu.',
  beban_per_kk: 'Evaluasi beban operasional per KK.',
  saldo_per_kk: 'Tingkatkan saldo kas RT.',
};

function ManagementException({ kpis }: { kpis: Kpi[] }) {
  const danger = kpis.filter((k) => k.label === 'BAHAYA');
  const warn = kpis.filter((k) => k.label === 'WASPADA');
  if (danger.length === 0 && warn.length === 0) {
    return (
      <div className="card flex items-center gap-2 border-l-4 border-l-emerald-500">
        <span className="font-semibold text-emerald-700 dark:text-emerald-400">✓ Semua indikator dalam batas aman.</span>
      </div>
    );
  }
  return (
    <div className="card space-y-2 border-l-4 border-l-red-500">
      <h3 className="flex items-center gap-2 font-bold text-red-700 dark:text-red-400">
        <AlertTriangle className="h-5 w-5" aria-hidden /> Perlu Tindakan Segera
      </h3>
      <ul className="space-y-1.5 text-sm">
        {danger.map((k) => (
          <li key={k.key}>
            <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800">BAHAYA</span>{' '}
            <strong>{k.title}</strong> — {k.display}. {ACTION[k.key] ?? 'Tindak lanjuti segera.'}
          </li>
        ))}
        {warn.map((k) => (
          <li key={k.key} className="text-slate-600 dark:text-slate-300">
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">WASPADA</span>{' '}
            <strong>{k.title}</strong> — {k.display}.
          </li>
        ))}
      </ul>
    </div>
  );
}

function BalancedScorecard({ kpis }: { kpis: Kpi[] }) {
  return (
    <div className="space-y-5">
      <p className="text-sm text-slate-600 dark:text-slate-400">KPI dikelompokkan ke 4 perspektif Balanced Scorecard.</p>
      {BSC_ORDER.map((persp) => {
        const group = kpis.filter((k) => k.perspective === persp);
        if (group.length === 0) return null;
        return (
          <div key={persp}>
            <h3 className="mb-2 font-semibold">{persp}</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {group.map((k) => (
                <div key={k.key} className="card">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{k.title}</span>
                    <span className={`rounded-full px-3 py-1 text-sm font-semibold ${TONE[k.label]}`}>{k.label}</span>
                  </div>
                  <div className="mt-1 text-2xl font-bold tabular-nums">{k.display}</div>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Benchmarking({ scope, kpis, rwAverage, perRt }: { scope: 'RT' | 'RW'; kpis: Kpi[]; rwAverage?: Kpi[]; perRt?: PerRt[] }) {
  const avgByKey: Record<string, Kpi> = Object.fromEntries((rwAverage ?? []).map((k) => [k.key, k]));
  if (scope === 'RW' && perRt && perRt.length > 0) {
    return (
      <div className="space-y-2">
        <p className="text-sm text-slate-600 dark:text-slate-400">Perbandingan tiap RT terhadap rata-rata RW.</p>
        <div className="card overflow-x-auto p-0">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left dark:border-slate-700">
                <th className="p-3">KPI</th>
                {perRt.map((r) => <th key={r.rtId} className="p-3 whitespace-nowrap">RT {String(r.rtNumber).padStart(2, '0')}</th>)}
                <th className="p-3 whitespace-nowrap">Rata-rata RW</th>
              </tr>
            </thead>
            <tbody>
              {kpis.map((k) => (
                <tr key={k.key} className="border-b border-slate-100 dark:border-slate-800">
                  <td className="p-3 font-medium">{k.title}</td>
                  {perRt.map((r) => {
                    const cell = r.kpis.find((x) => x.key === k.key);
                    return (
                      <td key={r.rtId} className="p-3">
                        <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${cell ? TONE[cell.label] : ''}`}>{cell?.display ?? '—'}</span>
                      </td>
                    );
                  })}
                  <td className="p-3 font-semibold tabular-nums">{avgByKey[k.key]?.display ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }
  // KETUA_RT: posisi RT sendiri vs rata-rata RW
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-600 dark:text-slate-400">Posisi RT Anda dibanding rata-rata seluruh RW.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {kpis.map((k) => (
          <div key={k.key} className="card">
            <div className="flex items-center justify-between">
              <span className="font-semibold">{k.title}</span>
              <span className={`rounded-full px-3 py-1 text-sm font-semibold ${TONE[k.label]}`}>{k.label}</span>
            </div>
            <div className="mt-2 flex items-end justify-between">
              <div>
                <div className="text-2xl font-bold tabular-nums">{k.display}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">RT Anda</div>
              </div>
              <div className="text-right">
                <div className="text-lg font-semibold tabular-nums text-slate-500 dark:text-slate-400">{avgByKey[k.key]?.display ?? '—'}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Rata-rata RW</div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
