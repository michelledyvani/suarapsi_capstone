import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { login, ApiError } from '../lib/api';
import { useAuth } from '../store/auth';

export function LoginPage() {
  const { user, ready, setUser } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [mfaStep, setMfaStep] = useState(false); // tampilkan input kode saat MFA diperlukan
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (ready && user) return <Navigate to="/beranda" replace />;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const u = await login(email.trim(), password, mfaStep ? code.trim() : undefined);
      setUser(u);
      navigate('/beranda', { replace: true });
    } catch (err) {
      if (err instanceof ApiError && (err.code === 'MFA_DIPERLUKAN' || err.code === 'MFA_SALAH')) {
        setMfaStep(true);
        setError(err.code === 'MFA_SALAH' ? err.message : null);
      } else {
        setError(err instanceof ApiError ? err.message : 'Tidak dapat masuk. Coba lagi.');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold">Masuk</h1>
          <p className="mt-1 text-slate-600 dark:text-slate-400">Sistem Manajemen RT Digital</p>
        </div>
        <form onSubmit={onSubmit} className="card space-y-4">
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input id="email" type="email" autoComplete="username" className="input" value={email}
              onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div>
            <label className="label" htmlFor="password">Kata sandi</label>
            <input id="password" type="password" autoComplete="current-password" className="input" value={password}
              onChange={(e) => setPassword(e.target.value)} required />
          </div>
          {mfaStep && (
            <div>
              <label className="label" htmlFor="code">Kode verifikasi (6 digit)</label>
              <input id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="input tracking-widest"
                placeholder="123456" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} required autoFocus />
              <span className="mt-1 block text-xs text-slate-600 dark:text-slate-400">Buka aplikasi authenticator Anda (mis. Google Authenticator) dan masukkan kodenya.</span>
            </div>
          )}
          {error && (
            <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-red-800 dark:bg-red-950 dark:text-red-200">{error}</p>
          )}
          <button type="submit" className="btn btn-primary w-full" disabled={loading}>
            {loading ? 'Memproses…' : mfaStep ? 'Verifikasi & Masuk' : 'Masuk'}
          </button>
        </form>
        <p className="mt-4 text-center text-sm text-slate-600 dark:text-slate-400">
          Akun demo: <code>ketua@rt.id</code> / <code>warga@rt.id</code>
        </p>
        <p className="mt-2 text-center text-sm">
          <a href="/transparansi" className="font-semibold text-brand-700">Lihat transparansi keuangan RW →</a>
        </p>
      </div>
    </div>
  );
}
