import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Home, Wallet, FileText, MessageSquareWarning, CalendarDays, Landmark,
  Menu, X, Moon, Sun, Type, Phone, Mail, MapPin, Eye, Clock, BookOpen,
  ChevronLeft, ChevronRight, Users, Wallet2,
} from 'lucide-react';
import { usePrefs } from '../store/prefs';

const NAV_LINKS = [
  { label: 'Beranda', href: '#atas' },
  { label: 'Transparansi Kas', href: '/transparansi', route: true },
  { label: 'Kegiatan', href: '#galeri' },
  { label: 'Layanan', href: '#layanan' },
  { label: 'Kontak', href: '#kontak' },
];

export function LandingPage() {
  const { largeText, dark, toggleLargeText, toggleDark } = usePrefs();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div id="atas" className="min-h-screen bg-cream-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* 1. Top bar kontak */}
      <div className="bg-brand-900 text-cream-50">
        <div className="container-page flex flex-wrap items-center justify-between gap-2 py-2 text-xs sm:text-sm">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1"><Phone className="h-4 w-4" aria-hidden /> (021) 000-0000</span>
            <span className="inline-flex items-center gap-1"><Mail className="h-4 w-4" aria-hidden /> rw00@contoh.id</span>
            <span className="hidden items-center gap-1 sm:inline-flex"><MapPin className="h-4 w-4" aria-hidden /> Balai RW, Alamat (placeholder)</span>
          </div>
          <Link to="/transparansi" className="font-semibold text-gold-300 hover:underline">Transparansi Kas Publik →</Link>
        </div>
      </div>

      {/* Navbar */}
      <header className="sticky top-0 z-30 border-b border-brand-800 bg-brand-700 text-white">
        <div className="container-page flex items-center justify-between gap-3 py-3">
          <Link to="/" className="flex items-center gap-2 font-bold">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-gold-500 text-brand-900">RT</span>
            <span className="leading-tight">RT Digital<span className="block text-xs font-normal text-cream-100">Warga 5 RT</span></span>
          </Link>

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Menu utama">
            {NAV_LINKS.map((l) => l.route ? (
              <Link key={l.label} to={l.href} className="rounded-lg px-3 py-2 font-semibold hover:bg-brand-800">{l.label}</Link>
            ) : (
              <a key={l.label} href={l.href} className="rounded-lg px-3 py-2 font-semibold hover:bg-brand-800">{l.label}</a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <button onClick={toggleLargeText} className="btn-icon border-brand-800 bg-brand-800 text-white hover:bg-brand-900" aria-pressed={largeText} aria-label="Perbesar teks"><Type className="h-5 w-5" aria-hidden /></button>
            <button onClick={toggleDark} className="btn-icon border-brand-800 bg-brand-800 text-white hover:bg-brand-900" aria-pressed={dark} aria-label={dark ? 'Mode terang' : 'Mode gelap'}>{dark ? <Sun className="h-5 w-5" aria-hidden /> : <Moon className="h-5 w-5" aria-hidden />}</button>
            <Link to="/login" className="btn btn-gold hidden px-5 sm:inline-flex">Masuk</Link>
            <button onClick={() => setMenuOpen((o) => !o)} className="btn-icon border-brand-800 bg-brand-800 text-white lg:hidden" aria-label="Buka menu" aria-expanded={menuOpen}>{menuOpen ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}</button>
          </div>
        </div>
        {menuOpen && (
          <nav className="border-t border-brand-800 bg-brand-700 lg:hidden" aria-label="Menu seluler">
            <div className="container-page flex flex-col py-2">
              {NAV_LINKS.map((l) => l.route ? (
                <Link key={l.label} to={l.href} onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-3 font-semibold hover:bg-brand-800">{l.label}</Link>
              ) : (
                <a key={l.label} href={l.href} onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-3 font-semibold hover:bg-brand-800">{l.label}</a>
              ))}
              <Link to="/login" onClick={() => setMenuOpen(false)} className="btn btn-gold mt-2">Masuk</Link>
            </div>
          </nav>
        )}
      </header>

      {/* 2. Hero */}
      <section className="relative overflow-hidden">
        <img src="/img/hero.png" alt="Ilustrasi lingkungan warga dan kegiatan kerja bakti" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-brand-900/95 via-brand-900/70 to-brand-900/45" aria-hidden />
        <div className="container-page relative py-20 sm:py-28">
          <div className="max-w-2xl text-white">
            <span className="inline-block rounded-full bg-gold-500 px-3 py-1 text-sm font-bold text-brand-900">Satu RW · 5 RT · 300 KK</span>
            <h1 className="mt-4 text-4xl font-extrabold leading-tight sm:text-5xl">Guyub, Transparan, dan Mudah untuk Warga 5 RT</h1>
            <p className="mt-4 text-lg text-cream-100">Kelola iuran, surat, aduan, dan kegiatan RT/RW dalam satu tempat. Kas tercatat rapi dan bisa dilihat semua warga.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/login" className="btn btn-gold px-6 text-lg">Masuk / Daftar</Link>
              <Link to="/transparansi" className="btn btn-outline border-white px-6 text-lg text-white hover:bg-white/10">Lihat Kas Publik</Link>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Strip pintasan mengambang */}
      <section className="container-page relative -mt-10 sm:-mt-12">
        <div className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-lg sm:grid-cols-3 lg:grid-cols-5 dark:border-slate-700 dark:bg-slate-900">
          {[
            { label: 'Bayar Iuran', icon: Wallet, to: '/login', tint: 'text-brand-700 bg-brand-50' },
            { label: 'Ajukan Surat', icon: FileText, to: '/login', tint: 'text-blue-700 bg-blue-50' },
            { label: 'Lapor Masalah', icon: MessageSquareWarning, to: '/login', tint: 'text-orange-700 bg-orange-50' },
            { label: 'Jadwal Kegiatan', icon: CalendarDays, to: '/login', tint: 'text-violet-700 bg-violet-50' },
            { label: 'Cek Kas', icon: Landmark, to: '/transparansi', tint: 'text-brand-700 bg-gold-300/40' },
          ].map((s) => (
            <Link key={s.label} to={s.to} className="flex flex-col items-center gap-2 rounded-xl border border-slate-200 p-4 text-center font-semibold transition hover:-translate-y-0.5 hover:shadow dark:border-slate-700">
              <span className={`grid h-12 w-12 place-items-center rounded-full ${s.tint}`}><s.icon className="h-6 w-6" aria-hidden /></span>
              <span className="text-sm">{s.label}</span>
            </Link>
          ))}
        </div>
        <p className="mt-2 text-center text-xs text-slate-500 dark:text-slate-400">Pintasan bertanda akun akan mengarah ke halaman masuk.</p>
      </section>

      {/* 4. Profil + manfaat */}
      <section id="tentang" className="container-page py-16">
        <div className="grid items-center gap-8 lg:grid-cols-2">
          <img src="/img/musyawarah.png" alt="Ilustrasi musyawarah warga" className="aspect-[4/3] w-full rounded-2xl object-cover shadow-sm" />
          <div>
            <span className="text-sm font-bold uppercase tracking-wide text-brand-600">Tentang Lingkungan Kami</span>
            <h2 className="mt-1 text-3xl font-bold">Satu sistem untuk seluruh warga</h2>
            <p className="mt-3 text-slate-600 dark:text-slate-300">Melayani 5 RT dengan pencatatan keuangan yang rapi dan transparan, serta layanan warga yang cepat dan mudah diakses.</p>
            <div className="mt-6 grid grid-cols-2 gap-4">
              {[
                { n: '5', l: 'RT', icon: Home }, { n: '300', l: 'KK', icon: Users },
                { n: '4', l: 'Kantong Kas', icon: Wallet2 }, { n: '24–72', l: 'Jam target aduan', icon: Clock },
              ].map((s) => (
                <div key={s.l} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
                  <s.icon className="h-6 w-6 text-brand-600" aria-hidden />
                  <div className="mt-2 text-2xl font-extrabold tabular-nums">{s.n}</div>
                  <div className="text-sm text-slate-600 dark:text-slate-400">{s.l}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: Landmark, t: 'Kas tercatat', d: 'Setiap pemasukan & pengeluaran tercatat dan bisa diaudit.' },
            { icon: FileText, t: 'Surat lebih cepat', d: 'Ajukan surat pengantar online, terbit dengan QR keaslian.' },
            { icon: Eye, t: 'Nama bisa disembunyikan', d: 'Pelapor dapat menyembunyikan namanya dari warga lain.' },
            { icon: BookOpen, t: 'Mudah dibaca', d: 'Tampilan besar, kontras tinggi, ramah untuk semua usia.' },
          ].map((b) => (
            <div key={b.t} className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-brand-50 text-brand-700"><b.icon className="h-6 w-6" aria-hidden /></span>
              <h3 className="mt-3 font-bold">{b.t}</h3>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{b.d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 5. Kartu layanan */}
      <section id="layanan" className="bg-brand-900/5 py-16 dark:bg-slate-900/40">
        <div className="container-page">
          <div className="text-center">
            <span className="text-sm font-bold uppercase tracking-wide text-brand-600">Layanan</span>
            <h2 className="mt-1 text-3xl font-bold">Empat layanan utama</h2>
          </div>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {([
              { t: 'Iuran & Kas', d: 'Bayar iuran, unggah bukti, dan pantau kas 4 kantong.', img: 'svc-iuran' },
              { t: 'Pengumuman', d: 'Informasi penting & darurat langsung ke warga.', img: 'svc-pengumuman' },
              { t: 'Arsip Notulen', d: 'Hasil rapat tersimpan dan mudah dicari kembali.', img: 'svc-arsip' },
              { t: 'E-Surat & Cek QR', d: 'Surat pengantar digital dengan QR untuk verifikasi.', img: 'svc-esurat' },
            ] as const).map((c) => (
              <div key={c.t} className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                <img src={`/img/${c.img}.png`} alt={`Ilustrasi ${c.t}`} className="aspect-video w-full object-cover" />
                <div className="p-5">
                  <h3 className="font-bold">{c.t}</h3>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{c.d}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Galeri kegiatan */}
      <Gallery />

      {/* 7. Banner daftar */}
      <section className="bg-brand-700 py-12 text-white">
        <div className="container-page flex flex-col items-center justify-between gap-4 text-center sm:flex-row sm:text-left">
          <div>
            <h2 className="text-2xl font-bold">Warga baru? Daftar sekali saja</h2>
            <p className="mt-1 text-cream-100">Buat akun dengan Kode RT, lalu nikmati semua layanan warga.</p>
          </div>
          <Link to="/register" className="btn btn-gold px-8 text-lg">Daftar Sekarang</Link>
        </div>
      </section>

      {/* 8. Footer */}
      <Footer />
    </div>
  );
}

const GALLERY = [
  { date: '12 Jan 2026', cap: 'Kerja bakti bulanan', img: 'galeri-1' },
  { date: '28 Jan 2026', cap: 'Rapat warga RT 03', img: 'galeri-2' },
  { date: '14 Feb 2026', cap: 'Posyandu balita', img: 'galeri-3' },
  { date: '09 Mar 2026', cap: 'Lomba 17-an (persiapan)', img: 'galeri-4' },
  { date: '22 Mar 2026', cap: 'Santunan sosial', img: 'galeri-5' },
];
function Gallery() {
  const ref = useRef<HTMLDivElement>(null);
  const scroll = (dir: -1 | 1) => ref.current?.scrollBy({ left: dir * (ref.current.clientWidth * 0.8), behavior: 'smooth' });
  return (
    <section id="galeri" className="container-page py-16">
      <div className="flex items-end justify-between gap-3">
        <div>
          <span className="text-sm font-bold uppercase tracking-wide text-brand-600">Galeri</span>
          <h2 className="mt-1 text-3xl font-bold">Kegiatan warga</h2>
        </div>
        <div className="flex gap-2">
          <button onClick={() => scroll(-1)} className="btn-icon" aria-label="Geser galeri ke kiri"><ChevronLeft className="h-5 w-5" aria-hidden /></button>
          <button onClick={() => scroll(1)} className="btn-icon" aria-label="Geser galeri ke kanan"><ChevronRight className="h-5 w-5" aria-hidden /></button>
        </div>
      </div>
      <div ref={ref} className="mt-6 flex snap-x gap-4 overflow-x-auto pb-2" style={{ scrollbarWidth: 'thin' }}>
        {GALLERY.map((g) => (
          <figure key={g.cap} className="w-64 shrink-0 snap-start overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
            <img src={`/img/${g.img}.png`} alt={`Ilustrasi ${g.cap}`} className="aspect-[4/3] w-full object-cover" />
            <figcaption className="p-3">
              <div className="text-xs font-semibold text-brand-600">{g.date}</div>
              <div className="font-medium">{g.cap}</div>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

function Footer() {
  const [code, setCode] = useState('');
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function cek(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;
    setBusy(true); setResult(null);
    try {
      const res = await fetch(`/api/verifikasi-surat/${encodeURIComponent(code.trim())}`);
      if (res.ok) {
        const d = await res.json().catch(() => ({}));
        setResult({ ok: true, msg: d?.jenis ? `Surat SAH — ${d.jenis}${d.nomor ? ` · ${d.nomor}` : ''}` : 'Surat terverifikasi sah.' });
      } else {
        setResult({ ok: false, msg: 'Surat tidak ditemukan atau kode salah.' });
      }
    } catch {
      setResult({ ok: false, msg: 'Tidak dapat memeriksa saat ini.' });
    } finally { setBusy(false); }
  }
  const Col = ({ title, items }: { title: string; items: { label: string; to?: string; href?: string }[] }) => (
    <div>
      <h3 className="font-bold text-gold-300">{title}</h3>
      <ul className="mt-3 space-y-2 text-sm text-cream-100">
        {items.map((i) => <li key={i.label}>{i.to ? <Link to={i.to} className="hover:underline">{i.label}</Link> : <a href={i.href} className="hover:underline">{i.label}</a>}</li>)}
      </ul>
    </div>
  );
  return (
    <footer id="kontak" className="bg-brand-900 text-white">
      <div className="container-page grid gap-8 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <Col title="Menu" items={[{ label: 'Beranda', href: '#atas' }, { label: 'Transparansi Kas', to: '/transparansi' }, { label: 'Layanan', href: '#layanan' }, { label: 'Galeri', href: '#galeri' }]} />
        <Col title="Informasi" items={[{ label: 'Masuk', to: '/login' }, { label: 'Daftar Warga', to: '/register' }, { label: 'Kas Publik', to: '/transparansi' }]} />
        <div>
          <h3 className="font-bold text-gold-300">Kontak Pengurus</h3>
          <ul className="mt-3 space-y-2 text-sm text-cream-100">
            <li className="inline-flex items-center gap-2"><Phone className="h-4 w-4" aria-hidden /> (021) 000-0000 (placeholder)</li>
            <li className="inline-flex items-center gap-2"><Mail className="h-4 w-4" aria-hidden /> rw00@contoh.id</li>
            <li className="inline-flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4" aria-hidden /> Balai RW, Alamat (placeholder)</li>
          </ul>
        </div>
        <div>
          <h3 className="font-bold text-gold-300">Cek Keaslian Surat</h3>
          <form onSubmit={cek} className="mt-3 space-y-2">
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Masukkan kode surat" className="w-full rounded-xl border border-brand-700 bg-brand-800 px-4 py-2 text-white placeholder:text-cream-100/60" aria-label="Kode surat" />
            <button className="btn btn-gold w-full" disabled={busy}>{busy ? 'Memeriksa…' : 'Periksa'}</button>
          </form>
          {result && <p className={`mt-2 rounded-lg px-3 py-2 text-sm font-semibold ${result.ok ? 'bg-green-600' : 'bg-red-600'}`}>{result.msg}</p>}
        </div>
      </div>
      <div className="border-t border-brand-800 py-4 text-center text-sm text-cream-100">© 2026 RT Digital · Sistem Manajemen RT/RW · Data & kontak bersifat placeholder</div>
    </footer>
  );
}
