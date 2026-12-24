import { create } from 'zustand';

type PrefKey = 'rt_dark' | 'rt_large';
const read = (k: PrefKey) => {
  try {
    return localStorage.getItem(k) === '1';
  } catch {
    return false;
  }
};
const write = (k: PrefKey, v: boolean) => {
  try {
    localStorage.setItem(k, v ? '1' : '0');
  } catch {
    /* abaikan */
  }
};

interface PrefsState {
  dark: boolean;
  largeText: boolean;
  toggleDark: () => void;
  toggleLargeText: () => void;
  apply: () => void;
}

export const usePrefs = create<PrefsState>((set, get) => ({
  dark: read('rt_dark'),
  largeText: read('rt_large'),
  toggleDark: () => {
    const dark = !get().dark;
    write('rt_dark', dark);
    set({ dark });
    get().apply();
  },
  toggleLargeText: () => {
    const largeText = !get().largeText;
    write('rt_large', largeText);
    set({ largeText });
    get().apply();
  },
  apply: () => {
    const { dark, largeText } = get();
    const el = document.documentElement;
    el.classList.toggle('dark', dark);
    el.classList.toggle('text-large', largeText);
  },
}));
