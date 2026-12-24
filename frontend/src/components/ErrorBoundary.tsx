import { Component, type ReactNode } from 'react';
import { reportClientError } from '../lib/errorMonitor';

interface Props { children: ReactNode }
interface State { hasError: boolean }

/** Menangkap error render React, menampilkan pesan ramah, dan melaporkannya. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    reportClientError(error.message, { source: 'react', stack: error.stack });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto mt-16 max-w-md px-4 text-center">
          <div className="card space-y-4">
            <h1 className="text-xl font-bold">Terjadi gangguan pada halaman</h1>
            <p className="text-slate-600 dark:text-slate-400">Maaf, ada yang tidak berjalan semestinya. Coba muat ulang halaman ini.</p>
            <button className="btn btn-primary w-full" onClick={() => location.reload()}>Muat Ulang</button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
