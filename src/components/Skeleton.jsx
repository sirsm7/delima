import { Inbox } from 'lucide-react';

const EMPTY_TONE_CLASSES = Object.freeze({
  neutral: {
    container: 'bg-slate-50 border-slate-200 text-slate-600 dark:bg-slate-800/70 dark:border-slate-700 dark:text-slate-300',
    icon: 'text-slate-400 dark:text-slate-500',
    title: 'text-slate-800 dark:text-slate-100',
    description: 'text-slate-500 dark:text-slate-400',
    button: 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100 dark:bg-slate-700 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-600'
  },
  error: {
    container: 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200',
    icon: 'text-rose-600 dark:text-rose-400',
    title: 'text-rose-900 dark:text-rose-100',
    description: 'text-rose-700 dark:text-rose-300',
    button: 'bg-rose-600 border-rose-600 text-white hover:bg-rose-700 dark:bg-rose-700 dark:border-rose-600 dark:hover:bg-rose-600'
  },
  warning: {
    container: 'bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-200',
    icon: 'text-amber-600 dark:text-amber-400',
    title: 'text-amber-900 dark:text-amber-100',
    description: 'text-amber-800 dark:text-amber-300',
    button: 'bg-amber-700 border-amber-700 text-white hover:bg-amber-800 dark:bg-amber-800 dark:border-amber-700 dark:hover:bg-amber-700'
  },
  info: {
    container: 'bg-blue-50 border-blue-200 text-blue-900 dark:bg-blue-950/40 dark:border-blue-800 dark:text-blue-200',
    icon: 'text-blue-600 dark:text-blue-400',
    title: 'text-blue-900 dark:text-blue-100',
    description: 'text-blue-700 dark:text-blue-300',
    button: 'bg-blue-600 border-blue-600 text-white hover:bg-blue-700 dark:bg-blue-700 dark:border-blue-600 dark:hover:bg-blue-600'
  }
});

const SUMMARY_SKELETON_ITEMS = [0, 1, 2, 3];
const CATEGORY_SKELETON_ITEMS = [0, 1, 2];
const PROGRESS_SKELETON_ITEMS = [0, 1, 2];

export function SkeletonBlock({ className = '' }) {
  return (
    <div
      aria-hidden="true"
      className={`skeleton-shimmer rounded-lg ${className}`}
    />
  );
}

export function MetricsSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-8">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        {SUMMARY_SKELETON_ITEMS.map((item) => (
          <div
            key={item}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <SkeletonBlock className="h-3 w-24" />
              <SkeletonBlock className="h-5 w-12 rounded-md" />
            </div>
            <SkeletonBlock className="h-8 w-28" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {CATEGORY_SKELETON_ITEMS.map((card) => (
          <div
            key={card}
            className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800"
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-700 dark:bg-slate-900/50">
              <SkeletonBlock className="h-4 w-28" />
              <SkeletonBlock className="h-6 w-14 rounded-md" />
            </div>
            <div className="space-y-4 p-5">
              {PROGRESS_SKELETON_ITEMS.map((row) => (
                <div key={row} className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <SkeletonBlock className="h-3 w-20" />
                    <SkeletonBlock className="h-3 w-16" />
                  </div>
                  <SkeletonBlock className="h-2 w-full rounded-full" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DashboardSkeleton({
  label = 'Menyegerak Data Supabase',
  description = 'Sila tunggu sebentar, sistem sedang menghubungi pangkalan pelayan...'
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="space-y-8 animate-fade-in"
    >
      <div className="flex items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 text-center shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:justify-start sm:text-left">
        <div className="spinner spinner-md shrink-0" aria-hidden="true" />
        <div className="min-w-0">
          <h2 className="text-sm font-extrabold text-slate-800 dark:text-slate-100 sm:text-base">
            {label}
          </h2>
          <p className="mt-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            {description}
          </p>
        </div>
      </div>

      <div
        aria-hidden="true"
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800"
      >
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="space-y-3 md:col-span-1">
            <SkeletonBlock className="h-4 w-28" />
            <SkeletonBlock className="h-12 w-full rounded-xl" />
          </div>
          <div className="space-y-3 md:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <SkeletonBlock className="h-4 w-44" />
              <SkeletonBlock className="h-8 w-36" />
            </div>
            <SkeletonBlock className="h-12 w-full rounded-xl" />
          </div>
        </div>
      </div>

      <div aria-hidden="true" className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-700">
        <SkeletonBlock className="h-7 w-52" />
        <SkeletonBlock className="h-6 w-32 rounded-full" />
      </div>

      <MetricsSkeleton />
    </div>
  );
}

export function TableSkeleton({
  rows = 5,
  label = 'Menarik senarai rekod daripada pangkalan data...'
}) {
  const numericRows = Number(rows);
  const safeRowCount = Number.isFinite(numericRows)
    ? Math.max(1, Math.min(20, Math.round(numericRows)))
    : 5;
  const rowItems = Array.from({ length: safeRowCount }, (_, index) => index);

  return (
    <div
      role="status"
      aria-live="polite"
      className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800"
    >
      <div className="flex flex-col items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-700 dark:bg-slate-900/50 sm:flex-row">
        <div className="flex items-center gap-3">
          <div className="spinner spinner-md shrink-0" aria-hidden="true" />
          <p className="text-xs font-bold text-slate-600 dark:text-slate-300 sm:text-sm">
            {label}
          </p>
        </div>
        <SkeletonBlock className="h-6 w-24 rounded-md" />
      </div>

      <div aria-hidden="true" className="divide-y divide-slate-100 dark:divide-slate-700/70">
        {rowItems.map((item) => (
          <div
            key={item}
            className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex min-w-0 flex-1 items-center gap-4">
              <SkeletonBlock className="h-4 w-8 shrink-0" />
              <div className="min-w-0 flex-1 space-y-2">
                <SkeletonBlock className="h-4 w-3/4 max-w-xs" />
                <SkeletonBlock className="h-3 w-1/2 max-w-[14rem]" />
              </div>
            </div>
            <SkeletonBlock className="h-6 w-20 shrink-0 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function EmptyState({
  icon = Inbox,
  title = 'Tiada rekod dijumpai',
  description = '',
  actionLabel = '',
  onAction = null,
  tone = 'neutral',
  compact = false
}) {
  const IconComponent = icon || Inbox;
  const styles = EMPTY_TONE_CLASSES[tone] || EMPTY_TONE_CLASSES.neutral;
  const paddingClass = compact ? 'px-5 py-10' : 'px-6 py-12';

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex flex-col items-center justify-center rounded-xl border text-center ${paddingClass} ${styles.container}`}
    >
      <IconComponent
        className={`mb-3 h-10 w-10 shrink-0 ${styles.icon}`}
        aria-hidden="true"
      />
      {title ? (
        <h3 className={`text-sm font-bold leading-snug sm:text-base ${styles.title}`}>
          {title}
        </h3>
      ) : null}
      {description ? (
        <p className={`mt-1.5 max-w-md text-xs font-medium leading-relaxed sm:text-sm ${styles.description}`}>
          {description}
        </p>
      ) : null}
      {actionLabel && typeof onAction === 'function' ? (
        <button
          type="button"
          onClick={onAction}
          className={`mt-4 inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border px-4 py-2 text-xs font-bold uppercase tracking-wide shadow-sm transition-colors ${styles.button}`}
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}