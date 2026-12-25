import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { apiGet, apiPost, apiPatch, logout as apiLogout, ApiError } from '../lib/api';
import { useAuth } from '../store/auth';
import { ROLE_LABEL } from '../lib/types';
import { ShieldCheck } from 'lucide-react';
import { Toast } from '../components/Toast';

interface Biodata {
  fullName: string;
  email: string;
  block: string | null;
  houseCode: string | null;
  nikMasked: string | null;
  phoneMasked: string | null;
}

function Row({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex justify-between gap-4 border-b border-slate-100 py-3 last:border-0 dark:border-slate-800">
      <span className="text-slate-600 dark:text-slate-400">{label}</span>
      <span className="font-semibold">{value ?? '-'}</span>
    </div>
  );
}

export function AkunPage() {
  const user = useAuth((s) => s.user)!;
  const setUser = useAuth((s) => s.setUser);
  const navigate = useNavigate();
  const { data, isLoading } = useQuery({ queryKey: ['akun'], queryFn: () => apiGet<Biodata>('/api/akun') });

  async function handleLogout() {
    await apiLogout();
    setUser(null);
    navigate('/login');
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Akun Saya</h1>
      <div className="card">
        {isLoading && <p className="text-slate-600 dark:text-slate-400">Memuat…</p>}
        {data && (
          <div>
            <Row label="Nama" value={data.fullName} />
            <Row label="Email" value={data.email} />
            <Row label="Peran" value={ROLE_LABEL[user.role]} />
            <Row label="Blok" value={data.block} />
            <Row label="Kode warga" value={data.houseCode} />
            <Row label="NIK" value={data.nikMasked} />
            <Row label="No. HP" value={data.phoneMasked} />
          </div>
        )}
      </div>

      <ChangePassword />

      {(user.role === 'KETUA_RT' || user.role === 'KETUA_RW') && <MfaSection />}

      <button className="btn btn-primary w-full sm:w-auto" onClick={handleLogout}>Keluar</button>
    </div>
  );
}

function ChangePassword() {
  const setUser = useAuth((s) => s.setUser);
  const navigate = useNavigate();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    if (next.length < 8) { setErr('Kata sandi baru minimal 8 karakter.'); return; }
    if (next !== confirm) { setErr('Konfirmasi kata sandi tidak cocok.'); return; }
    setBusy(true);
    try {
      await apiPatch('/api/akun/password', { currentPassword: current, newPassword: next });
      setToast('Kata sandi berhasil diubah. Anda akan keluar untuk masuk kembali…');
      // Semua sesi dicabut di server → keluar & arahkan ke login.
      setTimeout(async () => { await apiLogout().catch(() => {}); setUser(null); navigate('/login'); }, 1400);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Gagal mengubah kata sandi.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card space-y-4">
      {toast && <Toast message={toast} tone="success" onClose={() => setToast(null)} />}
      <h2 className="text-lg font-bold">Ganti Kata Sandi</h2>
      <p className="text-sm text-slate-600 dark:text-slate-400">
        Demi keamanan, setelah berhasil Anda akan diminta masuk kembali di semua perangkat.
      </p>
      <form className="space-y-3" onSubmit={submit}>
        <div>
          <label className="label" htmlFor="pw-lama">Kata sandi lama</label>
          <input id="pw-lama" type="password" className="input" autoComplete="current-password"
            value={current} onChange={(e) => setCurrent(e.target.value)} required />
        </div>
        <div>
          <label className="label" htmlFor="pw-baru">Kata sandi baru</label>
          <input id="pw-baru" type="password" className="input" autoComplete="new-password"
            value={next} onChange={(e) => setNext(e.target.value)} required minLength={8} />
        </div>
        <div>
          <label className="label" htmlFor="pw-konf">Ulangi kata sandi baru</label>
          <input id="pw-konf" type="password" className="input" autoComplete="new-password"
            value={confirm} onChange={(e) => setConfirm(e.target.value)} required minLength={8} />
        </div>
        {err && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-red-800 dark:bg-red-950 dark:text-red-200">{err}</p>}
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Menyimpan…' : 'Ganti Kata Sandi'}</button>
      </form>
    </div>
  );
}

function MfaSection() {
  const qc = useQueryClient();
  const status = useQuery({ queryKey: ['akun', 'mfa'], queryFn: () => apiGet<{ enabled: boolean }>('/api/akun/mfa') });
  const [secret, setSecret] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const enabled = status.data?.enabled;

  async function setup() {
    setErr(null); setBusy(true);
    try {
      const r = await apiPost<{ secret: string; otpauthUrl: string }>('/api/akun/mfa/setup', {});
      setSecret(r.secret);
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Gagal memulai penyiapan.'); }
    finally { setBusy(false); }
  }
  async function enable() {
    setErr(null); setBusy(true);
    try {
      await apiPost('/api/akun/mfa/aktifkan', { code: code.trim() });
      setSecret(null); setCode(''); setToast('MFA berhasil diaktifkan. Lain kali Anda perlu kode saat masuk.');
      qc.invalidateQueries({ queryKey: ['akun', 'mfa'] });
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Gagal mengaktifkan.'); }
    finally { setBusy(false); }
  }
  async function disable() {
    setErr(null); setBusy(true);
    try {
      await apiPost('/api/akun/mfa/nonaktifkan', { password });
      setPassword(''); setToast('MFA dinonaktifkan.');
      qc.invalidateQueries({ queryKey: ['akun', 'mfa'] });
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Gagal menonaktifkan.'); }
    finally { setBusy(false); }
  }

  return (
    <div className="card space-y-4">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-5 w-5 text-brand-700" aria-hidden />
        <h2 className="text-lg font-bold">Verifikasi Dua Langkah (MFA)</h2>
      </div>
      <p className="text-sm text-slate-600 dark:text-slate-400">
        Tambahkan lapisan keamanan: saat masuk, Anda memasukkan kode dari aplikasi authenticator (mis. Google Authenticator).
      </p>
      {toast && <Toast message={toast} onClose={() => setToast(null)} />}
      {err && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-red-800 dark:bg-red-950 dark:text-red-200">{err}</p>}

      {status.isLoading ? (
        <p className="text-slate-600 dark:text-slate-400">Memuat…</p>
      ) : enabled ? (
        <div className="space-y-3">
          <span className="inline-flex items-center gap-2 rounded-full bg-green-100 px-3 py-1 text-sm font-semibold text-green-800">MFA Aktif</span>
          <div>
            <label className="label" htmlFor="mfa-pass">Nonaktifkan — konfirmasi kata sandi</label>
            <input id="mfa-pass" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <button className="btn btn-ghost" onClick={disable} disabled={busy || !password}>Nonaktifkan MFA</button>
        </div>
      ) : secret ? (
        <div className="space-y-3">
          <p className="text-sm">1. Buka aplikasi authenticator → "Tambah" → "Masukkan kunci setup", lalu masukkan kunci ini:</p>
          <div className="rounded-xl border border-slate-300 bg-slate-50 p-3 text-center font-mono text-lg tracking-widest break-all dark:border-slate-700 dark:bg-slate-800">{secret}</div>
          <div>
            <label className="label" htmlFor="mfa-code">2. Masukkan kode 6 digit untuk mengaktifkan</label>
            <input id="mfa-code" inputMode="numeric" maxLength={6} className="input tracking-widest" placeholder="123456" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
          </div>
          <button className="btn btn-primary" onClick={enable} disabled={busy || code.length !== 6}>Aktifkan MFA</button>
        </div>
      ) : (
        <button className="btn btn-primary" onClick={setup} disabled={busy}>Siapkan MFA</button>
      )}
    </div>
  );
}
