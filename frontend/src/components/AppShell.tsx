import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { Moon, Sun, Type, LogOut } from 'lucide-react';
import { NAV_ITEMS } from '../app/nav';
import { useAuth } from '../store/auth';
import { usePrefs } from '../store/prefs';
import { logout as apiLogout } from '../lib/api';
import { navFor, mobileNavFor } from '../app/nav';
import { ROLE_LABEL } from '../lib/types';
import { NotifBell } from './NotifBell';
import type { ReactNode } from 'react';

export function AppShell({ children }: { children: ReactNode }) {
  const user = useAuth((s) => s.user)!;
  const setUser = useAuth((s) => s.setUser);
  const { dark, largeText, toggleDark, toggleLargeText } = usePrefs();
  const navigate = useNavigate();
  const items = navFor(user.role);
  const mobileItems = mobileNavFor(user.role);

  async function handleLogout() {
    await apiLogout();
    setUser(null);
    navigate('/login');
  }

  return (
    <div className="min-h-screen md:flex">
      {/* Sidebar (desktop) */}
      <aside className="hidden w-60 shrink-0 border-r border-slate-200 p-4 md:block dark:border-slate-800">
        <div className="mb-6 px-2">
          <div className="text-lg font-bold">RT Digital</div>
          <div className="text-sm text-slate-600 dark:text-slate-400">{ROLE_LABEL[user.role]}</div>
        </div>
        <nav className="space-y-1">
          {items.map((it) => (
            <NavLink
              key={it.to}
              to={it.to}
              end={it.to === '/beranda'}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-4 py-3 font-semibold ${
                  isActive ? 'bg-brand-700 text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                }`
              }
            >
              <it.icon className="h-5 w-5" aria-hidden /> {it.label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Header */}
        <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div className="font-bold md:hidden">RT Digital</div>
          <div className="hidden text-sm text-slate-600 dark:text-slate-400 md:block">
            Halo, <span className="font-semibold text-slate-700 dark:text-slate-200">{user.fullName}</span>
          </div>
          <div className="flex items-center gap-2">
            <NotifBell />
            <button className="btn-icon btn-ghost" onClick={toggleLargeText} aria-pressed={largeText} aria-label={largeText ? 'Matikan teks besar' : 'Teks besar'}>
              <Type className="h-5 w-5" aria-hidden />
            </button>
            <button className="btn-icon btn-ghost" onClick={toggleDark} aria-pressed={dark} aria-label={dark ? 'Mode terang' : 'Mode gelap'}>
              {dark ? <Sun className="h-5 w-5" aria-hidden /> : <Moon className="h-5 w-5" aria-hidden />}
            </button>
            <button className="btn-icon btn-ghost" onClick={handleLogout} aria-label="Keluar">
              <LogOut className="h-5 w-5" aria-hidden />
            </button>
          </div>
        </header>

        {/* Konten */}
        <main className="flex-1 px-4 py-6 pb-24 md:pb-6">
          <div className="mx-auto max-w-3xl">
            <Breadcrumb />
            {children}
          </div>
        </main>
      </div>

      {/* Bottom nav (mobile) */}
      <nav className="fixed inset-x-0 bottom-0 z-10 flex border-t border-slate-200 bg-white md:hidden dark:border-slate-800 dark:bg-slate-900">
        {mobileItems.map((it) => (
          <NavLink
            key={it.to}
            to={it.to}
            end={it.to === '/beranda'}
            className={({ isActive }) =>
              `flex flex-1 flex-col items-center gap-1 py-2 text-xs font-semibold ${
                isActive ? 'text-brand-700' : 'text-slate-600 dark:text-slate-400'
              }`
            }
            style={{ minHeight: 'var(--touch-min)' }}
          >
            <it.icon className="h-6 w-6" aria-hidden /> {it.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

function Breadcrumb() {
  const location = useLocation();
  if (location.pathname === '/beranda') return null;
  const item = NAV_ITEMS.find((i) => i.to === location.pathname);
  const label = item?.label ?? 'Halaman';
  return (
    <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-2 text-sm">
      <NavLink to="/beranda" className="font-semibold text-brand-700 hover:underline">← Beranda</NavLink>
      <span className="text-slate-600 dark:text-slate-400" aria-hidden>/</span>
      <span className="text-slate-600 dark:text-slate-400" aria-current="page">{label}</span>
    </nav>
  );
}
