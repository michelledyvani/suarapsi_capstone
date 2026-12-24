import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router-dom';
import { router } from './app/routes';
import { bootstrap } from './lib/api';
import { useAuth } from './store/auth';
import { usePrefs } from './store/prefs';
import { ErrorBoundary } from './components/ErrorBoundary';
import { installErrorMonitor } from './lib/errorMonitor';
import './index.css';

// Terapkan preferensi tampilan (gelap / teks besar) sedini mungkin.
usePrefs.getState().apply();

// Pemantauan error sisi klien.
installErrorMonitor();

// Daftarkan service worker (PWA) — hanya di produksi agar tak ganggu dev HMR.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});

// Pulihkan sesi dari cookie refresh, lalu tandai aplikasi siap.
void bootstrap().then((u) => {
  useAuth.getState().setUser(u);
  useAuth.getState().setReady(true);
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </ErrorBoundary>
  </React.StrictMode>,
);
