import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  X
} from 'lucide-react';

const DEFAULT_DURATION_MS = 3500;
const MAX_VISIBLE_TOASTS = 4;

const ToastContext = createContext(null);

const TOAST_STYLES = Object.freeze({
  info: {
    container: 'bg-slate-800 text-white border-slate-700 dark:bg-slate-700 dark:border-slate-600 dark:text-slate-50',
    Icon: Info
  },
  success: {
    container: 'bg-emerald-700 text-white border-emerald-600 dark:bg-emerald-900 dark:border-emerald-700 dark:text-emerald-50',
    Icon: CheckCircle2
  },
  warning: {
    container: 'bg-amber-700 text-white border-amber-600 dark:bg-amber-900 dark:border-amber-700 dark:text-amber-50',
    Icon: AlertTriangle
  },
  error: {
    container: 'bg-rose-700 text-white border-rose-600 dark:bg-rose-900 dark:border-rose-700 dark:text-rose-50',
    Icon: AlertCircle
  }
});

function normalizeToastType(type) {
  const key = String(type || 'info').toLowerCase().trim();
  if (key === 'success' || key === 'warning' || key === 'error') {
    return key;
  }
  return 'info';
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());
  const nextIdRef = useRef(1);

  const clearTimer = useCallback((id) => {
    const timerId = timersRef.current.get(id);
    if (timerId !== undefined) {
      window.clearTimeout(timerId);
      timersRef.current.delete(id);
    }
  }, []);

  const dismissToast = useCallback((id) => {
    clearTimer(id);
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, [clearTimer]);

  const clearToasts = useCallback(() => {
    timersRef.current.forEach((timerId) => {
      window.clearTimeout(timerId);
    });
    timersRef.current.clear();
    setToasts([]);
  }, []);

  const showToast = useCallback((message, type = 'info', durationMs = DEFAULT_DURATION_MS) => {
    const safeMessage = message === null || message === undefined ? '' : String(message).trim();
    if (!safeMessage) {
      return null;
    }

    const resolvedType = normalizeToastType(type);
    const id = nextIdRef.current;
    nextIdRef.current += 1;

    setToasts((prev) => {
      const nextList = [...prev, { id, message: safeMessage, type: resolvedType }];
      if (nextList.length <= MAX_VISIBLE_TOASTS) {
        return nextList;
      }
      const overflowCount = nextList.length - MAX_VISIBLE_TOASTS;
      const dropped = nextList.slice(0, overflowCount);
      dropped.forEach((item) => clearTimer(item.id));
      return nextList.slice(overflowCount);
    });

    const effectiveDuration = typeof durationMs === 'number' && Number.isFinite(durationMs)
      ? durationMs
      : DEFAULT_DURATION_MS;

    if (effectiveDuration > 0 && typeof window !== 'undefined') {
      const timerId = window.setTimeout(() => {
        dismissToast(id);
      }, effectiveDuration);
      timersRef.current.set(id, timerId);
    }

    return id;
  }, [clearTimer, dismissToast]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timerId) => {
        window.clearTimeout(timerId);
      });
      timers.clear();
    };
  }, []);

  const contextValue = useMemo(() => ({
    showToast,
    dismissToast,
    clearToasts
  }), [showToast, dismissToast, clearToasts]);

  return (
    <ToastContext.Provider value={contextValue}>
      {children}
      <div
        aria-label="Notifikasi sistem"
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed bottom-4 left-4 right-4 z-[120] flex flex-col gap-2.5 sm:bottom-5 sm:left-auto sm:right-5 sm:w-full sm:max-w-sm"
      >
        {toasts.map((toast) => {
          const config = TOAST_STYLES[toast.type] || TOAST_STYLES.info;
          const IconComponent = config.Icon;

          return (
            <div
              key={toast.id}
              role={toast.type === 'error' ? 'alert' : 'status'}
              className={`pointer-events-auto flex items-center gap-3 rounded-xl border px-4 py-3 text-xs font-bold tracking-wide shadow-lg animate-toast-in ${config.container}`}
            >
              <IconComponent className="h-4 w-4 shrink-0" aria-hidden="true" />
              <p className="min-w-0 flex-1 leading-relaxed break-words">{toast.message}</p>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Tutup notifikasi"
                className="-my-2 -mr-2 inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-lg transition-colors hover:bg-white/15"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast mesti digunakan di dalam ToastProvider.');
  }
  return context;
}

export default ToastProvider;