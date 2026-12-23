import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

const SIZE_CLASSES = Object.freeze({
  sm: 'w-[calc(100vw-2rem)] max-w-md',
  md: 'w-[calc(100vw-2rem)] max-w-lg',
  lg: 'w-[calc(100vw-2rem)] max-w-3xl',
  xl: 'w-[calc(100vw-2rem)] max-w-4xl'
});

let activeDialogCount = 0;

function lockBodyScroll() {
  if (typeof document === 'undefined' || !document.body) {
    return;
  }
  activeDialogCount += 1;
  if (activeDialogCount === 1) {
    document.body.classList.add('overflow-hidden');
  }
}

function unlockBodyScroll() {
  if (typeof document === 'undefined' || !document.body) {
    return;
  }
  if (activeDialogCount > 0) {
    activeDialogCount -= 1;
  }
  if (activeDialogCount === 0) {
    document.body.classList.remove('overflow-hidden');
  }
}

export function DialogModal({
  open = false,
  onClose,
  id,
  title,
  subtitle,
  icon = null,
  footer = null,
  size = 'lg',
  hideHeader = false,
  closeOnBackdrop = true,
  closeOnEscape = true,
  closeLabel = 'Tutup modal',
  ariaLabel,
  headerClassName = '',
  titleClassName = '',
  subtitleClassName = '',
  bodyClassName = '',
  footerClassName = '',
  closeButtonClassName = '',
  initialFocusRef = null,
  children
}) {
  const dialogRef = useRef(null);
  const openRef = useRef(open);
  const startedOnBackdropRef = useRef(false);
  const titleId = useId();
  const subtitleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    openRef.current = open;
    if (!dialog) {
      return undefined;
    }

    let locked = false;

    if (open) {
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          dialog.showModal();
        } else {
          dialog.setAttribute('open', '');
        }
        if (
          initialFocusRef &&
          initialFocusRef.current &&
          typeof initialFocusRef.current.focus === 'function'
        ) {
          initialFocusRef.current.focus();
        }
      }
      lockBodyScroll();
      locked = true;
    } else if (dialog.open) {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }

    return () => {
      if (locked) {
        unlockBodyScroll();
      }
    };
  }, [open, initialFocusRef]);

  useEffect(() => {
    return () => {
      const dialog = dialogRef.current;
      if (dialog && dialog.open && typeof dialog.close === 'function') {
        openRef.current = false;
        dialog.close();
      }
    };
  }, []);

  const handleCancel = (event) => {
    event.preventDefault();
    if (closeOnEscape && typeof onClose === 'function') {
      onClose('escape');
    }
  };

  const handleNativeClose = () => {
    if (openRef.current && typeof onClose === 'function') {
      onClose('native');
    }
  };

  const handlePointerDown = (event) => {
    startedOnBackdropRef.current = event.target === dialogRef.current;
  };

  const handleClick = (event) => {
    const shouldClose = closeOnBackdrop &&
      startedOnBackdropRef.current &&
      event.target === dialogRef.current;
    startedOnBackdropRef.current = false;
    if (shouldClose && typeof onClose === 'function') {
      onClose('backdrop');
    }
  };

  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.lg;
  const hasVisibleTitle = !hideHeader && Boolean(title);
  const hasVisibleSubtitle = !hideHeader && Boolean(subtitle);
  const fallbackLabel = ariaLabel || (typeof title === 'string' && title.trim() ? title.trim() : 'Dialog');

  const resolvedHeaderClass = headerClassName || 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700';
  const resolvedTitleClass = titleClassName || 'text-slate-800 dark:text-slate-100';
  const resolvedSubtitleClass = subtitleClassName || 'text-slate-500 dark:text-slate-400';
  const resolvedBodyClass = bodyClassName || 'flex-grow overflow-y-auto bg-slate-50 dark:bg-slate-900/40';
  const resolvedFooterClass = footerClassName || 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700';
  const resolvedCloseBtnClass = closeButtonClassName || 'text-slate-500 hover:text-slate-700 hover:bg-slate-200 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-700';

  return (
    <dialog
      ref={dialogRef}
      id={id}
      aria-labelledby={hasVisibleTitle ? titleId : undefined}
      aria-label={hasVisibleTitle ? undefined : fallbackLabel}
      aria-describedby={hasVisibleSubtitle ? subtitleId : undefined}
      onCancel={handleCancel}
      onClose={handleNativeClose}
      onPointerDown={handlePointerDown}
      onClick={handleClick}
      className={`app-dialog ${sizeClass}`}
    >
      {open ? (
        <div className="flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-800 shadow-2xl dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
          {!hideHeader ? (
            <div className={`flex items-center justify-between gap-3 border-b px-5 py-4 sm:px-6 ${resolvedHeaderClass}`}>
              <div className="flex min-w-0 flex-1 items-center gap-3">
                {icon ? <div className="shrink-0">{icon}</div> : null}
                <div className="min-w-0 flex-1">
                  {title ? (
                    <h2
                      id={titleId}
                      className={`text-base font-extrabold leading-tight tracking-tight break-words sm:text-lg ${resolvedTitleClass}`}
                    >
                      {title}
                    </h2>
                  ) : null}
                  {subtitle ? (
                    <p
                      id={subtitleId}
                      className={`mt-0.5 text-xs font-semibold leading-relaxed break-words ${resolvedSubtitleClass}`}
                    >
                      {subtitle}
                    </p>
                  ) : null}
                </div>
              </div>
              {typeof onClose === 'function' ? (
                <button
                  type="button"
                  onClick={() => onClose('button')}
                  aria-label={closeLabel}
                  className={`inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors ${resolvedCloseBtnClass}`}
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          ) : null}

          <div className={`min-h-0 ${resolvedBodyClass}`}>
            {children}
          </div>

          {footer ? (
            <div className={`border-t px-5 py-3 sm:px-6 ${resolvedFooterClass}`}>
              {footer}
            </div>
          ) : null}
        </div>
      ) : null}
    </dialog>
  );
}

export default DialogModal;