import { X } from 'lucide-react';

/** Notifikasi yang menetap sampai ditutup pengguna (tidak hilang otomatis). */
export function Toast({ message, onClose, tone = 'success' }: { message: string; onClose: () => void; tone?: 'success' | 'info' }) {
  const cls =
    tone === 'info'
      ? 'border-blue-300 bg-blue-50 text-blue-900 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-100'
      : 'border-green-300 bg-green-50 text-green-900 dark:border-green-800 dark:bg-green-950 dark:text-green-100';
  return (
    <div role="status" aria-live="polite" className={`mb-4 flex items-start justify-between gap-3 rounded-xl border p-3 text-sm ${cls}`}>
      <span className="flex-1">{message}</span>
      <button type="button" onClick={onClose} className="btn-icon shrink-0" aria-label="Tutup notifikasi">
        <X className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}
