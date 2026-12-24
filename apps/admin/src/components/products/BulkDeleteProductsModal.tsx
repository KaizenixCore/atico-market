import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Trash2, AlertTriangle, X } from 'lucide-react';
import { deleteProduct } from '@/lib/medusa-client';
import { toPersianDigits } from '@/lib/format';
import { runBulkWithConcurrency, DEFAULT_BULK_CONCURRENCY } from '@/lib/bulk-ops';
import type { MedusaProduct } from '@/types/medusa';

export interface BulkProductsFailure {
  id: string;
  name: string;
  error: string;
}

export interface BulkProductsResult {
  succeeded: string[];
  failed: BulkProductsFailure[];
}

interface BulkDeleteProductsModalProps {
  /** products currently selected (id + title for the confirmation copy) */
  selected: MedusaProduct[];
  onClose: () => void;
  onDone: (result: BulkProductsResult) => void;
}

/**
 * G29 §5-1 — confirmation modal for bulk product deletion.
 *
 * Deliberately explicit about what delete means here: Medusa removes products
 * with a SOFT delete (`deleted_at`), so they disappear from the store and from
 * the admin list but stay in PostgreSQL and can be restored.
 */
export function BulkDeleteProductsModal({ selected, onClose, onDone }: BulkDeleteProductsModalProps) {
  const [confirmText, setConfirmText] = useState('');
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  const total = selected.length;
  // >۵ مورد → کاربر باید کلمهٔ «حذف» را تایپ کند (گارد فاجعه)
  const needsTyping = total > 5;
  const canConfirm = (!needsTyping || confirmText.trim() === 'حذف') && !running;

  const handleDelete = async () => {
    if (!canConfirm) return;
    setRunning(true);
    setProgress({ done: 0, total });

    const outcome = await runBulkWithConcurrency(
      selected.map((p) => ({ id: p.id, name: p.title })),
      async (item) => { await deleteProduct(item.id); },
      DEFAULT_BULK_CONCURRENCY,
      (done, all) => setProgress({ done, total: all })
    );

    setRunning(false);
    onDone(outcome);
  };

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={running ? undefined : onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="تأیید حذف دسته‌جمعی محصولات"
        className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl p-5 space-y-4 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2 text-rose-600">
            <Trash2 className="w-5 h-5" />
            <h3 className="text-base font-bold">حذف دسته‌جمعی محصولات</h3>
          </div>
          <button
            onClick={onClose}
            disabled={running}
            aria-label="بستن"
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-slate-700" data-testid="bulk-delete-count">
          <strong>{toPersianDigits(total)}</strong> محصول حذف می‌شود.
        </p>

        <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>
            حذف قابل بازیابی است (حذف نرم) — محصولات از فروشگاه و پنل پنهان می‌شوند اما در پایگاه داده
            باقی می‌مانند و بازیابی از پشتیبان ممکن است.
          </span>
        </p>

        <div className="max-h-36 overflow-y-auto border border-slate-100 rounded-xl divide-y divide-slate-50">
          {selected.map((p) => (
            <div key={p.id} className="px-3 py-2 text-sm text-slate-600 truncate">{p.title}</div>
          ))}
        </div>

        {progress ? (
          <div className="space-y-2">
            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-rose-500 transition-all"
                style={{ width: `${progress.total === 0 ? 0 : (progress.done / progress.total) * 100}%` }}
              />
            </div>
            <p className="text-xs text-slate-500 text-center" data-testid="bulk-delete-progress">
              {toPersianDigits(progress.done)} از {toPersianDigits(progress.total)} انجام شد
            </p>
          </div>
        ) : (
          <>
            {needsTyping && (
              <div className="space-y-1.5">
                <label htmlFor="bulk-delete-confirm" className="text-sm text-slate-600">
                  برای تأیید، کلمهٔ <span className="font-mono text-rose-600">حذف</span> را تایپ کنید:
                </label>
                <input
                  id="bulk-delete-confirm"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-400"
                  placeholder="حذف"
                />
              </div>
            )}
            <div className="flex items-center justify-end gap-3 pt-1">
              {/* focus اولیه روی انصراف (پیش‌فرض ایمن) */}
              <button
                autoFocus
                onClick={onClose}
                data-testid="bulk-delete-cancel"
                className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
              >
                انصراف
              </button>
              <button
                onClick={handleDelete}
                disabled={!canConfirm}
                data-testid="bulk-delete-confirm-button"
                className="inline-flex items-center gap-2 px-5 py-2 bg-rose-600 text-white text-sm font-medium rounded-xl hover:bg-rose-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Trash2 className="w-4 h-4" />
                حذف {toPersianDigits(total)} محصول
              </button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body
  );
}
