import { createBrowserRouter, Navigate } from 'react-router-dom';
import { Suspense, lazy, type ComponentType, type ReactElement } from 'react';
import { Protected } from '../components/Protected';

// Code splitting: tiap halaman dimuat terpisah (lazy) agar bundle awal kecil & cepat di HP.
type Mod = Record<string, ComponentType>;
const lz = (loader: () => Promise<Mod>, name: string) =>
  lazy(() => loader().then((m) => ({ default: m[name]! })));

const LandingPage = lz(() => import('../pages/LandingPage'), 'LandingPage');
const LoginPage = lz(() => import('../pages/LoginPage'), 'LoginPage');
const RegisterPage = lz(() => import('../pages/RegisterPage'), 'RegisterPage');
const TransparansiPage = lz(() => import('../pages/TransparansiPage'), 'TransparansiPage');
const BerandaPage = lz(() => import('../pages/BerandaPage'), 'BerandaPage');
const IuranPage = lz(() => import('../pages/IuranPage'), 'IuranPage');
const AdminWargaPage = lz(() => import('../pages/AdminWargaPage'), 'AdminWargaPage');
const AdminKeuanganPage = lz(() => import('../pages/AdminKeuanganPage'), 'AdminKeuanganPage');
const DashboardPage = lz(() => import('../pages/DashboardPage'), 'DashboardPage');
const AuditLogsPage = lz(() => import('../pages/AuditLogsPage'), 'AuditLogsPage');
const PengumumanPage = lz(() => import('../pages/PengumumanPage'), 'PengumumanPage');
const KegiatanPage = lz(() => import('../pages/KegiatanPage'), 'KegiatanPage');
const LaporPage = lz(() => import('../pages/LaporPage'), 'LaporPage');
const SuratPage = lz(() => import('../pages/SuratPage'), 'SuratPage');
const ArsipPage = lz(() => import('../pages/ArsipPage'), 'ArsipPage');
const AkunPage = lz(() => import('../pages/AkunPage'), 'AkunPage');

function PageFallback() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center" role="status" aria-live="polite">
      <span className="text-slate-500 dark:text-slate-400">Memuat…</span>
    </div>
  );
}
const s = (el: ReactElement) => <Suspense fallback={<PageFallback />}>{el}</Suspense>;

export const router = createBrowserRouter([
  // Halaman publik
  { path: '/', element: s(<LandingPage />) },
  { path: '/login', element: s(<LoginPage />) },
  { path: '/register', element: s(<RegisterPage />) },
  { path: '/transparansi', element: s(<TransparansiPage />) },
  // Aplikasi (perlu login)
  {
    element: <Protected />,
    children: [
      { path: '/beranda', element: s(<BerandaPage />) },
      { path: '/iuran', element: s(<IuranPage />) },
      { path: '/admin/warga', element: s(<AdminWargaPage />) },
      { path: '/admin/keuangan', element: s(<AdminKeuanganPage />) },
      { path: '/admin/audit-logs', element: s(<AuditLogsPage />) },
      { path: '/executive', element: s(<DashboardPage />) },
      { path: '/executive/sie', element: s(<DashboardPage />) },
      { path: '/pengumuman', element: s(<PengumumanPage />) },
      { path: '/kegiatan', element: s(<KegiatanPage />) },
      { path: '/lapor', element: s(<LaporPage />) },
      { path: '/surat', element: s(<SuratPage />) },
      { path: '/arsip-rapat', element: s(<ArsipPage />) },
      { path: '/akun', element: s(<AkunPage />) },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]);
