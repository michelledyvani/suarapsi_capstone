import {
  Home, Wallet, User, UserCheck, Landmark, BarChart3,
  Megaphone, CalendarDays, MessageSquareWarning, FileText, Archive, ShieldCheck, Coins, type LucideIcon,
} from 'lucide-react';
import type { Role } from '../lib/types';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  roles: Role[];
}

// Urutan penting: 4 pertama per peran dipakai sebagai bottom-nav mobile (+ Akun).
export const NAV_ITEMS: NavItem[] = [
  { to: '/beranda', label: 'Beranda', icon: Home, roles: ['WARGA', 'PENGURUS', 'KETUA_RT', 'KETUA_RW'] },
  // Fitur warga-personal: hanya untuk WARGA (Ketua/Pengurus mengelola, bukan bayar/ajukan sendiri).
  { to: '/iuran', label: 'Iuran', icon: Wallet, roles: ['WARGA'] },
  { to: '/surat', label: 'Surat', icon: FileText, roles: ['WARGA'] },
  // Pengelolaan (admin RT): keuangan, warga, aduan.
  { to: '/admin/keuangan', label: 'Keuangan', icon: Landmark, roles: ['PENGURUS', 'KETUA_RT'] },
  { to: '/admin/warga', label: 'Warga', icon: UserCheck, roles: ['KETUA_RT'] },
  { to: '/lapor', label: 'Aduan', icon: MessageSquareWarning, roles: ['WARGA', 'PENGURUS', 'KETUA_RT'] },
  { to: '/executive/sie', label: 'Dashboard', icon: BarChart3, roles: ['KETUA_RT', 'KETUA_RW'] },
  { to: '/transparansi', label: 'Transparansi', icon: Coins, roles: ['KETUA_RW'] },
  { to: '/admin/audit-logs', label: 'Log Audit', icon: ShieldCheck, roles: ['KETUA_RT', 'KETUA_RW'] },
  { to: '/pengumuman', label: 'Pengumuman', icon: Megaphone, roles: ['WARGA', 'PENGURUS', 'KETUA_RT', 'KETUA_RW'] },
  { to: '/kegiatan', label: 'Kegiatan', icon: CalendarDays, roles: ['WARGA', 'PENGURUS', 'KETUA_RT', 'KETUA_RW'] },
  { to: '/arsip-rapat', label: 'Arsip Rapat', icon: Archive, roles: ['WARGA', 'PENGURUS', 'KETUA_RT', 'KETUA_RW'] },
  { to: '/akun', label: 'Akun', icon: User, roles: ['WARGA', 'PENGURUS', 'KETUA_RT', 'KETUA_RW'] },
];

export function navFor(role: Role): NavItem[] {
  return NAV_ITEMS.filter((i) => i.roles.includes(role));
}

const AKUN = NAV_ITEMS[NAV_ITEMS.length - 1]!;

/** Bottom-nav mobile: 4 menu utama + Akun (maks 5, sesuai pedoman). */
export function mobileNavFor(role: Role): NavItem[] {
  const items = navFor(role).filter((i) => i.to !== '/akun').slice(0, 4);
  return [...items, AKUN];
}
