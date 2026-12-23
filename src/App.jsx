import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  Globe,
  GraduationCap,
  MapPin,
  Moon,
  Search,
  Sun
} from 'lucide-react';
import { getEnvReady } from './lib/config.js';
import {
  DASHBOARD_REVALIDATED_EVENT,
  exportSchoolUsers,
  fetchDashboardData,
  getCachedSchoolUsers,
  recalculateOverallMetrics
} from './lib/api.js';
import {
  SCHOOL_UPDATED_EVENT,
  cleanup as cleanupRealtime,
  initPresence,
  initTableSubscription
} from './lib/realtime.js';
import {
  deriveFilterType,
  exportSchoolAllUsersCSV,
  formatNumber
} from './lib/export-utils.js';
import { MetricsSection } from './components/MetricsSection.jsx';
import { LeaderboardTable } from './components/LeaderboardTable.jsx';
import { SchoolView } from './components/SchoolView.jsx';
import {
  ExportTurnstileModal,
  GlobalSearchModal,
  SchoolSearchModal
} from './components/SearchModals.jsx';
import { DashboardSkeleton, EmptyState } from './components/Skeleton.jsx';
import { useToast } from './components/ToastProvider.jsx';

const THEME_STORAGE_KEY = 'delima_theme';
const LOGO_URL = 'https://drive.google.com/thumbnail?id=18VTHEYDgvec8VXeyp53EMi8xB2r796F0&sz=w500';
const EMPTY_FILTER_STATE = Object.freeze({ status: null, category: null });
const CLOSED_TURNSTILE_PROMPT = Object.freeze({
  open: false,
  schoolCode: '',
  schoolName: ''
});
const EMPTY_SCHOOL_USERS = Object.freeze({
  schoolCode: '',
  loaded: false,
  loading: false,
  results: [],
  error: ''
});
const MAX_AUTOCOMPLETE_ITEMS = 50;

function normalizeSchoolCode(value) {
  return String(value || '').trim().toUpperCase();
}

function normalizeDaerah(value) {
  return String(value || '').trim().toUpperCase();
}

function getInitialTheme() {
  if (typeof window === 'undefined') {
    return 'light';
  }
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') {
      return saved;
    }
  } catch {
  }
  return 'light';
}

function formatUpdatedTimestamp(timestamp) {
  if (!timestamp) {
    return 'Menunggu data...';
  }
  const dateObj = new Date(timestamp);
  if (!Number.isFinite(dateObj.getTime())) {
    return 'Menunggu data...';
  }
  return `Data Terkini: ${dateObj.toLocaleString('ms-MY')}`;
}

function HeaderLogo({ failed, onError }) {
  if (failed) {
    return (
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-600 dark:border-blue-800 dark:bg-blue-950/70 dark:text-blue-300">
        <GraduationCap className="h-7 w-7" aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      src={LOGO_URL}
      alt="Logo Rasmi JPN"
      onError={onError}
      className="h-12 w-auto shrink-0 object-contain"
    />
  );
}

export function App() {
  const { showToast } = useToast();

  const [theme, setTheme] = useState(getInitialTheme);
  const [logoFailed, setLogoFailed] = useState(false);

  const [isInitializing, setIsInitializing] = useState(true);
  const [initError, setInitError] = useState('');
  const [dashboardData, setDashboardData] = useState(null);
  const [liveViewerCount, setLiveViewerCount] = useState(0);

  const [selectedDaerah, setSelectedDaerah] = useState('SEMUA');
  const [searchQuery, setSearchQuery] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  const [overallFilterState, setOverallFilterState] = useState(EMPTY_FILTER_STATE);
  const [leaderboardSortDirection, setLeaderboardSortDirection] = useState('desc');

  const [activeSchoolCode, setActiveSchoolCode] = useState(null);
  const [schoolFilterState, setSchoolFilterState] = useState(EMPTY_FILTER_STATE);
  const [schoolUsersState, setSchoolUsersState] = useState(EMPTY_SCHOOL_USERS);
  const [isExportingSchool, setIsExportingSchool] = useState(false);

  const [isSchoolSearchOpen, setIsSchoolSearchOpen] = useState(false);
  const [isGlobalSearchOpen, setIsGlobalSearchOpen] = useState(false);
  const [turnstilePrompt, setTurnstilePrompt] = useState(CLOSED_TURNSTILE_PROMPT);

  const searchContainerRef = useRef(null);
  const leaderboardSectionRef = useRef(null);
  const schoolViewTopRef = useRef(null);
  const lastLeaderboardScrollKeyRef = useRef('');

  const activeSchoolCodeRef = useRef(null);
  const selectedDaerahRef = useRef('SEMUA');
  const schoolUsersStateRef = useRef(EMPTY_SCHOOL_USERS);
  const usersAbortRef = useRef(null);
  const usersSeqRef = useRef(0);
  const turnstileResolverRef = useRef(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    activeSchoolCodeRef.current = activeSchoolCode;
  }, [activeSchoolCode]);

  useEffect(() => {
    selectedDaerahRef.current = selectedDaerah;
  }, [selectedDaerah]);

  useEffect(() => {
    schoolUsersStateRef.current = schoolUsersState;
  }, [schoolUsersState]);

  useEffect(() => {
    if (typeof document === 'undefined') {
      return;
    }
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#0f172a' : '#2563eb');
    }
    const metaColorScheme = document.querySelector('meta[name="color-scheme"]');
    if (metaColorScheme) {
      metaColorScheme.setAttribute('content', isDark ? 'dark' : 'light');
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
    }
  }, [theme]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (usersAbortRef.current) {
        usersAbortRef.current.abort();
        usersAbortRef.current = null;
      }
      if (turnstileResolverRef.current) {
        turnstileResolverRef.current({ success: false, cancelled: true });
        turnstileResolverRef.current = null;
      }
    };
  }, []);

  const resolvePendingTurnstile = useCallback((result) => {
    const resolver = turnstileResolverRef.current;
    turnstileResolverRef.current = null;
    if (isMountedRef.current) {
      setTurnstilePrompt(CLOSED_TURNSTILE_PROMPT);
    }
    if (typeof resolver === 'function') {
      resolver(result);
    }
  }, []);

  const requestTurnstileToken = useCallback((kodSekolah, namaSekolah) => {
    if (turnstileResolverRef.current) {
      turnstileResolverRef.current({ success: false, cancelled: true });
      turnstileResolverRef.current = null;
    }

    return new Promise((resolve) => {
      turnstileResolverRef.current = resolve;
      setTurnstilePrompt({
        open: true,
        schoolCode: kodSekolah,
        schoolName: namaSekolah || kodSekolah
      });
    });
  }, []);

  const handleTurnstileVerified = useCallback((token) => {
    resolvePendingTurnstile({ success: true, token });
  }, [resolvePendingTurnstile]);

  const handleTurnstileCancel = useCallback(() => {
    resolvePendingTurnstile({
      success: false,
      cancelled: true,
      message: 'Pengesahan keselamatan dibatalkan.'
    });
  }, [resolvePendingTurnstile]);

  const resetSchoolUserRequest = useCallback(() => {
    usersSeqRef.current += 1;
    if (usersAbortRef.current) {
      usersAbortRef.current.abort();
      usersAbortRef.current = null;
    }
    if (turnstileResolverRef.current) {
      resolvePendingTurnstile({ success: false, cancelled: true });
    }
  }, [resolvePendingTurnstile]);

  const loadInitialDashboard = useCallback(async (forceRefresh = false) => {
    setIsInitializing(true);
    setInitError('');

    try {
      await getEnvReady();
      const response = await fetchDashboardData(forceRefresh);

      if (!response || response.success !== true || !Array.isArray(response.schools)) {
        throw new Error(
          response && response.message
            ? String(response.message)
            : 'Gagal memperoleh data daripada pangkalan data Supabase.'
        );
      }

      if (!isMountedRef.current) {
        return;
      }

      setDashboardData(response);
      setIsInitializing(false);
    } catch (err) {
      if (!isMountedRef.current) {
        return;
      }

      setInitError(
        err && err.message
          ? String(err.message)
          : 'Gagal memperoleh data daripada pangkalan data Supabase.'
      );
      setIsInitializing(false);
    }
  }, []);

  useEffect(() => {
    void loadInitialDashboard(false);
  }, [loadInitialDashboard]);

  useEffect(() => {
    if (isInitializing || initError || !dashboardData) {
      return undefined;
    }

    void initPresence((totalViewers) => {
      if (isMountedRef.current) {
        const numericCount = Number(totalViewers);
        setLiveViewerCount(Number.isFinite(numericCount) && numericCount > 0 ? numericCount : 0);
      }
    });
    void initTableSubscription();

    return () => {
      cleanupRealtime();
    };
  }, [isInitializing, initError, Boolean(dashboardData)]);

  useEffect(() => {
    const handleRevalidated = (event) => {
      const freshData = event && event.detail;
      if (!freshData || freshData.success !== true || !Array.isArray(freshData.schools)) {
        return;
      }

      setDashboardData(freshData);

      const currentDaerah = selectedDaerahRef.current;
      if (currentDaerah !== 'SEMUA') {
        const exists = freshData.schools.some(
          (school) => normalizeDaerah(school && school.daerah) === currentDaerah
        );
        if (!exists) {
          setSelectedDaerah('SEMUA');
        }
      }
    };

    const handleSchoolUpdated = (event) => {
      const detail = event && event.detail;
      if (!detail || !Array.isArray(detail.allSchools)) {
        return;
      }

      const nextOverall = detail.overall || recalculateOverallMetrics(detail.allSchools);
      setDashboardData((prev) => ({
        success: true,
        timestamp: new Date().toISOString(),
        overall: nextOverall,
        schools: detail.allSchools,
        ...(prev && prev.source ? { source: prev.source } : {})
      }));

      const deletedCode = normalizeSchoolCode(detail.deletedKodSekolah);
      if (
        detail.eventType === 'DELETE' &&
        deletedCode &&
        activeSchoolCodeRef.current === deletedCode
      ) {
        resetSchoolUserRequest();
        setActiveSchoolCode(null);
        setSchoolFilterState(EMPTY_FILTER_STATE);
        setSchoolUsersState(EMPTY_SCHOOL_USERS);
        setIsSchoolSearchOpen(false);
        setSearchQuery('');
        showToast('Rekod sekolah yang dipaparkan telah dikemas kini oleh penyegerakan pelayan.', 'info');
      }

      const currentDaerah = selectedDaerahRef.current;
      if (currentDaerah !== 'SEMUA') {
        const exists = detail.allSchools.some(
          (school) => normalizeDaerah(school && school.daerah) === currentDaerah
        );
        if (!exists) {
          setSelectedDaerah('SEMUA');
        }
      }
    };

    window.addEventListener(DASHBOARD_REVALIDATED_EVENT, handleRevalidated);
    window.addEventListener(SCHOOL_UPDATED_EVENT, handleSchoolUpdated);

    return () => {
      window.removeEventListener(DASHBOARD_REVALIDATED_EVENT, handleRevalidated);
      window.removeEventListener(SCHOOL_UPDATED_EVENT, handleSchoolUpdated);
    };
  }, [resetSchoolUserRequest, showToast]);

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target)
      ) {
        setIsDropdownOpen(false);
      }
    };

    document.addEventListener('click', handleOutsideClick);
    return () => {
      document.removeEventListener('click', handleOutsideClick);
    };
  }, []);

  const allSchools = useMemo(() => {
    return dashboardData && Array.isArray(dashboardData.schools)
      ? dashboardData.schools
      : [];
  }, [dashboardData]);

  const daerahOptions = useMemo(() => {
    const daerahSet = new Set();
    allSchools.forEach((school) => {
      const normalized = normalizeDaerah(school && school.daerah);
      if (normalized) {
        daerahSet.add(normalized);
      }
    });
    return Array.from(daerahSet).sort();
  }, [allSchools]);

  const filteredSchools = useMemo(() => {
    if (selectedDaerah === 'SEMUA') {
      return allSchools;
    }
    return allSchools.filter(
      (school) => normalizeDaerah(school && school.daerah) === selectedDaerah
    );
  }, [allSchools, selectedDaerah]);

  const overallMetrics = useMemo(() => {
    if (!dashboardData) {
      return null;
    }
    if (selectedDaerah === 'SEMUA' && dashboardData.overall) {
      return dashboardData.overall;
    }
    return recalculateOverallMetrics(filteredSchools);
  }, [dashboardData, selectedDaerah, filteredSchools]);

  const overallFilterType = useMemo(
    () => deriveFilterType(overallFilterState),
    [overallFilterState]
  );

  const showLeaderboard = Boolean(overallFilterState.status || overallFilterState.category);

  const activeSchool = useMemo(() => {
    if (!activeSchoolCode) {
      return null;
    }
    return allSchools.find(
      (school) => normalizeSchoolCode(school && school.kod_sekolah) === activeSchoolCode
    ) || null;
  }, [allSchools, activeSchoolCode]);

  const autocompleteResults = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();
    if (!normalizedQuery) {
      return [];
    }
    return filteredSchools.filter((school) => {
      const nameMatch = school && school.nama_sekolah
        ? String(school.nama_sekolah).toLowerCase().includes(normalizedQuery)
        : false;
      const codeMatch = school && school.kod_sekolah
        ? String(school.kod_sekolah).toLowerCase().includes(normalizedQuery)
        : false;
      return nameMatch || codeMatch;
    });
  }, [filteredSchools, searchQuery]);

  useEffect(() => {
    if (!showLeaderboard || activeSchool) {
      lastLeaderboardScrollKeyRef.current = '';
      return;
    }

    const scrollKey = `${selectedDaerah}|${overallFilterType}`;
    if (lastLeaderboardScrollKeyRef.current === scrollKey) {
      return;
    }
    lastLeaderboardScrollKeyRef.current = scrollKey;

    if (
      leaderboardSectionRef.current &&
      typeof leaderboardSectionRef.current.scrollIntoView === 'function'
    ) {
      const prefersReducedMotion = typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      leaderboardSectionRef.current.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'start'
      });
    }
  }, [showLeaderboard, activeSchool, selectedDaerah, overallFilterType]);

  const resolveSchoolUsersData = useCallback(async (kodSekolah, namaSekolah, signal) => {
    const normalizedCode = normalizeSchoolCode(kodSekolah);
    if (!normalizedCode) {
      return { success: false, message: 'Kod sekolah tidak sah.' };
    }

    const currentUsers = schoolUsersStateRef.current;
    if (
      currentUsers.schoolCode === normalizedCode &&
      currentUsers.loaded &&
      Array.isArray(currentUsers.results)
    ) {
      return {
        success: true,
        count: currentUsers.results.length,
        results: currentUsers.results
      };
    }

    const cached = await getCachedSchoolUsers(normalizedCode);
    if (cached && cached.success === true && Array.isArray(cached.results)) {
      return cached;
    }

    const verification = await requestTurnstileToken(normalizedCode, namaSekolah);
    if (!verification || !verification.success) {
      return {
        success: false,
        cancelled: Boolean(verification && verification.cancelled),
        message: verification && verification.message
          ? verification.message
          : 'Pengesahan keselamatan Turnstile diperlukan.'
      };
    }

    return exportSchoolUsers(normalizedCode, false, verification.token, signal);
  }, [requestTurnstileToken]);

  const loadSchoolUsersList = useCallback(async (kodSekolah, namaSekolah) => {
    const normalizedCode = normalizeSchoolCode(kodSekolah);
    if (!normalizedCode) {
      return;
    }

    const currentUsers = schoolUsersStateRef.current;
    if (currentUsers.schoolCode === normalizedCode && currentUsers.loaded) {
      return;
    }

    resetSchoolUserRequest();
    const seq = usersSeqRef.current;
    const controller = new AbortController();
    usersAbortRef.current = controller;

    setSchoolUsersState({
      schoolCode: normalizedCode,
      loaded: false,
      loading: true,
      results: [],
      error: ''
    });

    const response = await resolveSchoolUsersData(normalizedCode, namaSekolah, controller.signal);

    if (usersAbortRef.current === controller) {
      usersAbortRef.current = null;
    }

    if (!isMountedRef.current || seq !== usersSeqRef.current) {
      return;
    }

    if (response && response.aborted) {
      return;
    }

    if (response && response.cancelled) {
      setSchoolFilterState(EMPTY_FILTER_STATE);
      setSchoolUsersState(EMPTY_SCHOOL_USERS);
      return;
    }

    if (!response || response.success !== true || !Array.isArray(response.results)) {
      setSchoolUsersState({
        schoolCode: normalizedCode,
        loaded: false,
        loading: false,
        results: [],
        error: response && response.message
          ? String(response.message)
          : 'Pelayan gagal membalas permintaan senarai pengguna.'
      });
      return;
    }

    setSchoolUsersState({
      schoolCode: normalizedCode,
      loaded: true,
      loading: false,
      results: response.results,
      error: ''
    });
  }, [resetSchoolUserRequest, resolveSchoolUsersData]);

  const handleResetToOverallView = useCallback(() => {
    resetSchoolUserRequest();
    setActiveSchoolCode(null);
    setSchoolFilterState(EMPTY_FILTER_STATE);
    setSchoolUsersState(EMPTY_SCHOOL_USERS);
    setIsSchoolSearchOpen(false);
    setSearchQuery('');
    setIsDropdownOpen(false);
  }, [resetSchoolUserRequest]);

  const handleDaerahChange = (event) => {
    const nextDaerah = event.target.value || 'SEMUA';
    handleResetToOverallView();
    setSelectedDaerah(nextDaerah);
  };

  const handleSelectSchool = useCallback((school) => {
    const nextCode = normalizeSchoolCode(school && school.kod_sekolah);
    if (!nextCode) {
      return;
    }

    resetSchoolUserRequest();
    setIsDropdownOpen(false);
    setSearchQuery(school.nama_sekolah ? String(school.nama_sekolah).toUpperCase() : nextCode);
    setActiveSchoolCode(nextCode);
    setSchoolFilterState(EMPTY_FILTER_STATE);
    setSchoolUsersState(EMPTY_SCHOOL_USERS);

    if (
      schoolViewTopRef.current &&
      typeof schoolViewTopRef.current.scrollIntoView === 'function'
    ) {
      const prefersReducedMotion = typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      schoolViewTopRef.current.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'start'
      });
    }
  }, [resetSchoolUserRequest]);

  const handleSearchInputChange = (event) => {
    const upperValue = event.target.value.toUpperCase();
    setSearchQuery(upperValue);
    setIsDropdownOpen(upperValue.trim().length > 0);
  };

  const handleSearchKeyDown = (event) => {
    if (event.key === 'Escape') {
      setIsDropdownOpen(false);
    }
  };

  const handleOverallStatusSelect = (statusKey) => {
    setOverallFilterState((prev) => {
      if (prev.status === statusKey) {
        return EMPTY_FILTER_STATE;
      }
      return {
        status: statusKey,
        category: prev.category
      };
    });
  };

  const handleOverallCategorySelect = (categoryKey) => {
    setOverallFilterState((prev) => {
      if (!prev.status) {
        return prev;
      }
      return {
        status: prev.status,
        category: prev.category === categoryKey ? null : categoryKey
      };
    });
  };

  const handleOverallResetFilter = () => {
    setOverallFilterState(EMPTY_FILTER_STATE);
    setLeaderboardSortDirection('desc');
  };

  const handleToggleLeaderboardSort = () => {
    setLeaderboardSortDirection((prev) => (prev === 'desc' ? 'asc' : 'desc'));
  };

  const handleSchoolStatusSelect = (statusKey) => {
    if (!activeSchool) {
      return;
    }

    const schoolCode = normalizeSchoolCode(activeSchool.kod_sekolah);
    if (schoolFilterState.status === statusKey) {
      resetSchoolUserRequest();
      setSchoolFilterState(EMPTY_FILTER_STATE);
      return;
    }

    setSchoolFilterState((prev) => ({
      status: statusKey,
      category: prev.category
    }));
    void loadSchoolUsersList(schoolCode, activeSchool.nama_sekolah);
  };

  const handleSchoolCategorySelect = (categoryKey) => {
    if (!activeSchool || !schoolFilterState.status) {
      return;
    }

    setSchoolFilterState((prev) => ({
      status: prev.status,
      category: prev.category === categoryKey ? null : categoryKey
    }));
  };

  const handleSchoolResetFilter = () => {
    resetSchoolUserRequest();
    setSchoolFilterState(EMPTY_FILTER_STATE);
    setSchoolUsersState((prev) => ({
      ...prev,
      loading: false,
      error: ''
    }));
  };

  const handleRetrySchoolUsers = () => {
    if (!activeSchool) {
      return;
    }
    void loadSchoolUsersList(activeSchool.kod_sekolah, activeSchool.nama_sekolah);
  };

  const handleExportSchoolAll = async () => {
    if (!activeSchool || isExportingSchool) {
      return;
    }

    const schoolCode = normalizeSchoolCode(activeSchool.kod_sekolah);
    const schoolName = activeSchool.nama_sekolah || schoolCode;
    setIsExportingSchool(true);

    try {
      const response = await resolveSchoolUsersData(schoolCode, schoolName);
      if (!isMountedRef.current) {
        return;
      }

      if (response && response.cancelled) {
        return;
      }

      if (!response || response.success !== true || !Array.isArray(response.results) || response.results.length === 0) {
        showToast(
          response && response.message
            ? String(response.message)
            : 'Tiada rekod pengguna dijumpai untuk dieksport.',
          'warning'
        );
        return;
      }

      setSchoolUsersState({
        schoolCode,
        loaded: true,
        loading: false,
        results: response.results,
        error: ''
      });

      const exportResult = exportSchoolAllUsersCSV(response.results, schoolCode, schoolName);
      if (!exportResult.success) {
        showToast(exportResult.message || 'Gagal memuat turun fail CSV.', 'error');
        return;
      }

      showToast(
        `Fail CSV berjaya dimuat turun (${formatNumber(exportResult.count)} rekod).`,
        'success'
      );
    } catch {
      if (isMountedRef.current) {
        showToast('Gagal memuat turun data. Sila cuba sebentar lagi.', 'error');
      }
    } finally {
      if (isMountedRef.current) {
        setIsExportingSchool(false);
      }
    }
  };

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const lastUpdatedLabel = formatUpdatedTimestamp(dashboardData && dashboardData.timestamp);
  const visibleAutocompleteItems = autocompleteResults.slice(0, MAX_AUTOCOMPLETE_ITEMS);
  const extraAutocompleteCount = autocompleteResults.length > MAX_AUTOCOMPLETE_ITEMS
    ? autocompleteResults.length - MAX_AUTOCOMPLETE_ITEMS
    : 0;

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--surface-canvas)] text-[var(--text-primary)]">
      <header className="glass-header sticky top-0 z-50 shadow-sm">
        <div className="mx-auto flex min-h-20 max-w-7xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3 sm:gap-4">
            <HeaderLogo failed={logoFailed} onError={() => setLogoFailed(true)} />
            <div className="min-w-0">
              <h1
                id="headerTitle"
                className="truncate text-base font-extrabold leading-tight tracking-tight text-slate-900 dark:text-slate-100 sm:text-xl"
              >
                Dashboard ID DELIMa Negeri
              </h1>
              <p
                id="headerSubtitle"
                className="truncate text-[10px] font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-400 sm:text-xs"
              >
                Jabatan Pendidikan Negeri
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-4">
            <div className="hidden flex-col items-end gap-1.5 md:flex">
              <p
                id="lastUpdatedText"
                className="text-xs font-medium tabular-nums text-slate-600 dark:text-slate-300"
              >
                {lastUpdatedLabel}
              </p>

              <div
                id="liveViewerIndicator"
                title="Jumlah pengguna yang sedang melihat paparan ini sekarang"
                className={`items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 shadow-sm transition-all duration-300 dark:border-emerald-800 dark:bg-emerald-950/70 ${liveViewerCount > 0 ? 'flex' : 'hidden'}`}
              >
                <span className="relative flex h-2 w-2" aria-hidden="true">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider tabular-nums text-emerald-800 dark:text-emerald-300">
                  <span id="liveViewerCount">{formatNumber(liveViewerCount)}</span> Sedang Aktif
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleToggleTheme}
              aria-pressed={theme === 'dark'}
              aria-label={theme === 'dark' ? 'Tukar ke mod cerah' : 'Tukar ke mod gelap'}
              title={theme === 'dark' ? 'Tukar ke mod cerah' : 'Tukar ke mod gelap'}
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-amber-300 dark:hover:bg-slate-700"
            >
              {theme === 'dark' ? (
                <Sun className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Moon className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-grow px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {!isInitializing && !initError ? (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 md:hidden">
            <p className="text-[11px] font-medium tabular-nums text-slate-600 dark:text-slate-300">
              {lastUpdatedLabel}
            </p>
            {liveViewerCount > 0 ? (
              <div className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 dark:border-emerald-800 dark:bg-emerald-950/70">
                <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
                <span className="text-[10px] font-bold uppercase tracking-wider tabular-nums text-emerald-800 dark:text-emerald-300">
                  {formatNumber(liveViewerCount)} Aktif
                </span>
              </div>
            ) : null}
          </div>
        ) : null}

        {isInitializing ? (
          <DashboardSkeleton />
        ) : initError ? (
          <div className="py-12 sm:py-16">
            <EmptyState
              icon={AlertCircle}
              tone="error"
              title="Ralat Komunikasi API Supabase"
              description={initError}
              actionLabel="Cuba Semula"
              onAction={() => {
                void loadInitialDashboard(true);
              }}
            />
          </div>
        ) : (
          <div id="appContainer" className="space-y-8">
            <section
              aria-label="Penapis daerah dan carian sekolah"
              className="relative z-40 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-6"
            >
              <div className="grid grid-cols-1 gap-5 md:grid-cols-3 md:gap-6">
                <div className="min-w-0 md:col-span-1">
                  <label
                    htmlFor="filterDaerah"
                    className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200"
                  >
                    <MapPin className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                    <span>Saring Daerah</span>
                  </label>
                  <div className="relative">
                    <select
                      id="filterDaerah"
                      value={selectedDaerah}
                      onChange={handleDaerahChange}
                      className="block min-h-[48px] w-full cursor-pointer appearance-none rounded-xl border border-slate-300 bg-slate-50 py-3 pl-4 pr-10 text-sm font-bold uppercase leading-5 text-slate-800 shadow-inner transition-all duration-200 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-blue-400 dark:focus:bg-slate-900"
                    >
                      <option value="SEMUA">SEMUA DAERAH (NEGERI)</option>
                      {daerahOptions.map((daerah) => (
                        <option key={daerah} value={daerah}>
                          {daerah}
                        </option>
                      ))}
                    </select>
                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-slate-500 dark:text-slate-400">
                      <ChevronDown className="h-4 w-4" aria-hidden="true" />
                    </div>
                  </div>
                </div>

                <div ref={searchContainerRef} className="relative min-w-0 md:col-span-2">
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="searchInput"
                      className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200"
                    >
                      <Search className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                      <span>Enjin Carian Data Sekolah</span>
                    </label>

                    <button
                      type="button"
                      id="btnBukaCarianGlobal"
                      onClick={() => setIsGlobalSearchOpen(true)}
                      title="Cari ID Tanpa Sekolah"
                      className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 shadow-sm transition-colors hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/60"
                    >
                      <Globe className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Carian Global (Negeri)</span>
                    </button>
                  </div>

                  <div className="relative">
                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
                      <Search className="h-5 w-5 text-slate-400 dark:text-slate-500" aria-hidden="true" />
                    </div>
                    <input
                      type="text"
                      id="searchInput"
                      value={searchQuery}
                      onChange={handleSearchInputChange}
                      onFocus={() => {
                        if (searchQuery.trim().length > 0) {
                          setIsDropdownOpen(true);
                        }
                      }}
                      onKeyDown={handleSearchKeyDown}
                      placeholder="Masukkan Nama Sekolah atau Kod (Contoh: MBA0001)..."
                      autoComplete="off"
                      aria-expanded={isDropdownOpen && searchQuery.trim().length > 0}
                      aria-controls="autocompleteDropdown"
                      className="block min-h-[48px] w-full rounded-xl border border-slate-300 bg-slate-50 py-3 pl-11 pr-3 text-sm font-semibold uppercase leading-5 text-slate-900 placeholder-slate-400 shadow-inner transition-all duration-200 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-emerald-400 dark:focus:bg-slate-900"
                    />

                    {isDropdownOpen && searchQuery.trim().length > 0 ? (
                      <div
                        id="autocompleteDropdown"
                        role="listbox"
                        aria-label="Cadangan carian sekolah"
                        className="absolute z-50 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-800"
                      >
                        {visibleAutocompleteItems.length === 0 ? (
                          <div className="bg-rose-50 p-4 text-center text-sm font-semibold text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                            Tiada sekolah ditemui. Sila cuba kata kunci lain.
                          </div>
                        ) : (
                          <>
                            {visibleAutocompleteItems.map((school, index) => {
                              const schoolCode = normalizeSchoolCode(school && school.kod_sekolah);
                              const itemKey = schoolCode || `${school.nama_sekolah || 'sekolah'}-${index}`;
                              return (
                                <button
                                  key={itemKey}
                                  type="button"
                                  role="option"
                                  aria-selected={activeSchoolCode === schoolCode}
                                  onClick={() => handleSelectSchool(school)}
                                  className="flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-3 border-b border-slate-100 p-3 text-left transition-colors last:border-0 hover:bg-blue-50 dark:border-slate-700 dark:hover:bg-slate-700/70"
                                >
                                  <div className="min-w-0 flex-1 pr-2">
                                    <p className="truncate text-sm font-bold text-slate-800 dark:text-slate-100">
                                      {school.nama_sekolah || 'TIADA NAMA'}
                                    </p>
                                    <p className="mt-0.5 truncate text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                                      <span className="font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                                        {school.daerah || 'TIADA DAERAH'}
                                      </span>
                                      {' \u2022 '}
                                      <span className="uppercase">
                                        {school.jenis_sekolah || 'LAIN-LAIN'}
                                      </span>
                                    </p>
                                  </div>
                                  <span className="shrink-0 rounded border border-slate-200 bg-slate-100 px-2 py-1 text-[10px] font-bold uppercase text-slate-700 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-200">
                                    {schoolCode || 'KOD'}
                                  </span>
                                </button>
                              );
                            })}
                            {extraAutocompleteCount > 0 ? (
                              <div className="border-t border-slate-100 bg-slate-50 p-2 text-center text-xs font-medium text-slate-500 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-400">
                                ... dan {formatNumber(extraAutocompleteCount)} keputusan lain.
                              </div>
                            ) : null}
                          </>
                        )}
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            </section>

            <div ref={schoolViewTopRef} className="scroll-offset">
              {activeSchool ? (
                <SchoolView
                  school={activeSchool}
                  filterState={schoolFilterState}
                  users={schoolUsersState.schoolCode === activeSchoolCode ? schoolUsersState.results : []}
                  isLoadingUsers={schoolUsersState.schoolCode === activeSchoolCode && schoolUsersState.loading}
                  usersError={schoolUsersState.schoolCode === activeSchoolCode ? schoolUsersState.error : ''}
                  isExporting={isExportingSchool}
                  onSelectStatus={handleSchoolStatusSelect}
                  onSelectCategory={handleSchoolCategorySelect}
                  onResetFilter={handleSchoolResetFilter}
                  onOpenSearchModal={() => setIsSchoolSearchOpen(true)}
                  onExportAll={handleExportSchoolAll}
                  onRetryUsers={handleRetrySchoolUsers}
                  onClose={handleResetToOverallView}
                />
              ) : (
                <section
                  id="dashboardOverallView"
                  aria-label="Analitik keseluruhan negeri dan daerah"
                  className="space-y-8 animate-fade-in"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2 dark:border-slate-700">
                    <h2
                      id="overallTitleText"
                      className="text-2xl font-extrabold text-slate-800 dark:text-slate-100"
                    >
                      Analitik Keseluruhan
                    </h2>
                    <span
                      id="overallBadgeText"
                      className="rounded-full bg-blue-100 px-3 py-1 text-xs font-bold uppercase tracking-wider text-blue-800 dark:bg-blue-950/80 dark:text-blue-200"
                    >
                      {selectedDaerah === 'SEMUA' ? 'Peringkat Negeri' : `PPD ${selectedDaerah}`}
                    </span>
                  </div>

                  <p className="text-sm italic leading-relaxed text-slate-600 dark:text-slate-400">
                    Tip: Langkah 1 — Klik kad Status Log Masuk (Aktif, Tidak Aktif, atau Belum Pernah Login) dahulu. Langkah 2 — Kad Akaun Murid, Guru, atau Sekolah akan dibuka untuk saringan khusus.
                  </p>

                  {overallMetrics ? (
                    <MetricsSection
                      id="overallMetricsContainer"
                      data={overallMetrics}
                      filterState={overallFilterState}
                      variant="overall"
                      onSelectStatus={handleOverallStatusSelect}
                      onSelectCategory={handleOverallCategorySelect}
                      onResetFilter={handleOverallResetFilter}
                    />
                  ) : null}

                  {showLeaderboard ? (
                    <div ref={leaderboardSectionRef} className="scroll-offset pt-2">
                      <LeaderboardTable
                        schools={filteredSchools}
                        filterType={overallFilterType}
                        sortDirection={leaderboardSortDirection}
                        selectedDaerah={selectedDaerah}
                        onToggleSort={handleToggleLeaderboardSort}
                        onResetFilter={handleOverallResetFilter}
                        onSelectSchool={handleSelectSchool}
                      />
                    </div>
                  ) : null}
                </section>
              )}
            </div>
          </div>
        )}
      </main>

      <footer className="mt-auto border-t border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
        <div className="mx-auto max-w-7xl px-4 py-6 text-center text-xs font-medium text-slate-500 dark:text-slate-400">
          Sektor Sumber Teknologi Pendidikan (SSTP) &copy; 2026 Dashboard ID DELIMa Hibrid
        </div>
      </footer>

      <SchoolSearchModal
        open={isSchoolSearchOpen && Boolean(activeSchool)}
        schoolCode={activeSchool ? activeSchool.kod_sekolah : ''}
        schoolName={activeSchool ? activeSchool.nama_sekolah : ''}
        onClose={() => setIsSchoolSearchOpen(false)}
      />

      <GlobalSearchModal
        open={isGlobalSearchOpen}
        schools={allSchools}
        onClose={() => setIsGlobalSearchOpen(false)}
      />

      <ExportTurnstileModal
        open={turnstilePrompt.open}
        schoolCode={turnstilePrompt.schoolCode}
        schoolName={turnstilePrompt.schoolName}
        onVerified={handleTurnstileVerified}
        onCancel={handleTurnstileCancel}
      />
    </div>
  );
}

export default App;