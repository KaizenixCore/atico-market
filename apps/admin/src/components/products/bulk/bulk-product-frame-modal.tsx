/**
 * G61-S4c-B2d-B2 — Full Product Modal: the EXISTING product form rendered
 * DIRECTLY inside the modal (no iframe, no embed URL anywhere).
 *
 * WHY: nginx serves the panel base path with basic-auth (`auth_basic "Atico
 * Restricted"`), so the previous embedded page URL got a 401 that Chromium
 * blocks with «refused to connect». Now the route component (`NewProductPage`,
 * lazy-loaded) is rendered inline — no extra HTML request, and the whole save
 * flow stays exactly the same (only the optional `onSaved` callbacks are wired).
 */
import React, { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { BulkModal } from './bulk-modal';

/** The full product form — lazy so the bulk page's first paint stays lean. */
const FormPage = React.lazy(() =>
  import('@/pages/NewProductPage').then((m) => ({ default: m.NewProductPage }))
);

export interface ProductFrameModalProps {
  /** null → create (`products/new`). */
  productId: string | null;
  title: string;
  /** real ProductForm tab id (already mapped by readEmbedTab). */
  tab?: string | null;
  /** G61-S4c-B2e-2 — seed the CREATE form with the quick modal's current values. */
  initialValues?: Record<string, any>;
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  onSaved: (id: string, mode: 'create' | 'edit') => void;
  onDirtyChange: (dirty: boolean) => void;
  onClose: () => void;
}

export function ProductFrameModal(props: ProductFrameModalProps) {
  const { productId, title, initialValues, hasPrev, hasNext, onPrev, onNext, onSaved, onDirtyChange, onClose } = props;
  // UI-only «touched» signal — the first USER edit (native `input` events do not
  // fire during React hydration, so this tracks real edits; no save logic touched).
  const touchedRef = useRef(false);

  useEffect(() => {
    touchedRef.current = false;
    const onInput = () => {
      if (touchedRef.current) return;
      touchedRef.current = true;
      onDirtyChange(true);
    };
    document.addEventListener('input', onInput, true);
    return () => document.removeEventListener('input', onInput, true);
  }, [onDirtyChange]);

  const handleSaved = (id: string, mode: 'create' | 'edit') => {
    touchedRef.current = false;
    onDirtyChange(false);
    onSaved(id, mode);
  };

  // ── Alt+↑ / Alt+↓ navigate between the filtered rows, keeping the tab ─────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey) return;
      if (e.key === 'ArrowUp' && hasPrev) {
        e.preventDefault();
        onPrev();
      } else if (e.key === 'ArrowDown' && hasNext) {
        e.preventDefault();
        onNext();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [hasPrev, hasNext, onPrev, onNext]);

  return (
    <BulkModal
      fullscreen
      zClass="z-[68]"
      title={title}
      subtitle={productId ? 'ویرایش محصول (فرم کامل)' : 'محصول جدید (فرم کامل)'}
      onClose={onClose}
      headerExtra={
        productId ? (
          <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            disabled={!hasPrev}
            onClick={onPrev}
            title="محصول قبلی (Alt+↑)"
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-white px-2 text-[11px] font-bold text-slate-600 ring-1 ring-slate-200 disabled:opacity-40"
          >
            <ChevronRight className="h-3.5 w-3.5" /> قبلی
          </button>
          <button
            type="button"
            disabled={!hasNext}
            onClick={onNext}
            title="محصول بعدی (Alt+↓)"
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-white px-2 text-[11px] font-bold text-slate-600 ring-1 ring-slate-200 disabled:opacity-40"
          >
            بعدی <ChevronLeft className="h-3.5 w-3.5" />
          </button>
        </div>
        ) : null
      }
    >
      <React.Suspense
        fallback={
          <div className="min-h-[45vh]">
            <div className="space-y-2 rounded-xl bg-white p-4 ring-1 ring-slate-100">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="flex h-9 animate-pulse items-center gap-2 rounded-lg bg-slate-100/80 px-2">
                  <div className="h-7 w-7 rounded-lg bg-slate-200" />
                  <div className="h-3 w-32 rounded bg-slate-200" />
                  <div className="h-3 w-24 rounded bg-slate-200" />
                  <div className="h-3 w-16 rounded bg-slate-200" />
                </div>
              ))}
            </div>
            <p className="mt-3 flex items-center gap-2 text-xs text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin" /> در حال بارگذاری فرم محصول…
            </p>
          </div>
        }
      >
        <FormPage key={productId ?? '__new__'} embedded embeddedProductId={productId} onSaved={handleSaved} initialValues={initialValues} />
      </React.Suspense>
    </BulkModal>
  );
}