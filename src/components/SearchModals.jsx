import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Copy,
  Globe,
  RefreshCw,
  Search,
  ShieldCheck
} from 'lucide-react';
import { searchUsers, searchUsersGlobal } from '../lib/api.js';
import { copyTextToClipboard, formatNumber } from '../lib/export-utils.js';
import { TurnstileManager } from '../lib/turnstile.js';
import { DialogModal } from './DialogModal.jsx';
import { EmptyState } from './Skeleton.jsx';
import { useToast } from './ToastProvider.jsx';

function normalizeStatusKey(value) {
  return String(value || '').trim().toUpperCase().replace(/\s+/g, '_');
}

function normalizeSchoolCode(value) {
  return String(value || '').trim().toUpperCase();
}

function getStatusBadgeClass(statusValue) {
  const normalized = normalizeStatusKey(statusValue);
  if (normalized === 'AKTIF') {
    return 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800';
  }
  if (normalized === 'BELUM_LOGIN') {
    return 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800';
  }
  if (normalized === 'DIGANTUNG') {
    return 'bg-slate-200 text-slate-800 border-slate-300 dark:bg-slate-700 dark:text-slate-200 dark:border-slate-600';
  }
  return 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800';
}

function isAnomalyUser(user) {
  if (!user || !user.emel || !user.kategori) {
    return false;
  }
  return String(user.emel).trim().toLowerCase().startsWith('m-') &&
    String(user.kategori).trim().toUpperCase() === 'GURU';
}

function CopyFieldButton({ text, label, copied, hoverClass, onCopy }) {
  if (!text) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={onCopy}
      aria-label={label}
      title={label}
      className={`-my-2 inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors dark:text-slate-500 ${hoverClass}`}
    >
      {copied ? (
        <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
      ) : (
        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
      )}
    </button>
  );
}

function TurnstileSlot({
  active,
  widgetKey,
  containerId,
  resetSignal = 0,
  onToken,
  onExpired,
  onError
}) {
  const containerRef = useRef(null);
  const onTokenRef = useRef(onToken);
  const onExpiredRef = useRef(onExpired);
  const onErrorRef = useRef(onError);
  const [retryTick, setRetryTick] = useState(0);
  const [renderError, setRenderError] = useState('');

  useEffect(() => {
    onTokenRef.current = onToken;
    onExpiredRef.current = onExpired;
    onErrorRef.current = onError;
  }, [onToken, onExpired, onError]);

  useEffect(() => {
    if (!active) {
      setRenderError('');
      TurnstileManager.remove(widgetKey);
      return undefined;
    }

    let cancelled = false;
    setRenderError('');

    const container = containerRef.current;
    if (!container) {
      return undefined;
    }

    TurnstileManager.renderWidget(widgetKey, container, {
      onToken: (token) => {
        if (cancelled) return;
        setRenderError('');
        if (typeof onTokenRef.current === 'function') {
          onTokenRef.current(token);
        }
      },
      onExpired: () => {
        if (cancelled) return;
        if (typeof onExpiredRef.current === 'function') {
          onExpiredRef.current();
        }
      },
      onError: () => {
        if (cancelled) return;
        setRenderError('Pengesahan Cloudflare Turnstile mengalami gangguan. Sila cuba semula.');
        if (typeof onErrorRef.current === 'function') {
          onErrorRef.current('TURNSTILE_WIDGET_ERROR');
        }
      }
    }).catch((err) => {
      if (cancelled) return;
      const message = err && err.message
        ? String(err.message)
        : 'Gagal memuatkan pengesahan keselamatan Cloudflare Turnstile.';
      setRenderError(message);
      if (typeof onErrorRef.current === 'function') {
        onErrorRef.current(message);
      }
    });

    return () => {
      cancelled = true;
      TurnstileManager.remove(widgetKey);
    };
  }, [active, widgetKey, retryTick]);

  useEffect(() => {
    if (active && resetSignal > 0) {
      setRenderError('');
      TurnstileManager.reset(widgetKey);
    }
  }, [active, widgetKey, resetSignal]);

  const handleRetry = () => {
    if (typeof onExpiredRef.current === 'function') {
      onExpiredRef.current();
    }
    setRenderError('');
    setRetryTick((prev) => prev + 1);
  };

  return (
    <div className="mt-4 flex flex-col items-center gap-2">
      <div
        ref={containerRef}
        id={containerId}
        className="flex min-h-[68px] w-full items-center justify-center overflow-x-auto"
      />
      {renderError ? (
        <div
          role="alert"
          className="flex w-full flex-col items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-center text-xs font-semibold text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200 sm:flex-row sm:text-left"
        >
          <span className="min-w-0 flex-1 break-words">{renderError}</span>
          <button
            type="button"
            onClick={handleRetry}
            className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-700 dark:bg-rose-900/50 dark:text-rose-100 dark:hover:bg-rose-900"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Cuba Semula</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function SchoolSearchModal({
  open = false,
  schoolCode = '',
  schoolName = '',
  onClose
}) {
  const { showToast } = useToast();
  const [query, setQuery] = useState('');
  const [viewState, setViewState] = useState('initial');
  const [results, setResults] = useState([]);
  const [resultCount, setResultCount] = useState(0);
  const [errorMessage, setErrorMessage] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [resetSignal, setResetSignal] = useState(0);
  const [copiedKey, setCopiedKey] = useState('');

  const inputRef = useRef(null);
  const abortControllerRef = useRef(null);
  const copyTimerRef = useRef(null);
  const normalizedCode = normalizeSchoolCode(schoolCode);

  useEffect(() => {
    if (!open) {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      setQuery('');
      setViewState('initial');
      setResults([]);
      setResultCount(0);
      setErrorMessage('');
      setTurnstileToken('');
      setResetSignal(0);
      setCopiedKey('');
    }
  }, [open]);

  useEffect(() => {
    if (open) {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      setViewState('initial');
      setResults([]);
      setResultCount(0);
      setErrorMessage('');
      setCopiedKey('');
    }
  }, [open, normalizedCode]);

  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopy = async (text, key) => {
    const copied = await copyTextToClipboard(text);
    if (!copied) {
      showToast('Gagal menyalin teks pada pelayar ini.', 'error');
      return;
    }

    setCopiedKey(key);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedKey('');
      copyTimerRef.current = null;
    }, 2000);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!normalizedCode) {
      setViewState('error');
      setErrorMessage('Ralat Konteks: Sila pilih sekolah dari carian utama terlebih dahulu.');
      return;
    }

    const trimmedQuery = query.trim();
    if (trimmedQuery.length < 3) {
      setViewState('error');
      setErrorMessage('Sila masukkan sekurang-kurangnya 3 aksara.');
      return;
    }

    const activeToken = turnstileToken || TurnstileManager.getToken('schoolSearch');
    if (!activeToken) {
      setViewState('error');
      setErrorMessage('Sila lengkapkan pengesahan keselamatan Cloudflare Turnstile sebelum membuat carian.');
      return;
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setViewState('loading');
    setErrorMessage('');

    const response = await searchUsers(normalizedCode, trimmedQuery, activeToken, controller.signal);

    if (abortControllerRef.current === controller) {
      abortControllerRef.current = null;
    }

    if (response && response.aborted) {
      return;
    }

    setTurnstileToken('');
    setResetSignal((prev) => prev + 1);

    if (!response || !response.success) {
      setResults([]);
      setResultCount(0);
      setViewState('error');
      setErrorMessage(
        response && response.message
          ? String(response.message)
          : 'Ralat memproses carian daripada pelayan Supabase.'
      );
      return;
    }

    const list = Array.isArray(response.results) ? response.results : [];
    const total = Number.isFinite(Number(response.count)) ? Number(response.count) : list.length;

    setResults(list);
    setResultCount(total);

    if (list.length === 0) {
      setViewState('empty');
      setErrorMessage('Tiada rekod pengguna dijumpai yang sepadan dengan kata kunci ini.');
      return;
    }

    setViewState('results');
  };

  const isLoading = viewState === 'loading';
  const footerText = viewState === 'results' || viewState === 'empty'
    ? `Enjin menjumpai ${formatNumber(resultCount)} rekod padanan yang disahkan.`
    : 'Pencarian REST API Supabase aktif.';

  return (
    <DialogModal
      open={open}
      onClose={onClose}
      id="userSearchModal"
      size="lg"
      initialFocusRef={inputRef}
      title="Carian Pengguna Sekolah"
      subtitle={(
        <>
          Cari ID berdasarkan Nama atau Emel bagi:{' '}
          <span id="sm_schoolName" className="font-bold uppercase text-blue-700 dark:text-blue-400">
            {schoolName || normalizedCode || 'SEKOLAH'}
          </span>
        </>
      )}
      bodyClassName="flex min-h-0 flex-grow flex-col overflow-hidden bg-slate-50 dark:bg-slate-900/40"
      footer={(
        <div
          id="sm_footerStatus"
          className="text-right text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300"
        >
          {footerText}
        </div>
      )}
    >
      <div className="shrink-0 border-b border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-800 sm:p-6">
        <form id="searchUserForm" onSubmit={handleSubmit} className="relative">
          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4">
            <Search className="h-5 w-5 text-slate-400 dark:text-slate-500" aria-hidden="true" />
          </div>
          <input
            ref={inputRef}
            type="text"
            id="sm_searchInput"
            value={query}
            disabled={isLoading}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Taip Nama atau Emel (Min 3 Aksara)..."
            autoComplete="off"
            className="min-h-[56px] w-full rounded-xl border-2 border-slate-200 bg-white py-3.5 pl-12 pr-28 text-sm font-bold uppercase leading-5 text-slate-800 placeholder-slate-400 transition-colors focus:border-blue-500 focus:outline-none disabled:opacity-60 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-blue-400"
          />
          <button
            type="submit"
            id="sm_searchBtn"
            disabled={isLoading}
            aria-label={isLoading ? 'Sedang mencari' : 'Cari'}
            className="absolute bottom-1.5 right-1.5 top-1.5 inline-flex min-h-[44px] min-w-[88px] cursor-pointer items-center justify-center rounded-lg bg-blue-600 px-4 text-sm font-bold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-75 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            {isLoading ? (
              <span className="spinner spinner-sm" aria-hidden="true" />
            ) : (
              <span>Cari</span>
            )}
          </button>
        </form>

        <TurnstileSlot
          active={open}
          widgetKey="schoolSearch"
          containerId="sm_turnstileContainer"
          resetSignal={resetSignal}
          onToken={setTurnstileToken}
          onExpired={() => setTurnstileToken('')}
          onError={() => setTurnstileToken('')}
        />
      </div>

      <div id="sm_resultsContainer" className="min-h-[220px] flex-grow overflow-y-auto bg-slate-50 dark:bg-slate-900/50">
        {viewState === 'initial' ? (
          <div className="p-6">
            <EmptyState
              compact
              icon={Search}
              title="Sedia untuk carian sekolah"
              description="Sila masukkan kata kunci untuk mula membuat carian rekod pengguna pada pangkalan data Supabase."
            />
          </div>
        ) : null}

        {viewState === 'loading' ? (
          <div
            role="status"
            aria-live="polite"
            className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center"
          >
            <div className="spinner spinner-md" aria-hidden="true" />
            <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
              Mencari Data Supabase...
            </p>
          </div>
        ) : null}

        {viewState === 'error' ? (
          <div className="p-6">
            <EmptyState
              compact
              icon={AlertCircle}
              tone="error"
              title="Carian tidak dapat diproses"
              description={errorMessage || 'Ralat berlaku.'}
            />
          </div>
        ) : null}

        {viewState === 'empty' ? (
          <div className="p-6">
            <EmptyState
              compact
              icon={Search}
              tone="neutral"
              title="Tiada padanan ditemui"
              description={errorMessage || 'Tiada rekod pengguna dijumpai yang sepadan dengan kata kunci ini.'}
            />
          </div>
        ) : null}

        {viewState === 'results' ? (
          <ul id="sm_resultsList" className="divide-y divide-slate-200 dark:divide-slate-700/80">
            {results.map((user, index) => {
              const userName = user && user.nama ? String(user.nama) : 'TIADA NAMA';
              const userEmail = user && user.emel ? String(user.emel) : 'TIADA EMEL';
              const userCategory = user && user.kategori ? String(user.kategori) : 'TIADA KATEGORI';
              const userStatus = user && user.status ? String(user.status) : 'TIADA';
              const statusClass = getStatusBadgeClass(userStatus);
              const nameCopyKey = `sm-name-${index}`;
              const emailCopyKey = `sm-email-${index}`;
              const rowKey = `${user && user.emel ? user.emel : 'user'}-${index}`;

              return (
                <li
                  key={rowKey}
                  className="flex flex-col justify-between gap-3 bg-white px-5 py-4 transition-colors hover:bg-blue-50/70 dark:bg-slate-800/70 dark:hover:bg-slate-700/50 sm:flex-row sm:items-center sm:px-6"
                >
                  <div className="min-w-0 flex-grow">
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-blue-800 dark:bg-blue-950/80 dark:text-blue-200">
                        {userCategory}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <h3
                        title={userName}
                        className="min-w-0 truncate text-sm font-bold uppercase text-slate-900 dark:text-slate-100"
                      >
                        {userName}
                      </h3>
                      <CopyFieldButton
                        text={user && user.nama ? String(user.nama) : ''}
                        label={`Salin nama ${userName}`}
                        copied={copiedKey === nameCopyKey}
                        hoverClass="hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-blue-950/60 dark:hover:text-blue-400"
                        onCopy={() => handleCopy(user.nama, nameCopyKey)}
                      />
                    </div>

                    <div className="mt-0.5 flex items-center gap-1.5">
                      <p
                        title={userEmail}
                        className="min-w-0 truncate text-xs font-semibold text-slate-600 dark:text-slate-300"
                      >
                        {userEmail}
                      </p>
                      <CopyFieldButton
                        text={user && user.emel ? String(user.emel) : ''}
                        label={`Salin emel ${userEmail}`}
                        copied={copiedKey === emailCopyKey}
                        hoverClass="hover:bg-emerald-50 hover:text-emerald-600 dark:hover:bg-emerald-950/60 dark:hover:text-emerald-400"
                        onCopy={() => handleCopy(user.emel, emailCopyKey)}
                      />
                    </div>
                  </div>

                  <div className="shrink-0 sm:ml-4">
                    <span
                      className={`inline-flex items-center justify-center rounded-full border px-3 py-1 text-[10px] font-extrabold uppercase tracking-wide ${statusClass}`}
                    >
                      {userStatus}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>
    </DialogModal>
  );
}

export function GlobalSearchModal({
  open = false,
  schools = [],
  onClose
}) {
  const { showToast } = useToast();
  const [query, setQuery] = useState('');
  const [viewState, setViewState] = useState('initial');
  const [results, setResults] = useState([]);
  const [resultCount, setResultCount] = useState(0);
  const [errorMessage, setErrorMessage] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [resetSignal, setResetSignal] = useState(0);
  const [copiedKey, setCopiedKey] = useState('');

  const inputRef = useRef(null);
  const abortControllerRef = useRef(null);
  const copyTimerRef = useRef(null);

  const schoolLookupMap = useMemo(() => {
    const map = new Map();
    if (Array.isArray(schools)) {
      schools.forEach((school) => {
        if (school && school.kod_sekolah) {
          map.set(normalizeSchoolCode(school.kod_sekolah), school);
        }
      });
    }
    return map;
  }, [schools]);

  useEffect(() => {
    if (!open) {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      setQuery('');
      setViewState('initial');
      setResults([]);
      setResultCount(0);
      setErrorMessage('');
      setTurnstileToken('');
      setResetSignal(0);
      setCopiedKey('');
    }
  }, [open]);

  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopy = async (text, key) => {
    const copied = await copyTextToClipboard(text);
    if (!copied) {
      showToast('Gagal menyalin teks pada pelayar ini.', 'error');
      return;
    }

    setCopiedKey(key);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedKey('');
      copyTimerRef.current = null;
    }, 2000);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    const trimmedQuery = query.trim();
    if (trimmedQuery.length < 5) {
      setViewState('error');
      setErrorMessage('Sila masukkan sekurang-kurangnya 5 aksara untuk mengelakkan pengekstrakan data pukal.');
      return;
    }

    const activeToken = turnstileToken || TurnstileManager.getToken('globalSearch');
    if (!activeToken) {
      setViewState('error');
      setErrorMessage('Sila lengkapkan pengesahan keselamatan Cloudflare Turnstile sebelum membuat carian global.');
      return;
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setViewState('loading');
    setErrorMessage('');

    const response = await searchUsersGlobal(trimmedQuery, activeToken, controller.signal);

    if (abortControllerRef.current === controller) {
      abortControllerRef.current = null;
    }

    if (response && response.aborted) {
      return;
    }

    setTurnstileToken('');
    setResetSignal((prev) => prev + 1);

    if (!response || !response.success) {
      setResults([]);
      setResultCount(0);
      setViewState('error');
      setErrorMessage(
        response && response.message
          ? String(response.message)
          : 'Ralat memproses carian daripada pelayan Supabase.'
      );
      return;
    }

    const list = Array.isArray(response.results) ? response.results : [];
    const total = Number.isFinite(Number(response.count)) ? Number(response.count) : list.length;

    setResults(list);
    setResultCount(total);

    if (list.length === 0) {
      setViewState('empty');
      setErrorMessage('Tiada rekod dijumpai di seluruh negeri yang sepadan dengan kata kunci ini.');
      return;
    }

    setViewState('results');
  };

  const isLoading = viewState === 'loading';
  const footerText = viewState === 'results' || viewState === 'empty'
    ? `Enjin memaparkan ${formatNumber(resultCount)} rekod teratas (Maksimum 15).`
    : 'Enjin Carian Global sedia digunakan.';

  return (
    <DialogModal
      open={open}
      onClose={onClose}
      id="globalSearchModal"
      size="xl"
      initialFocusRef={inputRef}
      title="Carian ID Global (Seluruh Negeri)"
      subtitle="Cari ID berdasarkan Nama atau Emel merentas semua rekod pangkalan data."
      icon={(
        <div className="hidden rounded-lg bg-indigo-100 p-2 text-indigo-700 dark:bg-indigo-900/70 dark:text-indigo-200 sm:flex">
          <Globe className="h-6 w-6" aria-hidden="true" />
        </div>
      )}
      headerClassName="bg-indigo-50 border-slate-200 dark:bg-indigo-950/60 dark:border-slate-700"
      titleClassName="text-indigo-950 dark:text-indigo-100"
      subtitleClassName="text-indigo-800/80 dark:text-indigo-300"
      closeButtonClassName="text-indigo-500 hover:bg-indigo-200/80 hover:text-indigo-900 dark:text-indigo-300 dark:hover:bg-indigo-900 dark:hover:text-indigo-100"
      bodyClassName="flex min-h-0 flex-grow flex-col overflow-hidden bg-slate-50 dark:bg-slate-900/40"
      footer={(
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
          <span id="gs_footerStatus" className="tabular-nums">
            {footerText}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
            <span>Mod Selamat Aktif</span>
          </span>
        </div>
      )}
    >
      <div className="shrink-0 border-b border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-800 sm:p-6">
        <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900 shadow-sm dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
          <AlertTriangle
            className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400"
            aria-hidden="true"
          />
          <p className="text-xs font-semibold leading-relaxed">
            <span className="font-bold uppercase tracking-wider">Notis Keselamatan Data:</span>{' '}
            Sila masukkan sekurang-kurangnya <span className="font-bold underline">5 aksara</span>. Sistem hanya memaparkan maksimum <span className="font-bold underline">15 rekod padanan teratas</span> untuk menghalang pencerobohan data pukal (Data Scraping).
          </p>
        </div>

        <form id="searchGlobalUserForm" onSubmit={handleSubmit} className="relative">
          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4">
            <Search className="h-5 w-5 text-slate-400 dark:text-slate-500" aria-hidden="true" />
          </div>
          <input
            ref={inputRef}
            type="text"
            id="gs_searchInput"
            value={query}
            disabled={isLoading}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Taip Nama atau Emel (Min 5 Aksara)..."
            autoComplete="off"
            className="min-h-[56px] w-full rounded-xl border-2 border-slate-200 bg-white py-3.5 pl-12 pr-28 text-sm font-bold uppercase leading-5 text-slate-800 placeholder-slate-400 transition-colors focus:border-indigo-500 focus:outline-none disabled:opacity-60 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-indigo-400"
          />
          <button
            type="submit"
            id="gs_searchBtn"
            disabled={isLoading}
            aria-label={isLoading ? 'Sedang mencari' : 'Cari'}
            className="absolute bottom-1.5 right-1.5 top-1.5 inline-flex min-h-[44px] min-w-[88px] cursor-pointer items-center justify-center rounded-lg bg-indigo-600 px-4 text-sm font-bold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-75 dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            {isLoading ? (
              <span className="spinner spinner-sm" aria-hidden="true" />
            ) : (
              <span>Cari</span>
            )}
          </button>
        </form>

        <TurnstileSlot
          active={open}
          widgetKey="globalSearch"
          containerId="gs_turnstileContainer"
          resetSignal={resetSignal}
          onToken={setTurnstileToken}
          onExpired={() => setTurnstileToken('')}
          onError={() => setTurnstileToken('')}
        />
      </div>

      <div id="gs_resultsContainer" className="min-h-[220px] flex-grow overflow-y-auto bg-slate-50 dark:bg-slate-900/50">
        {viewState === 'initial' ? (
          <div className="p-6">
            <EmptyState
              compact
              icon={Globe}
              title="Sedia untuk carian global"
              description="Sila masukkan kata kunci untuk mula carian ID merentas seluruh pangkalan data negeri."
            />
          </div>
        ) : null}

        {viewState === 'loading' ? (
          <div
            role="status"
            aria-live="polite"
            className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center"
          >
            <div className="spinner spinner-md spinner-indigo" aria-hidden="true" />
            <p className="text-sm font-bold text-indigo-700 dark:text-indigo-300">
              Mencari Data Global Supabase...
            </p>
          </div>
        ) : null}

        {viewState === 'error' ? (
          <div className="p-6">
            <EmptyState
              compact
              icon={AlertCircle}
              tone="error"
              title="Carian global tidak dapat diproses"
              description={errorMessage || 'Ralat berlaku.'}
            />
          </div>
        ) : null}

        {viewState === 'empty' ? (
          <div className="p-6">
            <EmptyState
              compact
              icon={Search}
              tone="neutral"
              title="Tiada padanan ditemui"
              description={errorMessage || 'Tiada rekod dijumpai di seluruh negeri yang sepadan dengan kata kunci ini.'}
            />
          </div>
        ) : null}

        {viewState === 'results' ? (
          <ul id="gs_resultsList" className="divide-y divide-slate-200 dark:divide-slate-700/80">
            {results.map((user, index) => {
              const userName = user && user.nama ? String(user.nama) : 'TIADA NAMA';
              const userEmail = user && user.emel ? String(user.emel) : 'TIADA EMEL';
              const userCategory = user && user.kategori ? String(user.kategori) : 'TIADA KATEGORI';
              const userStatus = user && user.status ? String(user.status) : 'TIADA';
              const userSchoolCode = normalizeSchoolCode(user && user.kod_sekolah);
              const foundSchool = userSchoolCode ? schoolLookupMap.get(userSchoolCode) : null;
              const anomaly = isAnomalyUser(user);
              const statusClass = getStatusBadgeClass(userStatus);
              const nameCopyKey = `gs-name-${index}`;
              const emailCopyKey = `gs-email-${index}`;
              const rowKey = `${user && user.emel ? user.emel : 'global'}-${index}`;

              return (
                <li
                  key={rowKey}
                  className="flex flex-col justify-between gap-3 bg-white px-5 py-4 transition-colors hover:bg-indigo-50/60 dark:bg-slate-800/70 dark:hover:bg-slate-700/50 sm:flex-row sm:items-start sm:px-6"
                >
                  <div className="min-w-0 flex-grow">
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-blue-800 dark:bg-blue-950/80 dark:text-blue-200">
                        {userCategory}
                      </span>

                      {anomaly ? (
                        <span
                          title="Potensi Ralat Tagging Pusat (Sila lapor ke JPN)"
                          className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-100 px-1.5 py-0.5 text-[9px] font-extrabold text-red-800 shadow-sm dark:border-red-800 dark:bg-red-950/70 dark:text-red-300"
                        >
                          <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>RALAT TAG (MURID-&gt;GURU)</span>
                        </span>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <h3
                        title={userName}
                        className="min-w-0 truncate text-sm font-bold uppercase text-slate-900 dark:text-slate-100"
                      >
                        {userName}
                      </h3>
                      <CopyFieldButton
                        text={user && user.nama ? String(user.nama) : ''}
                        label={`Salin nama ${userName}`}
                        copied={copiedKey === nameCopyKey}
                        hoverClass="hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-400"
                        onCopy={() => handleCopy(user.nama, nameCopyKey)}
                      />
                    </div>

                    <div className="mt-0.5 flex items-center gap-1.5">
                      <p
                        title={userEmail}
                        className="min-w-0 truncate text-xs font-semibold text-slate-600 dark:text-slate-300"
                      >
                        {userEmail}
                      </p>
                      <CopyFieldButton
                        text={user && user.emel ? String(user.emel) : ''}
                        label={`Salin emel ${userEmail}`}
                        copied={copiedKey === emailCopyKey}
                        hoverClass="hover:bg-emerald-50 hover:text-emerald-600 dark:hover:bg-emerald-950/60 dark:hover:text-emerald-400"
                        onCopy={() => handleCopy(user.emel, emailCopyKey)}
                      />
                    </div>

                    {foundSchool ? (
                      <div className="mt-2 flex items-center gap-2 rounded-lg border border-indigo-100 bg-indigo-50 p-2 dark:border-indigo-800/80 dark:bg-indigo-950/50">
                        <span className="shrink-0 rounded bg-indigo-600 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white dark:bg-indigo-500">
                          {userSchoolCode}
                        </span>
                        <span
                          title={foundSchool.nama_sekolah}
                          className="min-w-0 truncate text-[10px] font-bold uppercase text-indigo-950 dark:text-indigo-200"
                        >
                          {foundSchool.nama_sekolah}
                        </span>
                      </div>
                    ) : (
                      <div className="mt-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                        {userSchoolCode || 'TIADA KOD SEKOLAH'}
                      </div>
                    )}
                  </div>

                  <div className="shrink-0 sm:mt-1 sm:text-right">
                    <span
                      className={`inline-flex items-center justify-center rounded-full border px-3 py-1 text-[10px] font-extrabold uppercase tracking-wide ${statusClass}`}
                    >
                      {userStatus}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>
    </DialogModal>
  );
}

export function ExportTurnstileModal({
  open = false,
  schoolCode = '',
  schoolName = '',
  onVerified,
  onCancel
}) {
  const verifiedRef = useRef(false);

  useEffect(() => {
    if (open) {
      verifiedRef.current = false;
    }
  }, [open]);

  const handleToken = (token) => {
    if (!token || verifiedRef.current) {
      return;
    }
    verifiedRef.current = true;
    if (typeof onVerified === 'function') {
      onVerified(token);
    }
  };

  const handleCancel = () => {
    if (verifiedRef.current) {
      return;
    }
    TurnstileManager.reset('schoolExport');
    if (typeof onCancel === 'function') {
      onCancel();
    }
  };

  const normalizedCode = normalizeSchoolCode(schoolCode);

  return (
    <DialogModal
      open={open}
      onClose={handleCancel}
      id="schoolTurnstileModal"
      size="sm"
      closeLabel="Batal pengesahan keselamatan"
      title="Pengesahan Keselamatan Rekod Sekolah"
      icon={(
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
          <ShieldCheck className="h-5 w-5" aria-hidden="true" />
        </div>
      )}
      bodyClassName="p-6 bg-white dark:bg-slate-800 text-center space-y-4"
    >
      <p className="text-xs font-medium leading-relaxed text-slate-600 dark:text-slate-300">
        Sila lengkapkan pengesahan Cloudflare Turnstile untuk memaparkan atau mengeksport senarai ID pengguna sekolah.
      </p>

      {schoolName || normalizedCode ? (
        <div className="inline-flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200">
          {normalizedCode ? (
            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-white dark:bg-slate-700">
              {normalizedCode}
            </span>
          ) : null}
          {schoolName ? <span className="truncate uppercase">{schoolName}</span> : null}
        </div>
      ) : null}

      <TurnstileSlot
        active={open}
        widgetKey="schoolExport"
        containerId="schoolExportTurnstileContainer"
        onToken={handleToken}
      />

      <button
        type="button"
        id="btnCancelSchoolTurnstile"
        onClick={handleCancel}
        className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-slate-100 px-4 py-2 text-xs font-bold uppercase tracking-wide text-slate-700 transition-colors hover:bg-slate-200 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-100 dark:hover:bg-slate-600"
      >
        Batal
      </button>
    </DialogModal>
  );
}