import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../store/auth';
import { AppShell } from './AppShell';

export function Protected() {
  const { user, ready } = useAuth();
  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center text-slate-600 dark:text-slate-400">Memuat…</div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}
