import { create } from 'zustand';
import type { User } from '../lib/types';

interface AuthState {
  user: User | null;
  ready: boolean; // true setelah bootstrap selesai
  setUser: (u: User | null) => void;
  setReady: (r: boolean) => void;
}

export const useAuth = create<AuthState>((set) => ({
  user: null,
  ready: false,
  setUser: (user) => set({ user }),
  setReady: (ready) => set({ ready }),
}));
