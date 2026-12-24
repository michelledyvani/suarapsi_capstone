import { createBrowserRouter, Navigate } from 'react-router-dom';
import { Protected } from '../components/Protected';
import { LandingPage } from '../pages/LandingPage';
import { RegisterPage } from '../pages/RegisterPage';
import { LoginPage } from '../pages/LoginPage';
import { BerandaPage } from '../pages/BerandaPage';
import { IuranPage } from '../pages/IuranPage';
import { AdminWargaPage } from '../pages/AdminWargaPage';
import { AdminKeuanganPage } from '../pages/AdminKeuanganPage';
import { DashboardPage } from '../pages/DashboardPage';
import { PengumumanPage } from '../pages/PengumumanPage';
import { KegiatanPage } from '../pages/KegiatanPage';
import { LaporPage } from '../pages/LaporPage';
import { SuratPage } from '../pages/SuratPage';
import { ArsipPage } from '../pages/ArsipPage';
import { TransparansiPage } from '../pages/TransparansiPage';
import { AkunPage } from '../pages/AkunPage';

export const router = createBrowserRouter([
  // Halaman publik
  { path: '/', element: <LandingPage /> },
  { path: '/login', element: <LoginPage /> },
  { path: '/register', element: <RegisterPage /> },
  { path: '/transparansi', element: <TransparansiPage /> },
  // Aplikasi (perlu login)
  {
    element: <Protected />,
    children: [
      { path: '/beranda', element: <BerandaPage /> },
      { path: '/iuran', element: <IuranPage /> },
      { path: '/admin/warga', element: <AdminWargaPage /> },
      { path: '/admin/keuangan', element: <AdminKeuanganPage /> },
      { path: '/executive', element: <DashboardPage /> },
      { path: '/executive/sie', element: <DashboardPage /> },
      { path: '/pengumuman', element: <PengumumanPage /> },
      { path: '/kegiatan', element: <KegiatanPage /> },
      { path: '/lapor', element: <LaporPage /> },
      { path: '/surat', element: <SuratPage /> },
      { path: '/arsip-rapat', element: <ArsipPage /> },
      { path: '/akun', element: <AkunPage /> },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]);
