/**
 * G61-S4c-B2e-2 — Quick-Create modal = a COMPACT WRAPPER around the REAL
 * ProductForm (official useForm / handleSubmit / onSubmit in NewProductPage).
 * No duplicated fields, no second save path. The 5 panels the real form groups
 * itself into (`ProductFormProps.compact`) are driven by this shell's tab bar;
 * Alt+1..5 / Alt+Numpad / Alt+Arrows / Ctrl+Enter come from the tested keyboard
 * core (G61-S4c-B2e-1 + B2e-1b) and adapt automatically to TABS.length.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Check, Expand, X } from 'lucide-react';
import { BulkModal } from './bulk-modal';
import { NewProductPage } from '@/pages/NewProductPage';
import { cn } from '@/lib/utils';
import {
  isQuickTabKey,
  quickArrowTab,
  quickTabFromCode,
} from './quick-product-core';
import { quickEditFormKey, resolveEditProductId } from './bulk-edit';

const TABS = [
  { key: 'main', label: 'اصلی', hint: 'Alt+1' },
  { key: 'price', label: 'قیمت و موجودی', hint: 'Alt+2' },
  { key: 'images', label: 'دسته‌بندی', hint: 'Alt+3' },
  { key: 'content', label: 'محتوا و ویژگی‌ها', hint: 'Alt+4' },
  { key: 'seo', label: 'سئو و مرتبط', hint: 'Alt+5' },
] as const;

export interface QuickProductModalProps {
  onClose: () => void;
  /** Called after a REAL create: the bulk page closes the modal + highlights the row. */
  onCreated: (id: string, keepOpen: boolean, title?: string) => void;
  /** G61-S4c-B2e-3 — surface submit/validation errors as a toast in the host page. */
  onError?: (msg: string) => void;
  /** G61-S4c-B2e-9c — quick EDIT mode (same modal, the full form's update path). */
  mode?: 'create' | 'edit';
  /** Product id for mode="edit"; the form key derives from it so a previous
   *  product's data is never cached across edits. */
  productId?: string | null;
  /** Header name (shown while / before the edit data loads). */
  title?: string;
  /** Called after a REAL update (mode="edit"). */
  onUpdated?: (id: string) => void;
  /** mode="edit" fallback — opens the FULL form modal on the same product. */
  onOpenFull?: (productId: string) => void;
}

export function QuickProductModal({
  onClose,
  onCreated,
  onError,
  mode = 'create',
  productId = null,
  title = '',
  onUpdated,
  onOpenFull,
}: QuickProductModalProps) {
  const isEdit = mode === 'edit';
  const editId = resolveEditProductId(mode, productId);
  const [tab, setTab] = useState(0);
  // Kept false forever — the modal shell owns Esc/backdrop; these two only keep
  // the G61-S4c-B2e-1b listener's Escape branch byte-identical (b2e-1b rule).
  const [brandOpen, setBrandOpen] = useState(false);
  const [catOpen, setCatOpen] = useState(false);
  const formRef = useRef<HTMLFormElement | null>(null);
  const valuesRef = useRef<(() => Record<string, any>) | null>(null);
  // G61-S4c-B2e-3 — post-save flow hooks (reset + keep-open intent + error tabs).
  const resetRef = useRef<(() => void) | null>(null);
  const keepOpenRef = useRef(false);
  const [errorTabs, setErrorTabs] = useState<number[]>([]);

  const submit = (keepOpen = false) => {
    keepOpenRef.current = keepOpen;
    formRef.current?.requestSubmit();
  };

  // Stability ref so the keydown listener is registered EXACTLY once and never
  // sees a stale `tab` (the effect has no deps). Refreshed on every render.
  const live = useRef({ brandOpen, catOpen, submit, tab });
  live.current = { brandOpen, catOpen, submit, tab };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // Only close the inner picker here; the modal shell (BulkModal) owns
        // modal-level Esc so the exit confirm can never fire twice.
        if (live.current.brandOpen || live.current.catOpen) {
          setBrandOpen(false);
          setCatOpen(false);
        }
        return;
      }
      // G61-S4c-B2e-1b — the tested Alt+keyboard core: Alt+Digit1..5 /
      // Alt+Numpad1..5 → that tab (clamped), Alt+Arrow → next/prev (RTL:
      // Left = next). isQuickTabKey refuses Ctrl/Meta so the browser keeps
      // those combos untouched, and every HANDLED combo is fully swallowed
      // here (preventDefault + stopPropagation).
      if (isQuickTabKey(e)) {
        e.preventDefault();
        e.stopPropagation();
        const idx =
          quickTabFromCode(e.code, TABS.length) ??
          quickArrowTab(e.code, true, live.current.tab, TABS.length);
        if (idx !== null && idx !== live.current.tab) setTab(idx);
        return;
      }
      // Unhandled Alt combos stop here (previous structure) — never fall through.
      if (e.altKey) return;
      if (e.ctrlKey && e.key === 'Enter') {
        e.preventDefault();
        void live.current.submit(e.shiftKey);
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, []);

  const handleSaved = (id: string, mode: 'create' | 'edit') => {
    // G61-S4c-B2e-9c — edit path: the full form's update already happened
    // (same onSubmit / updateProduct); the host page refetches + highlights.
    if (mode === 'edit') {
      onUpdated?.(id);
      return;
    }
    if (mode !== 'create') return;
    const title = String((valuesRef.current?.() as any)?.title || '').trim();
    const keepOpen = keepOpenRef.current;
    // Parent toasts + highlights the new row; it closes the modal only when
    // keepOpen is false (Ctrl+Enter = save & close).
    onCreated(id, keepOpen, title);
    if (keepOpen) {
      // Ctrl+Shift+Enter = save, reset the form, stay open, focus the title.
      resetRef.current?.();
      setErrorTabs([]);
      setTab(0);
      requestAnimationFrame(() => {
        formRef.current?.querySelector<HTMLInputElement>('[name="title"]')?.focus();
      });
    }
  };

  // G61-S4c-B2e-8h — toast dedupe: an identical error burst must surface ONE
  // toast, never two (e.g. validation + save paths reporting the same message).
  const lastErrorToast = useRef<{ msg: string; at: number } | null>(null);
  const notifyError = (msg: string) => {
    const now = Date.now();
    const last = lastErrorToast.current;
    if (last && last.msg === msg && now - last.at < 1500) return;
    lastErrorToast.current = { msg, at: now };
    onError?.(msg);
  };

  // G61-S4c-B2e-3 — a failed submit: jump to the first tab that has an error,
  // focus its field and surface a toast. Handled combos never leave data behind.
  const handleValidationError = (panel: number, field: string, msg?: string) => {
    setTab(panel);
    notifyError(msg || 'لطفاً خطاهای فرم را برطرف کنید.');
    requestAnimationFrame(() => {
      const el = formRef.current?.querySelector<HTMLElement>(`[name="${field}"]`);
      if (el) {
        el.focus();
        el.scrollIntoView({ block: 'center' });
      }
    });
  };

  // G61-S4c-B2e-8g — a validated-but-failed save (POST/createProduct crashed) is
  // surfaced as the SAME red toast as validation failures — never silent.
  const handleSubmitError = (msg: string) => {
    notifyError(msg || 'خطا در ثبت محصول.');
  };

  return (
    <BulkModal
      title={isEdit ? (title ? `ویرایش سریع محصول — ${title}` : 'ویرایش سریع محصول') : 'ثبت سریع محصول'}
      subtitle={
        isEdit
          ? 'فرم فشرده · همان ذخیرهٔ فرم کامل · Ctrl+Enter ذخیره'
          : 'فرم فشرده · Alt+1..5 تب‌ها · Ctrl+Enter ذخیره · Ctrl+Shift+Enter ذخیره و ادامه'
      }
      zClass="z-[69]"
      sizeClass="w-[min(960px,calc(100vw-24px))] max-h-[88vh]"
      onClose={onClose}
      headerExtra={
        <div
          className="order-last flex w-full flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1 lg:order-none lg:w-auto"
          role="tablist"
          aria-label="بخش‌های فرم"
        >
          {TABS.map((t, i) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              title={t.hint}
              aria-selected={tab === i}
              onClick={() => setTab(i)}
              className={cn(
                'inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[12px] font-bold transition-colors',
                tab === i ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'
              )}
            >
              {t.label}
              <span className={cn('hidden rounded px-1 text-[10px] lg:inline', tab === i ? 'bg-indigo-50 text-indigo-500' : 'bg-white/70 text-slate-400')}>{t.hint}</span>
              {errorTabs.includes(i) && (
                <span className="h-1.5 w-1.5 rounded-full bg-rose-500" title="این تب خطا دارد" aria-label="این تب خطا دارد" />
              )}
            </button>
          ))}
        </div>
      }
      footer={
        <div className="flex flex-wrap items-center gap-2">
          {isEdit && editId && onOpenFull && (
            <button
              type="button"
              onClick={() => onOpenFull(editId)}
              title="باز کردن فرم کامل همین محصول"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white px-3 text-[12px] font-bold text-slate-600 ring-1 ring-slate-200 transition-colors hover:bg-slate-50"
            >
              <Expand className="h-3.5 w-3.5" /> فرم کامل
            </button>
          )}
          <button
            type="button"
            onClick={() => submit(false)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-indigo-600 px-3 text-[12px] font-bold text-white transition-colors hover:bg-indigo-700"
          >
            <Check className="h-3.5 w-3.5" /> ذخیره <span className="opacity-70">(Ctrl+Enter)</span>
          </button>
          <span className="ms-auto" />
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white px-3 text-[12px] font-bold text-slate-600 ring-1 ring-slate-200 transition-colors hover:bg-slate-50"
          >
            <X className="h-3.5 w-3.5" /> انصراف
          </button>
        </div>
      }
    >
      <div className="w-full">
        {/* G61-S4c-B2e-4b — tabs now live in the modal header (sticky block). */}
        {/* G61-S4c-B2e-2 — the REAL form, ONE instance, ONE field set, the official save path. */}
        <NewProductPage
          key={quickEditFormKey(mode, productId)}
          embedded
          quick
          embeddedProductId={editId}
          compact
          compactPanel={tab}
          compactFormRef={formRef}
          compactValuesRef={valuesRef}
          compactResetRef={resetRef}
          onErrorPanels={setErrorTabs}
          onValidationError={handleValidationError}
          onSubmitError={handleSubmitError}
          onSaved={handleSaved}
        />
      </div>
    </BulkModal>
  );
}
