import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  RotateCcw,
  Search,
  Send,
  X
} from 'lucide-react';
import {
  copySpecificUserListToTelegram,
  copyTextToClipboard,
  exportSpecificUserListCSV,
  formatNumber,
  getCategoryLabel,
  getStatusLabel
} from '../lib/export-utils.js';
import { MetricsSection } from './MetricsSection.jsx';
import { EmptyState, TableSkeleton } from './Skeleton.jsx';
import { useToast } from './ToastProvider.jsx';

function normalizeStatusKey(value) {
  return String(value || '').trim().toUpperCase().replace(/\s+/g, '_');
}

function normalizeCategoryKey(value) {
  return String(value || '').trim().toUpperCase();
}

function filterSchoolUsers(users, statusKey, categoryKey) {
  if (!Array.isArray(users) || !statusKey) {
    return [];
  }

  const normalizedStatus = normalizeStatusKey(statusKey);
  const normalizedCategory = normalizeCategoryKey(categoryKey);

  return users.filter((user) => {
    if (!user || !user.status) {
      return false;
    }

    const userStatus = normalizeStatusKey(user.status);
    let statusMatch = false;

    if (normalizedStatus === 'AKTIF') {
      statusMatch = userStatus === 'AKTIF';
    } else if (normalizedStatus === 'BELUM_LOGIN') {
      statusMatch = userStatus === 'BELUM_LOGIN';
    } else if (normalizedStatus === 'TIDAK_AKTIF') {
      statusMatch = userStatus !== 'AKTIF' && userStatus !== 'BELUM_LOGIN';
    }

    if (!statusMatch) {
      return false;
    }

    if (!normalizedCategory) {
      return true;
    }

    const userCategory = normalizeCategoryKey(user.kategori);
    if (normalizedCategory === 'MURID') {
      return userCategory === 'MURID' || userCategory.includes('MURID');
    }
    if (normalizedCategory === 'GURU') {
      return userCategory === 'GURU' || userCategory.includes('GURU');
    }
    if (normalizedCategory === 'SEKOLAH') {
      return userCategory === 'SEKOLAH' || userCategory.includes('SEKOLAH');
    }

    return userCategory === normalizedCategory;
  });
}

function getUserStatusTextClass(statusValue, fallbackStatus) {
  const normalized = normalizeStatusKey(statusValue || fallbackStatus);
  if (normalized === 'AKTIF') {
    return 'text-emerald-700 dark:text-emerald-400';
  }
  if (normalized === 'BELUM_LOGIN') {
    return 'text-amber-700 dark:text-amber-400';
  }
  return 'text-rose-700 dark:text-rose-400';
}

export function SchoolView({
  school,
  filterState = { status: null, category: null },
  users = [],
  isLoadingUsers = false,
  usersError = '',
  isExporting = false,
  onSelectStatus,
  onSelectCategory,
  onResetFilter,
  onOpenSearchModal,
  onExportAll,
  onRetryUsers,
  onClose
}) {
  const { showToast } = useToast();
  const [copiedTelegram, setCopiedTelegram] = useState(false);
  const [copiedEmailKey, setCopiedEmailKey] = useState('');
  const listSectionRef = useRef(null);
  const telegramTimerRef = useRef(null);
  const emailTimerRef = useRef(null);
  const lastScrollKeyRef = useRef('');

  const schoolCode = school && school.kod_sekolah ? String(school.kod_sekolah).trim().toUpperCase() : '';
  const schoolName = school && school.nama_sekolah ? school.nama_sekolah : 'Nama Sekolah';
  const schoolDaerah = school && school.daerah ? school.daerah : 'TIADA MAKLUMAT DAERAH';
  const schoolOu = school && school.kod_ou ? school.kod_ou : 'TIADA';
  const schoolJenis = school && school.jenis_sekolah ? school.jenis_sekolah : 'LAIN-LAIN';

  const normalizedStatus = normalizeStatusKey(filterState && filterState.status);
  const normalizedCategory = normalizeCategoryKey(filterState && filterState.category);
  const hasSelectedStatus = Boolean(normalizedStatus);

  const combinedLabelTitle = useMemo(() => {
    if (!hasSelectedStatus) {
      return '';
    }
    const statusLabel = getStatusLabel(normalizedStatus);
    if (!normalizedCategory) {
      return statusLabel;
    }
    return `${statusLabel} \u2022 ${getCategoryLabel(normalizedCategory)}`;
  }, [hasSelectedStatus, normalizedStatus, normalizedCategory]);

  const filteredUsers = useMemo(
    () => filterSchoolUsers(users, normalizedStatus, normalizedCategory),
    [users, normalizedStatus, normalizedCategory]
  );

  useEffect(() => {
    setCopiedTelegram(false);
    setCopiedEmailKey('');
    lastScrollKeyRef.current = '';
  }, [schoolCode]);

  useEffect(() => {
    return () => {
      if (telegramTimerRef.current !== null) {
        window.clearTimeout(telegramTimerRef.current);
      }
      if (emailTimerRef.current !== null) {
        window.clearTimeout(emailTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!hasSelectedStatus) {
      lastScrollKeyRef.current = '';
      return;
    }

    const scrollKey = `${schoolCode}|${normalizedStatus}|${normalizedCategory}`;
    if (lastScrollKeyRef.current === scrollKey) {
      return;
    }
    lastScrollKeyRef.current = scrollKey;

    if (listSectionRef.current && typeof listSectionRef.current.scrollIntoView === 'function') {
      const prefersReducedMotion = typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      listSectionRef.current.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'start'
      });
    }
  }, [schoolCode, hasSelectedStatus, normalizedStatus, normalizedCategory]);

  if (!school) {
    return null;
  }

  const handleCopyTelegram = async () => {
    if (filteredUsers.length === 0) {
      showToast('Tiada data untuk disalin.', 'warning');
      return;
    }

    const result = await copySpecificUserListToTelegram(
      filteredUsers,
      combinedLabelTitle,
      schoolCode,
      normalizedStatus,
      school
    );

    if (!result.success) {
      showToast(result.message || 'Gagal menyalin teks pada pelayar ini.', 'error');
      return;
    }

    setCopiedTelegram(true);
    if (telegramTimerRef.current !== null) {
      window.clearTimeout(telegramTimerRef.current);
    }
    telegramTimerRef.current = window.setTimeout(() => {
      setCopiedTelegram(false);
      telegramTimerRef.current = null;
    }, 2000);
  };

  const handleExportCsv = () => {
    if (filteredUsers.length === 0) {
      showToast('Tiada data untuk dieksport.', 'warning');
      return;
    }

    const result = exportSpecificUserListCSV(filteredUsers, combinedLabelTitle, schoolCode);
    if (!result.success) {
      showToast(result.message || 'Gagal mengeksport fail CSV.', 'error');
      return;
    }

    showToast(`Fail CSV berjaya dijana (${formatNumber(result.count)} rekod).`, 'success');
  };

  const handleCopyEmail = async (email, rowKey) => {
    if (!email) {
      return;
    }

    const copied = await copyTextToClipboard(email);
    if (!copied) {
      showToast('Gagal menyalin emel pada pelayar ini.', 'error');
      return;
    }

    setCopiedEmailKey(rowKey);
    if (emailTimerRef.current !== null) {
      window.clearTimeout(emailTimerRef.current);
    }
    emailTimerRef.current = window.setTimeout(() => {
      setCopiedEmailKey('');
      emailTimerRef.current = null;
    }, 2000);
  };

  const handleOpenSearch = () => {
    if (typeof onOpenSearchModal === 'function') {
      onOpenSearchModal();
    }
  };

  const handleExportAllClick = () => {
    if (typeof onExportAll === 'function') {
      onExportAll();
    }
  };

  const handleCloseClick = () => {
    if (typeof onClose === 'function') {
      onClose();
    }
  };

  const handleResetClick = () => {
    if (typeof onResetFilter === 'function') {
      onResetFilter();
    }
  };

  const showListPanel = hasSelectedStatus || isLoadingUsers || Boolean(usersError);

  const telegramBtnClasses = copiedTelegram
    ? 'bg-emerald-700 text-white hover:bg-emerald-800 dark:bg-emerald-700 dark:hover:bg-emerald-600'
    : 'bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500';

  return (
    <section
      id="dashboardSchoolView"
      aria-label={`Analitik sekolah ${schoolName}`}
      className="space-y-8 animate-fade-in"
    >
      <div className="flex flex-col items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-700 md:flex-row md:items-center">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span
              id="sv_daerah"
              className="rounded border border-purple-200 bg-purple-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-purple-800 shadow-sm dark:border-purple-800 dark:bg-purple-950/70 dark:text-purple-200"
            >
              {schoolDaerah}
            </span>
            <span
              id="sv_kodOu"
              className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white shadow-sm dark:bg-slate-700 dark:text-slate-100"
            >
              OU: {schoolOu}
            </span>
            <span
              id="sv_jenis"
              className="rounded border border-indigo-200 bg-indigo-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-indigo-800 shadow-sm dark:border-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-200"
            >
              {schoolJenis}
            </span>
          </div>

          <h2
            id="sv_namaSekolah"
            className="text-2xl font-extrabold leading-tight text-slate-900 break-words dark:text-slate-100"
          >
            {schoolName}
          </h2>
          <p className="mt-1 text-sm font-medium text-slate-500 dark:text-slate-400">
            Kod Sekolah:{' '}
            <span
              id="sv_kodSekolah"
              className="font-bold text-slate-800 dark:text-slate-200"
            >
              {schoolCode || 'KOD'}
            </span>
          </p>
        </div>

        <div className="flex w-full flex-wrap gap-2 md:w-auto md:flex-nowrap">
          <button
            type="button"
            id="btnBukaCarianId"
            onClick={handleOpenSearch}
            className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-bold text-blue-700 shadow-sm transition-colors hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60 md:flex-none"
          >
            <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Cari ID</span>
          </button>

          <button
            type="button"
            id="sv_exportBtn"
            onClick={handleExportAllClick}
            disabled={isExporting}
            className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-bold text-emerald-700 shadow-sm transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-75 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60 md:flex-none"
          >
            {isExporting ? (
              <span className="spinner spinner-sm shrink-0" aria-hidden="true" />
            ) : (
              <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{isExporting ? 'Sedang Mengekstrak...' : 'Eksport Data'}</span>
          </button>

          <button
            type="button"
            id="btnTutupPaparan"
            onClick={handleCloseClick}
            className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 md:flex-none"
          >
            <X className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Tutup Paparan</span>
          </button>
        </div>
      </div>

      <p className="text-sm italic leading-relaxed text-slate-600 dark:text-slate-400">
        Tip: Langkah 1 — Klik kad Status Log Masuk (Aktif, Tidak Aktif, atau Belum Pernah Login) dahulu. Langkah 2 — Kad Akaun Murid, Guru, atau Sekolah akan dibuka untuk saringan khusus.
      </p>

      <MetricsSection
        id="schoolMetricsContainer"
        data={school}
        filterState={filterState}
        variant="school"
        onSelectStatus={onSelectStatus}
        onSelectCategory={onSelectCategory}
        onResetFilter={onResetFilter}
      />

      {showListPanel ? (
        <div
          ref={listSectionRef}
          id="schoolUserListContainer"
          className="scroll-offset mt-8 animate-fade-in"
        >
          {isLoadingUsers ? (
            <TableSkeleton
              rows={5}
              label={`Menarik senarai ${combinedLabelTitle || 'pengguna'} dari pangkalan data...`}
            />
          ) : usersError ? (
            <EmptyState
              icon={AlertCircle}
              tone="error"
              title="Ralat mengambil data"
              description={usersError}
              actionLabel={typeof onRetryUsers === 'function' ? 'Cuba Semula' : 'Set Semula Saringan'}
              onAction={typeof onRetryUsers === 'function' ? onRetryUsers : handleResetClick}
            />
          ) : filteredUsers.length === 0 ? (
            <EmptyState
              title={`Tiada rekod pengguna dijumpai untuk saringan: ${combinedLabelTitle}`}
              description="Sila pilih kad status atau kategori lain untuk memaparkan senarai pengguna."
              actionLabel="Set Semula Saringan"
              onAction={handleResetClick}
            />
          ) : (
            <div className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition-all duration-300 dark:border-slate-700 dark:bg-slate-800">
              <div className="flex flex-col items-start justify-between gap-4 border-b border-slate-200 bg-slate-50 px-5 py-4 dark:border-slate-700 dark:bg-slate-900/50 sm:px-6 lg:flex-row lg:items-center">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-bold tracking-tight text-slate-800 dark:text-slate-100">
                      Senarai Pengguna
                    </h3>
                    <span className="rounded bg-blue-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-blue-800 dark:bg-blue-950/80 dark:text-blue-200">
                      {combinedLabelTitle}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                    Memaparkan {formatNumber(filteredUsers.length)} rekod spesifik bagi saringan yang dipilih.
                  </p>
                </div>

                <div className="flex w-full flex-wrap items-center justify-start gap-2 lg:w-auto lg:justify-end">
                  <button
                    type="button"
                    onClick={handleResetClick}
                    className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-bold uppercase text-rose-700 shadow-sm transition-colors hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300 dark:hover:bg-rose-900/60"
                  >
                    <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Set Semula Saringan</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyTelegram}
                    className={`inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-bold uppercase shadow-sm transition-colors ${telegramBtnClasses}`}
                  >
                    {copiedTelegram ? (
                      <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <Send className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{copiedTelegram ? 'Disalin!' : 'Salin Telegram'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-slate-800 px-3 text-xs font-bold uppercase text-white shadow-sm transition-colors hover:bg-slate-700 dark:bg-slate-700 dark:hover:bg-slate-600"
                  >
                    <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Eksport CSV</span>
                  </button>
                </div>
              </div>

              <div className="relative max-h-[460px] overflow-x-auto overflow-y-auto">
                <table className="w-full min-w-[700px] border-collapse text-left">
                  <thead className="sticky top-0 z-10 bg-slate-100/95 shadow-sm backdrop-blur-sm dark:bg-slate-900/95">
                    <tr>
                      <th
                        scope="col"
                        className="border-b border-slate-200 px-6 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:border-slate-700 dark:text-slate-300"
                      >
                        Bil
                      </th>
                      <th
                        scope="col"
                        className="border-b border-slate-200 px-6 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:border-slate-700 dark:text-slate-300"
                      >
                        Nama Penuh Pengguna
                      </th>
                      <th
                        scope="col"
                        className="border-b border-slate-200 px-6 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:border-slate-700 dark:text-slate-300"
                      >
                        ID Emel DELIMa
                      </th>
                      <th
                        scope="col"
                        className="border-b border-slate-200 px-6 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:border-slate-700 dark:text-slate-300"
                      >
                        Kategori
                      </th>
                      <th
                        scope="col"
                        className="border-b border-slate-200 px-6 py-3 text-right text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:border-slate-700 dark:text-slate-300"
                      >
                        Status Database
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-700/70 dark:bg-slate-800">
                    {filteredUsers.map((user, index) => {
                      const rowEmail = user && user.emel ? String(user.emel) : '';
                      const rowName = user && user.nama ? String(user.nama) : 'TIADA NAMA';
                      const rowCategory = user && user.kategori ? String(user.kategori) : 'TIADA';
                      const rowStatus = user && user.status ? String(user.status) : 'TIADA';
                      const rowKey = `${rowEmail || 'pengguna'}-${index}`;
                      const isEmailCopied = copiedEmailKey === rowKey;
                      const statusClass = getUserStatusTextClass(rowStatus, normalizedStatus);

                      return (
                        <tr
                          key={rowKey}
                          className="group transition-colors hover:bg-blue-50/50 dark:hover:bg-slate-700/50"
                        >
                          <td className="whitespace-nowrap px-6 py-4 text-sm font-medium tabular-nums text-slate-500 dark:text-slate-400">
                            {index + 1}
                          </td>

                          <td className="px-6 py-4">
                            <div className="text-sm font-bold uppercase text-slate-800 transition-colors group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400">
                              {rowName}
                            </div>
                          </td>

                          <td className="whitespace-nowrap px-6 py-3 text-sm font-semibold text-slate-600 dark:text-slate-300">
                            <div className="flex items-center gap-1.5">
                              <span>{rowEmail || 'TIADA EMEL'}</span>
                              {rowEmail ? (
                                <button
                                  type="button"
                                  onClick={() => handleCopyEmail(rowEmail, rowKey)}
                                  aria-label={`Salin ID emel ${rowEmail}`}
                                  title="Salin Emel/ID"
                                  className="inline-flex min-h-[44px] min-w-[44px] -my-2 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-emerald-50 hover:text-emerald-600 dark:text-slate-500 dark:hover:bg-emerald-950/60 dark:hover:text-emerald-400"
                                >
                                  {isEmailCopied ? (
                                    <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                                  ) : (
                                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                  )}
                                </button>
                              ) : null}
                            </div>
                          </td>

                          <td className="whitespace-nowrap px-6 py-4">
                            <span className="rounded border border-slate-200 bg-slate-100 px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-700 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-200">
                              {rowCategory}
                            </span>
                          </td>

                          <td className="whitespace-nowrap px-6 py-4 text-right">
                            <span className={`text-xs font-bold uppercase ${statusClass}`}>
                              {rowStatus}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}

export default SchoolView;