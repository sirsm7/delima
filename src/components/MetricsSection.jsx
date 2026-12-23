import { Lock, RotateCcw } from 'lucide-react';
import { calculatePercentage, formatNumber } from '../lib/export-utils.js';
import { useToast } from './ToastProvider.jsx';

const LOCKED_CATEGORY_MESSAGE = 'Sila pilih kad Status Log Masuk di atas terlebih dahulu.';

function normalizeFilterKey(value) {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, '_');
}

function handleCardKeyDown(event, action) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    action();
  }
}

function SummaryMetricCard({
  title,
  value,
  percentageLabel,
  badgeClass,
  containerClass,
  titleClass,
  valueClass,
  tooltip,
  isSelected = false,
  selectedRingClass = 'ring-2 ring-blue-500 shadow-md -translate-y-0.5',
  showResetIcon = false,
  onClick
}) {
  const handleClick = () => {
    if (typeof onClick === 'function') {
      onClick();
    }
  };

  return (
    <div
      role="button"
      tabIndex={0}
      title={tooltip}
      aria-pressed={isSelected ? true : undefined}
      onClick={handleClick}
      onKeyDown={(event) => handleCardKeyDown(event, handleClick)}
      className={`min-h-[92px] min-w-0 cursor-pointer overflow-hidden rounded-xl border p-5 shadow-sm flex flex-col justify-between transition-all duration-200 hover:-translate-y-1 hover:shadow-md hover:ring-2 hover:ring-blue-400 dark:hover:ring-blue-500 ${containerClass} ${isSelected ? selectedRingClass : ''}`}
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <p className={`text-[10px] font-bold uppercase tracking-wider leading-snug ${titleClass}`}>
          {title}
        </p>

        {percentageLabel || isSelected ? (
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
            {isSelected ? (
              <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-white dark:bg-slate-100 dark:text-slate-900">
                Dipilih
              </span>
            ) : null}
            {percentageLabel ? (
              <span
                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${badgeClass}`}
              >
                {showResetIcon ? <RotateCcw className="h-2.5 w-2.5" aria-hidden="true" /> : null}
                <span>{percentageLabel}</span>
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      <h3 className={`text-2xl font-extrabold tracking-tight tabular-nums sm:text-3xl ${valueClass}`}>
        {value}
      </h3>
    </div>
  );
}

function ProgressRow({ label, count, total, progressClass, textClass }) {
  const safeCount = Number(count) || 0;
  const safeTotal = Number(total) || 0;
  const percentageText = calculatePercentage(safeCount, safeTotal);
  const numericProgress = safeTotal > 0
    ? Math.min(100, Math.max(0, (safeCount / safeTotal) * 100))
    : 0;

  return (
    <div>
      <div className="mb-1.5 flex items-end justify-between gap-2">
        <span className={`text-[10px] font-bold uppercase tracking-wider ${textClass}`}>
          {label}
        </span>
        <span className="text-xs font-bold tabular-nums text-slate-700 dark:text-slate-200">
          {formatNumber(safeCount)}{' '}
          <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
            ({percentageText}%)
          </span>
        </span>
      </div>
      <progress
        className={`metric-progress ${progressClass}`}
        value={numericProgress}
        max={100}
        aria-label={`${label}: ${percentageText}%`}
      />
    </div>
  );
}

function CategoryMetricCard({
  title,
  total,
  items,
  locked,
  isSelected,
  tooltip,
  onClick,
  onLockedClick
}) {
  const handleAction = () => {
    if (locked) {
      if (typeof onLockedClick === 'function') {
        onLockedClick();
      }
      return;
    }
    if (typeof onClick === 'function') {
      onClick();
    }
  };

  const cardStateClasses = locked
    ? 'cursor-not-allowed select-none opacity-65 bg-slate-50/70 border-slate-200 dark:bg-slate-800/60 dark:border-slate-700'
    : `cursor-pointer bg-white border-slate-200 hover:-translate-y-1 hover:shadow-md hover:ring-2 hover:ring-blue-400 dark:bg-slate-800 dark:border-slate-700 dark:hover:ring-blue-500 ${isSelected ? 'ring-2 ring-blue-600 shadow-md -translate-y-0.5 border-blue-300 dark:ring-blue-400 dark:border-blue-600' : ''}`;

  const headerStateClasses = isSelected && !locked
    ? 'bg-blue-50 border-blue-200 dark:bg-blue-950/60 dark:border-blue-800'
    : 'bg-slate-50 border-slate-200 dark:bg-slate-900/50 dark:border-slate-700';

  return (
    <div
      role="button"
      tabIndex={0}
      title={tooltip}
      aria-disabled={locked ? 'true' : 'false'}
      aria-pressed={!locked ? isSelected : undefined}
      onClick={handleAction}
      onKeyDown={(event) => handleCardKeyDown(event, handleAction)}
      className={`min-h-[44px] min-w-0 overflow-hidden rounded-xl border shadow-sm flex flex-col transition-all duration-200 ${cardStateClasses}`}
    >
      <div className={`flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3 ${headerStateClasses}`}>
        <h4 className="text-sm font-bold uppercase tracking-wide text-slate-800 dark:text-slate-100">
          {title}
        </h4>

        <div className="flex items-center gap-1.5">
          {locked ? (
            <span className="inline-flex items-center gap-1 rounded bg-slate-200 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-slate-700 dark:bg-slate-700 dark:text-slate-200">
              <Lock className="h-2.5 w-2.5" aria-hidden="true" />
              <span>Pilih Status Dahulu</span>
            </span>
          ) : isSelected ? (
            <span className="rounded bg-blue-600 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white dark:bg-blue-500">
              Dipilih
            </span>
          ) : null}

          <span className="rounded border border-slate-200 bg-white px-2 py-1 text-xs font-bold tabular-nums text-slate-700 shadow-sm dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100">
            {formatNumber(total)}
          </span>
        </div>
      </div>

      <div className="flex-grow space-y-4 p-5">
        {items.map((item) => (
          <ProgressRow
            key={item.label}
            label={item.label}
            count={item.count}
            total={total}
            progressClass={item.progressClass}
            textClass={item.textClass}
          />
        ))}
      </div>
    </div>
  );
}

export function MetricsSection({
  data,
  filterState = { status: null, category: null },
  variant = 'overall',
  onSelectStatus,
  onSelectCategory,
  onResetFilter,
  id
}) {
  const { showToast } = useToast();

  if (!data) {
    return null;
  }

  const isOverallView = variant !== 'school';
  const activeStatus = normalizeFilterKey(filterState && filterState.status);
  const activeCategory = normalizeFilterKey(filterState && filterState.category);
  const hasSelectedStatus = Boolean(activeStatus);

  const handleLockedClick = () => {
    showToast(LOCKED_CATEGORY_MESSAGE, 'warning');
  };

  const handleStatusClick = (statusKey) => {
    if (typeof onSelectStatus === 'function') {
      onSelectStatus(statusKey);
    }
  };

  const handleCategoryClick = (categoryKey) => {
    if (typeof onSelectCategory === 'function') {
      onSelectCategory(categoryKey);
    }
  };

  const handleResetClick = () => {
    if (typeof onResetFilter === 'function') {
      onResetFilter();
    }
  };

  const statusCards = [
    {
      key: 'aktif',
      title: 'Aktif Log Masuk',
      value: formatNumber(data.jumlah_aktif),
      percentageLabel: `${calculatePercentage(data.jumlah_aktif, data.jumlah_akaun)}%`,
      badgeClass: 'bg-emerald-200 text-emerald-900 dark:bg-emerald-900/80 dark:text-emerald-200',
      containerClass: 'bg-emerald-50 border-emerald-200 dark:bg-emerald-950/35 dark:border-emerald-800/80',
      titleClass: 'text-emerald-800 dark:text-emerald-300',
      valueClass: 'text-emerald-950 dark:text-emerald-100',
      selectedRingClass: 'ring-2 ring-emerald-500 shadow-md -translate-y-0.5 dark:ring-emerald-400',
      tooltip: isOverallView
        ? 'Langkah 1: Klik untuk tapis status Aktif Log Masuk'
        : 'Langkah 1: Klik untuk papar senarai Aktif Log Masuk'
    },
    {
      key: 'tidak_aktif',
      title: 'Tidak Aktif (>90 Hari)',
      value: formatNumber(data.jumlah_tidak_aktif),
      percentageLabel: `${calculatePercentage(data.jumlah_tidak_aktif, data.jumlah_akaun)}%`,
      badgeClass: 'bg-rose-200 text-rose-900 dark:bg-rose-900/80 dark:text-rose-200',
      containerClass: 'bg-rose-50 border-rose-200 dark:bg-rose-950/35 dark:border-rose-800/80',
      titleClass: 'text-rose-800 dark:text-rose-300',
      valueClass: 'text-rose-950 dark:text-rose-100',
      selectedRingClass: 'ring-2 ring-rose-500 shadow-md -translate-y-0.5 dark:ring-rose-400',
      tooltip: isOverallView
        ? 'Langkah 1: Klik untuk tapis status Tidak Aktif (>90 Hari)'
        : 'Langkah 1: Klik untuk papar senarai Tidak Aktif (>90 Hari)'
    },
    {
      key: 'belum_login',
      title: 'Belum Pernah Login',
      value: formatNumber(data.jumlah_belum_login),
      percentageLabel: `${calculatePercentage(data.jumlah_belum_login, data.jumlah_akaun)}%`,
      badgeClass: 'bg-amber-200 text-amber-900 dark:bg-amber-900/80 dark:text-amber-200',
      containerClass: 'bg-amber-50 border-amber-200 dark:bg-amber-950/35 dark:border-amber-800/80',
      titleClass: 'text-amber-800 dark:text-amber-300',
      valueClass: 'text-amber-950 dark:text-amber-100',
      selectedRingClass: 'ring-2 ring-amber-500 shadow-md -translate-y-0.5 dark:ring-amber-400',
      tooltip: isOverallView
        ? 'Langkah 1: Klik untuk tapis status Belum Pernah Login'
        : 'Langkah 1: Klik untuk papar senarai Belum Pernah Login'
    }
  ];

  const categoryCards = [
    {
      key: 'murid',
      title: 'Akaun Murid',
      total: data.murid_keseluruhan,
      items: [
        {
          label: 'Aktif',
          count: data.murid_aktif,
          progressClass: 'metric-progress-emerald',
          textClass: 'text-emerald-700 dark:text-emerald-300'
        },
        {
          label: 'Tidak Aktif',
          count: data.murid_tidak_aktif,
          progressClass: 'metric-progress-rose',
          textClass: 'text-rose-700 dark:text-rose-300'
        },
        {
          label: 'Belum Login',
          count: data.murid_belum_login,
          progressClass: 'metric-progress-amber',
          textClass: 'text-amber-700 dark:text-amber-300'
        }
      ]
    },
    {
      key: 'guru',
      title: 'Akaun Guru',
      total: data.guru_keseluruhan,
      items: [
        {
          label: 'Aktif',
          count: data.guru_aktif,
          progressClass: 'metric-progress-emerald',
          textClass: 'text-emerald-700 dark:text-emerald-300'
        },
        {
          label: 'Tidak Aktif',
          count: data.guru_tidak_aktif,
          progressClass: 'metric-progress-rose',
          textClass: 'text-rose-700 dark:text-rose-300'
        },
        {
          label: 'Belum Login',
          count: data.guru_belum_login,
          progressClass: 'metric-progress-amber',
          textClass: 'text-amber-700 dark:text-amber-300'
        }
      ]
    },
    {
      key: 'sekolah',
      title: 'Akaun Sekolah',
      total: data.sekolah_keseluruhan,
      items: [
        {
          label: 'Aktif',
          count: data.sekolah_aktif,
          progressClass: 'metric-progress-emerald',
          textClass: 'text-emerald-700 dark:text-emerald-300'
        },
        {
          label: 'Tidak Aktif',
          count: data.sekolah_tidak_aktif,
          progressClass: 'metric-progress-rose',
          textClass: 'text-rose-700 dark:text-rose-300'
        },
        {
          label: 'Belum Login',
          count: data.sekolah_belum_login,
          progressClass: 'metric-progress-amber',
          textClass: 'text-amber-700 dark:text-amber-300'
        }
      ]
    }
  ];

  return (
    <div id={id} className="space-y-8">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryMetricCard
          title="Total Akaun"
          value={formatNumber(data.jumlah_akaun)}
          percentageLabel={hasSelectedStatus ? 'Set Semula' : ''}
          showResetIcon={hasSelectedStatus}
          badgeClass="border border-blue-200 bg-blue-100 text-blue-800 dark:border-blue-800 dark:bg-blue-950/70 dark:text-blue-300"
          containerClass="border-l-4 border-l-blue-600 bg-white border-slate-200 dark:border-slate-700 dark:border-l-blue-500 dark:bg-slate-800"
          titleClass="text-slate-600 dark:text-slate-300"
          valueClass="text-slate-900 dark:text-slate-100"
          tooltip={isOverallView
            ? 'Klik untuk set semula saringan & papar Semua Data'
            : 'Klik untuk set semula saringan sekolah'}
          onClick={handleResetClick}
        />

        {statusCards.map((card) => (
          <SummaryMetricCard
            key={card.key}
            title={card.title}
            value={card.value}
            percentageLabel={card.percentageLabel}
            badgeClass={card.badgeClass}
            containerClass={card.containerClass}
            titleClass={card.titleClass}
            valueClass={card.valueClass}
            selectedRingClass={card.selectedRingClass}
            tooltip={card.tooltip}
            isSelected={activeStatus === card.key}
            onClick={() => handleStatusClick(card.key)}
          />
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {categoryCards.map((card) => (
          <CategoryMetricCard
            key={card.key}
            title={card.title}
            total={card.total}
            items={card.items}
            locked={!hasSelectedStatus}
            isSelected={hasSelectedStatus && activeCategory === card.key}
            tooltip={hasSelectedStatus
              ? `Langkah 2: Klik untuk saring ${card.title} (klik semula untuk semua kategori)`
              : `Terkunci: ${LOCKED_CATEGORY_MESSAGE}`}
            onClick={() => handleCategoryClick(card.key)}
            onLockedClick={handleLockedClick}
          />
        ))}
      </div>
    </div>
  );
}

export default MetricsSection;