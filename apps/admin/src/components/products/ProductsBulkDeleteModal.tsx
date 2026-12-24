import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Loader2, Trash2, X } from 'lucide-react';
import { toPersianDigits } from '@/lib/format';
import type { MedusaProduct } from '@/types/medusa';

interface ProductsBulkDeleteModalProps {
  products: MedusaProduct[];
  /** true while the page is running the batch (buttons disabled) */
  running: boolean;
  progress: { done: number; total: number } | null;
  onClose: () => void;
  onConfirm: () => void;
}

/** Above this many rows the operator has to type the confirm word. */
export const BULK_DELETE_TYPED_CONFIRM_THRESHOLD = 5;

/**
 * G29 §5-1 — bulk delete confirmation.
 *
 * Live finding from step 1: `DELETE /admin/products/:id` is a SOFT delete
 * (it sets `deleted_at`), so the modal says so explicitly instead of claiming
 * the data is gone forever. Focus starts on «انصراف» and, for more than 5
 * rows, the red button stays disabled until the word «حذف» is typed.
 */
export function ProductsBulkDeleteModal({
  products,
  running,
  progress,
  onClose,
  onConfirm,
}: ProductsBulkDeleteModalProps) {
  const [confirmText, setConfirmText] = useState('');
  const cancelRef = useRef<HTMLButtonElement>(null);
  const count = products.length;
  const needsTypedConfirm = count > BULK_DELETE_TYPED_CONFIRM_THRESHOLD;
  const confirmReady = !needsTypedConfirm || confirmText.trim() === 'حذف';

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  // G29 §12 — the safe choice («انصراف») owns the initial focus.
  useEffect(() => {
    cancelRef.current?.focus();
  }, []);

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="products-bulk-delete-title"
      dir="rtl"
    >
      <div
        className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
        onClick={() => {
          if (!running) onClose();
        }}
      />


      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-50 flex items-center justify-center flex-shrink-0">
              <AlertTriangle className="w-5 h-5 text-rose-500" />
            </div>
            <div>
              <h3 id="products-bulk-delete-title" className="text-base font-semibold text-slate-800">
                حذف گروهی محصولات
              </h3>
              <p className="text-xs text-slate-500 mt-0.5" data-testid="bulk-delete-count">
                {toPersianDigits(count)} محصول حذف می‌شود.
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              if (!running) onClose();
            }}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
            aria-label="بستن"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 rounded-xl bg-amber-50 border border-amber-100 p-3">
          <p className="text-xs text-amber-800 leading-5">
            حذف قابل بازیابی است (حذف نرم) — محصولات از فروشگاه و پنل پنهان می‌شوند اما در پایگاه
            داده باقی می‌مانند و بازیابی آن‌ها از پشتیبان ممکن است.
          </p>
        </div>

        <div className="mt-4 max-h-32 overflow-y-auto border border-slate-100 rounded-xl divide-y divide-slate-50">
          {products.map((p) => (
            <div key={p.id} className="px-3 py-2 text-xs text-slate-600 truncate">
              {p.title}
            </div>
          ))}
        </div>

        {needsTypedConfirm && (
          <div className="mt-4">
            <label className="text-xs text-slate-500" htmlFor="bulk-delete-confirm-input">
              برای تأیید، عبارت <span className="font-semibold text-rose-600">حذف</span> را تایپ کنید
            </label>
            <input
              id="bulk-delete-confirm-input"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              disabled={running}
              placeholder="حذف"
              className="mt-1.5 w-full px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 border-slate-200 focus:border-rose-400 focus:ring-rose-500/20 disabled:opacity-60"
            />
          </div>
        )}

        {progress && (
          <div className="mt-4">
            <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
              <span className="flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                در حال حذف...
              </span>
              <span>
                {toPersianDigits(progress.done)} از {toPersianDigits(progress.total)} انجام شد
              </span>
            </div>
            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-rose-500 rounded-full transition-all duration-200"
                style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 mt-5">
          <button
            ref={cancelRef}
            type="button"
            onClick={() => {
              if (!running) onClose();
            }}
            disabled={running}
            className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-xl transition-colors disabled:opacity-50"
          >
            انصراف
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={running || !confirmReady}
            className="inline-flex items-center gap-2 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-sm font-medium rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Trash2 className="w-4 h-4" />
            حذف
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
