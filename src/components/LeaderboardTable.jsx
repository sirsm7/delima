import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowDownWideNarrow,
  ArrowUp,
  ArrowUpNarrowWide,
  Check,
  Download,
  RotateCcw,
  Send
} from 'lucide-react';
import {
  buildLeaderboardRows,
  copyLeaderboardToTelegram,
  exportLeaderboardCSV,
  formatNumber,
  getPercentageIndicatorStyle,
  resolveLeaderboardFilterMeta
} from '../lib/export-utils.js';
import { useToast } from './ToastProvider.jsx';
import { EmptyState } from './Skeleton.jsx';

export function LeaderboardTable({
  schools = [],
  filterType = 'keseluruhan',
  sortDirection = 'desc',
  selectedDaerah = 'SEMUA',
  onToggleSort,
  onResetFilter,
  onSelectSchool,
  id = 'leaderboardContainer'
}) {
  const { showToast } = useToast();
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef(null);

  const meta = useMemo(() => resolveLeaderboardFilterMeta(filterType), [filterType]);
  const rows = useMemo(
    () => buildLeaderboardRows(schools, filterType, sortDirection),
    [schools, filterType, sortDirection]
  );

  const isAscending = sortDirection === 'asc';
  const hasActiveFilter = Boolean(meta.status || meta.category);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleToggleSort = () => {
    if (typeof onToggleSort === 'function') {
      onToggleSort();
    }
  };

  const handleReset = () => {
    if (typeof onResetFilter === 'function') {
      onResetFilter();
    }
  };

  const handleSelectSchool = (school) => {
    if (typeof onSelectSchool === 'function' && school) {
      onSelectSchool(school);
    }
  };

  const handleCopyTelegram = async () => {
    if (rows.length === 0) {
      showToast('Tiada data untuk disalin.', 'warning');
      return;
    }

    const result = await copyLeaderboardToTelegram(rows, filterType, selectedDaerah);
    if (!result.success) {
      showToast(result.message || 'Gagal menyalin teks pada pelayar ini.', 'error');
      return;
    }

    setCopied(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopied(false);
      copyTimerRef.current = null;
    }, 2000);
  };

  const handleExportCsv = () => {
    if (rows.length === 0) {
      showToast('Tiada data untuk dieksport.', 'warning');
      return;
    }

    const result = exportLeaderboardCSV(rows, filterType);
    if (!result.success) {
      showToast(result.message || 'Gagal mengeksport fail CSV.', 'error');
      return;
    }

    showToast(`Fail CSV berjaya dijana (${formatNumber(result.count)} rekod).`, 'success');
  };

  const telegramBtnClasses = copied
    ? 'bg-emerald-700 text-white hover:bg-emerald-800 dark:bg-emerald-700 dark:hover:bg-emerald-600'
    : 'bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500';

  return (
    <section
      id={id}
      aria-label="Jadual prestasi log masuk sekolah"
      className="scroll-offset min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition-all duration-300 dark:border-slate-700 dark:bg-slate-800 animate-fade-in"
    >
      <div className="flex flex-col items-start justify-between gap-4 border-b border-slate-200 bg-slate-50 px-5 py-4 dark:border-slate-700 dark:bg-slate-900/50 sm:px-6 lg:flex-row lg:items-center">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-bold tracking-tight text-slate-800 dark:text-slate-100">
              Prestasi Log Masuk
            </h3>
            <span className="rounded bg-blue-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-blue-800 dark:bg-blue-950/80 dark:text-blue-200">
              {meta.badgeTitle}
            </span>
          </div>
        </div>

        <div className="flex w-full flex-wrap items-center justify-start gap-2 lg:w-auto lg:justify-end">
          <span className="inline-flex min-h-[44px] items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold uppercase tabular-nums text-slate-700 shadow-sm dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200">
            {formatNumber(rows.length)} Data
          </span>

          <button
            type="button"
            onClick={handleToggleSort}
            title={isAscending
              ? 'Susunan semasa: Terendah ke Tertinggi. Klik untuk susun Tertinggi dahulu.'
              : 'Susunan semasa: Tertinggi ke Terendah. Klik untuk susun Terendah dahulu.'}
            className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 text-xs font-bold uppercase text-indigo-700 shadow-sm transition-colors hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/60"
          >
            {isAscending ? (
              <ArrowUpNarrowWide className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <ArrowDownWideNarrow className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>{isAscending ? 'Susunan: Terendah' : 'Susunan: Tertinggi'}</span>
          </button>

          {hasActiveFilter ? (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-bold uppercase text-rose-700 shadow-sm transition-colors hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300 dark:hover:bg-rose-900/60"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Set Semula Saringan</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={handleCopyTelegram}
            disabled={rows.length === 0}
            className={`inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-bold uppercase shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${telegramBtnClasses}`}
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Send className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>{copied ? 'Disalin!' : 'Salin Telegram'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={rows.length === 0}
            className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-slate-800 px-3 text-xs font-bold uppercase text-white shadow-sm transition-colors hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-700 dark:hover:bg-slate-600"
          >
            <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Eksport CSV</span>
          </button>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="p-4 sm:p-6">
          <EmptyState
            compact
            title="Tiada data sekolah dijumpai untuk carian/penapis ini."
            description={hasActiveFilter
              ? 'Cuba pilih status lain atau set semula saringan semasa.'
              : 'Pastikan data sekolah telah disegerakkan.'}
            actionLabel={hasActiveFilter ? 'Set Semula Saringan' : ''}
            onAction={hasActiveFilter ? handleReset : null}
          />
        </div>
      ) : (
        <div className="relative max-h-[460px] overflow-x-auto overflow-y-auto">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead className="sticky top-0 z-10 bg-slate-100/95 shadow-sm backdrop-blur-sm dark:bg-slate-900/95">
              <tr>
                <th
                  scope="col"
                  className="border-b border-slate-200 px-6 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  Ked.
                </th>
                <th
                  scope="col"
                  className="border-b border-slate-200 px-6 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  Entiti Sekolah
                </th>
                <th
                  scope="col"
                  className="border-b border-slate-200 px-6 py-3 text-right text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  Jumlah ID Terlibat
                </th>
                <th
                  scope="col"
                  className="border-b border-slate-200 px-6 py-3 text-right text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  {meta.columnName}
                </th>
                <th
                  scope="col"
                  aria-sort={isAscending ? 'ascending' : 'descending'}
                  className="border-b border-slate-200 px-6 py-1.5 text-right dark:border-slate-700"
                >
                  <button
                    type="button"
                    onClick={handleToggleSort}
                    title={isAscending
                      ? 'Klik untuk susun peratusan tertinggi dahulu'
                      : 'Klik untuk susun peratusan terendah dahulu'}
                    className="ml-auto inline-flex min-h-[44px] cursor-pointer items-center justify-end gap-1 rounded-md px-2 text-[10px] font-bold uppercase tracking-wider text-indigo-700 transition-colors hover:bg-indigo-50 hover:text-indigo-900 dark:text-indigo-300 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-200"
                  >
                    <span>Peratusan</span>
                    {isAscending ? (
                      <ArrowUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <ArrowDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                  </button>
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-700/70 dark:bg-slate-800">
              {rows.map((school, index) => {
                const isTop3 = index < 3;
                const rankClass = isTop3
                  ? 'font-extrabold text-blue-700 dark:text-blue-400'
                  : 'font-medium text-slate-500 dark:text-slate-400';
                const indicator = getPercentageIndicatorStyle(school.percentage, meta.status);
                const rowKey = school.kod_sekolah || `${school.nama_sekolah || 'sekolah'}-${index}`;
                const schoolName = school.nama_sekolah || 'TIADA NAMA';

                return (
                  <tr
                    key={rowKey}
                    onClick={() => handleSelectSchool(school)}
                    className="group cursor-pointer transition-colors hover:bg-blue-50/60 dark:hover:bg-slate-700/50"
                  >
                    <td className={`whitespace-nowrap px-6 py-4 text-sm tabular-nums ${rankClass}`}>
                      {index + 1}
                    </td>

                    <td className="px-6 py-4">
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          handleSelectSchool(school);
                        }}
                        className="block w-full cursor-pointer text-left text-sm font-bold text-slate-800 transition-colors group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400"
                      >
                        {schoolName}
                      </button>
                      <div className="mt-0.5 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        <span className="font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                          {school.daerah || 'TIADA DAERAH'}
                        </span>
                        {' \u2022 '}
                        <span className="uppercase">{school.kod_sekolah || ''}</span>
                      </div>
                    </td>

                    <td className="whitespace-nowrap px-6 py-4 text-right text-sm font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                      {formatNumber(school.mappedTotal)}
                    </td>

                    <td className="whitespace-nowrap px-6 py-4 text-right text-sm font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                      {formatNumber(school.metricCount)}
                    </td>

                    <td className="whitespace-nowrap px-6 py-4 text-right">
                      <span
                        className={`inline-flex items-center justify-center rounded border px-2.5 py-1 text-xs font-bold tabular-nums shadow-sm ${indicator.badgeClass}`}
                      >
                        {school.percentage.toFixed(1)}%
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default LeaderboardTable;