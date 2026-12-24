import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiPost, ApiError } from '../lib/api';
import { CheckCircle2 } from 'lucide-react';

export function RegisterPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ rtJoinCode: '', fullName: '', email: '', password: '', nik: '', kk: '', phone: '' });
  const [agree, setAgree] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const digitsOnly = (k: 'nik' | 'kk' | 'phone') => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value.replace(/\D/g, '') }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    if (!agree) { setErr('Mohon setujui pernyataan privasi terlebih dahulu.'); return; }
    if (form.nik.length !== 16) { setErr('NIK harus 16 digit.'); return; }
    if (form.kk.length !== 16) { setErr('Nomor KK harus 16 digit.'); return; }
    if (!/^08\d{8,13}$/.test(form.phone)) { setErr('Nomor HP harus diawali 08 dan 10–15 digit.'); return; }
    if (form.password.length < 8) { setErr('Kata sandi minimal 8 karakter.'); return; }
    setLoading(true);
    try {
      await apiPost('/api/auth/register', { ...form, agreePrivacy: true });
      setDone(true);
    } catch (e2) {
      setErr(e2 instanceof ApiError ? e2.message : 'Pendaftaran gagal. Periksa kembali isian Anda.');
    } finally { setLoading(false); }
  }

  if (done) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream-50 px-4 dark:bg-slate-950">
        <div className="card max-w-md space-y-4 text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-brand-600" aria-hidden />
          <h1 className="text-2xl font-bold">Pendaftaran Terkirim</h1>
          <p className="text-slate-600 dark:text-slate-300">Akun Anda menunggu persetujuan Ketua RT. Anda akan bisa masuk setelah disetujui.</p>
          <button className="btn btn-primary w-full" onClick={() => navigate('/login')}>Ke Halaman Masuk</button>
          <Link to="/" className="block text-sm font-semibold text-brand-700">← Kembali ke beranda</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-cream-50 py-10 dark:bg-slate-950">
      <div className="container-page max-w-xl">
        <div className="mb-6 text-center">
          <h1 className="text-3xl font-bold">Daftar Warga</h1>
          <p className="mt-1 text-slate-600 dark:text-slate-400">Isi data Anda. Pendaftaran disetujui oleh Ketua RT.</p>
        </div>
        <form onSubmit={submit} className="card space-y-4">
          <div>
            <label className="label" htmlFor="rt">Kode RT</label>
            <input id="rt" className="input" value={form.rtJoinCode} onChange={set('rtJoinCode')} placeholder="mis. RT-01" required />
            <span className="mt-1 block text-xs text-slate-600 dark:text-slate-400">Minta kode ini kepada pengurus RT Anda.</span>
          </div>
          <div>
            <label className="label" htmlFor="nama">Nama lengkap</label>
            <input id="nama" className="input" value={form.fullName} onChange={set('fullName')} required />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="email">Email</label>
              <input id="email" type="email" autoComplete="email" className="input" value={form.email} onChange={set('email')} required />
            </div>
            <div>
              <label className="label" htmlFor="hp">Nomor HP</label>
              <input id="hp" inputMode="numeric" className="input" value={form.phone} onChange={digitsOnly('phone')} placeholder="08xxxxxxxxxx" required />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="nik">NIK (16 digit)</label>
              <input id="nik" inputMode="numeric" maxLength={16} className="input" value={form.nik} onChange={digitsOnly('nik')} required />
            </div>
            <div>
              <label className="label" htmlFor="kk">Nomor KK (16 digit)</label>
              <input id="kk" inputMode="numeric" maxLength={16} className="input" value={form.kk} onChange={digitsOnly('kk')} required />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="pass">Kata sandi (min. 8 karakter)</label>
            <input id="pass" type="password" autoComplete="new-password" className="input" value={form.password} onChange={set('password')} required />
          </div>
          <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 h-5 w-5" />
            <span className="text-sm">Saya menyetujui data pribadi saya (NIK, KK, HP) disimpan secara aman dan terenkripsi untuk keperluan administrasi RT/RW.</span>
          </label>
          {err && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-red-800 dark:bg-red-950 dark:text-red-200">{err}</p>}
          <button type="submit" className="btn btn-primary w-full" disabled={loading}>{loading ? 'Mengirim…' : 'Daftar'}</button>
          <p className="text-center text-sm">Sudah punya akun? <Link to="/login" className="font-semibold text-brand-700">Masuk</Link></p>
        </form>
        <p className="mt-4 text-center"><Link to="/" className="text-sm font-semibold text-brand-700">← Kembali ke beranda</Link></p>
      </div>
    </div>
  );
}
