import { Component } from 'react';
import { AlertTriangle, RefreshCw, RotateCcw } from 'lucide-react';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: ''
    };
    this.handleReset = this.handleReset.bind(this);
    this.handleReload = this.handleReload.bind(this);
  }

  static getDerivedStateFromError(error) {
    const rawMessage = error && error.message ? String(error.message).trim() : '';
    const safeMessage = rawMessage
      ? rawMessage.slice(0, 300)
      : 'Ralat tidak dijangka berlaku semasa memaparkan antaramuka.';

    return {
      hasError: true,
      errorMessage: safeMessage
    };
  }

  handleReset() {
    this.setState({
      hasError: false,
      errorMessage: ''
    });

    if (typeof this.props.onReset === 'function') {
      this.props.onReset();
    }
  }

  handleReload() {
    if (typeof window !== 'undefined' && window.location) {
      window.location.reload();
    }
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <main
        role="alert"
        aria-live="assertive"
        className="min-h-dvh w-full flex items-center justify-center bg-slate-50 dark:bg-slate-900 px-4 py-12 text-slate-900 dark:text-slate-100"
      >
        <section className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-6 sm:p-8 shadow-sm text-center space-y-5 animate-fade-in">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400">
            <AlertTriangle className="h-7 w-7" aria-hidden="true" />
          </div>

          <div className="space-y-2">
            <h1 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
              Ralat Paparan Aplikasi
            </h1>
            <p className="text-sm font-medium text-slate-600 dark:text-slate-300 leading-relaxed">
              Antaramuka menghadapi gangguan sementara. Anda boleh mencuba semula paparan atau memuat semula halaman.
            </p>
          </div>

          {this.state.errorMessage ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 px-4 py-3 text-left">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                Butiran Ringkas
              </p>
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 break-words">
                {this.state.errorMessage}
              </p>
            </div>
          ) : null}

          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-1">
            <button
              type="button"
              onClick={this.handleReset}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 px-5 py-2.5 text-sm font-bold text-slate-700 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-600 transition-colors cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Cuba Semula</span>
            </button>

            <button
              type="button"
              onClick={this.handleReload}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-colors cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Muat Semula Halaman</span>
            </button>
          </div>
        </section>
      </main>
    );
  }
}

export default ErrorBoundary;