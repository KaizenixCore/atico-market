/**
 * G61-S4c-B2B — shared centered MODAL shell (replaces the cell-anchored popover).
 * Portal to <body>, RTL, Vazirmatn (.bulk-root), fixed header/footer, 80vh body
 * scroll, Esc / backdrop close, focus trap, 150ms scale+fade entrance.
 */
import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

export interface BulkModalProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  footer?: React.ReactNode;
  headerExtra?: React.ReactNode;
  children: React.ReactNode;
  /** 96vw × 94vh (Full Product Modal). */
  fullscreen?: boolean;
  zClass?: string;
  /** G61-S4c-B2e-2 — replaces the default width/max-height (e.g. the 920px compact quick modal). */
  sizeClass?: string;
}

export function BulkModal(props: BulkModalProps) {
  const { title, subtitle, onClose, footer, headerExtra, children, fullscreen, zClass, sizeClass } = props;
  const ref = useRef<HTMLDivElement | null>(null);

  // Focus the dialog ONCE on mount (never again — re-focusing on every render
  // stole focus on the first keystroke, the G61-S4c-B3.1 focus bug). If a child
  // already claimed focus via `autoFocus` during commit, we leave it alone.
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    if (root.contains(document.activeElement)) return;
    root.focus();
  }, []);

  // Esc close — registered exactly once; `onClose` lives in a ref so a new prop
  // identity can neither re-register the listener nor re-focus the shell.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeRef.current();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, []);

  const trap = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab') return;
    const root = ref.current;
    if (!root) return;
    const els = Array.from(
      root.querySelectorAll<HTMLElement>(
        'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'
      )
    ).filter((el) => el.offsetParent !== null);
    if (els.length === 0) return;
    const first = els[0];
    const last = els[els.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return createPortal(
    <>
      <div className="bulk-backdrop fixed inset-0 z-[66]" onClick={onClose} aria-hidden />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        dir="rtl"
        tabIndex={-1}
        onKeyDown={trap}
        className={`bulk-modal bulk-root fixed left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl outline-none ${
          zClass ?? 'z-[67]'
        } ${
          sizeClass ?? (fullscreen ? 'h-[94vh] w-[96vw] max-w-[96vw] max-h-[80vh]' : 'w-[min(560px,calc(100vw-24px))] max-h-[80vh]')
        }`}
      >
        <header className={`sticky top-0 z-20 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-slate-100 bg-white/95 px-4 py-3 shadow-sm backdrop-blur`}>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-extrabold text-slate-800">{title}</p>
            {subtitle && <p className="truncate text-[11px] text-slate-400">{subtitle}</p>}
          </div>
          {headerExtra}
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </header>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-3">{children}</div>
        {footer && <footer className="shrink-0 border-t border-slate-100 bg-white px-3 py-2">{footer}</footer>}
      </div>
    </>,
    document.body
  );
}