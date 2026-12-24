import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, Loader2, Trash2, X } from 'lucide-react';
import { deleteContentPage } from '@/lib/medusa-client';
import { toPersianDigits } from '@/lib/format';
import type { AdminPage } from '@/types/pages';

interface PagesBulkDeleteModalProps {
  selected: AdminPage[];
  onClose: () => void;
  onDone: (result: { success: number; failed: Array<{ name: string; error: string }> }) => void;
}

/**
 * Bulk-delete for Pages — mirrors the Categories BulkDeleteModal pattern:
 * portal, body scroll-lock, typed confirm text, per-id loop with a
 * { done, total } progress bar, and a per-item failure list afterwards
 * (partial failures are never silently swallowed).
 */
export function PagesBulkDeleteModal({ selected, onClose, onDone }: PagesBulkDeleteModalProps) {
  const [confirmText, setConfirmText] = useState('');
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<{ success: number; failed: Array<{ name: string; error: string }> } | null>(null);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  const confirmReady = confirmText.trim() === 'حذف';

  const handleDelete = async () => {
    if (running || !confirmReady) return;
    setRunning(true);
    setProgress({ done: 0, total: selected.length });

    let done = 0;
    let success = 0;
    const failed: Array<{ name: string; error: string }> = [];

    for (const page of selected) {
      try {
        await deleteContentPage(page.id);
        success++;
      } catch (err) {
        failed.push({ name: page.title, error: err instanceof Error ? err.message : 'خطا در حذف' });
      }
      done++;
      setProgress({ done, total: selected.length });
    }

    setRunning(false);
    setResult({ success, failed });
  };

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4" role="dialog" aria-modal="true" dir="rtl">
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => { if (!running) onClose(); }} />

      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-50 flex items-center justify-center flex-shrink-0">
              <AlertTriangle className="w-5 h-5 text-rose-500" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-800">حذف گروهی برگه‌ها</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {toPersianDigits(selected.length)} برگه انتخاب شده
              </p>
            </div>
          </div>
          <button
            onClick={() => { if (!running) onClose(); }}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
            aria-label="بستن"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!result ? (
          <>
            <p className="text-sm text-slate-600 mt-4">
              این عمل برگه‌ها را حذف می‌کند و URL آن‌ها از سایت برداشته می‌شود. برای تأیید، عبارت{' '}
              <span className="font-mono font-bold text-rose-600">حذف</span> را تایپ کنید:
            </p>
            <input
              dir="rtl"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              disabled={running}
              placeholder="حذف"
              className="mt-3 w-full px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 border-slate-200 focus:border-rose-400 focus:ring-rose-500/20 disabled:opacity-60"
            />

            {progress && (
              <div className="mt-4">
                <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
                  <span className="flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    در حال حذف...
                  </span>
                  <span>{toPersianDigits(progress.done)} / {toPersianDigits(progress.total)}</span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-rose-500 rounded-full transition-all duration-200"
                    style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%` }}
                  />
                </div>
              </div>
            )}
            {/* __MORE__ */}
            <div className="flex items-center justify-end gap-2 mt-5">
              <button
                onClick={() => { if (!running) onClose(); }}
                disabled={running}
                className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-xl transition-colors disabled:opacity-50"
              >
                انصراف
              </button>
              <button
                onClick={handleDelete}
                disabled={running || !confirmReady}
                className="inline-flex items-center gap-2 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-sm font-medium rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Trash2 className="w-4 h-4" />
                حذف
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="mt-4 flex items-center gap-2 text-sm">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              <span className="font-medium text-slate-700">
                {toPersianDigits(result.success)} برگه با موفقیت حذف شد
              </span>
            </div>

            {result.failed.length > 0 && (
              <div className="mt-4">
                <p className="text-xs font-medium text-rose-600 mb-2">
                  {toPersianDigits(result.failed.length)} مورد ناموفق — برای بررسی لازم است:
                </p>
                <div className="max-h-40 overflow-y-auto border border-rose-100 rounded-xl divide-y divide-rose-50">
                  {result.failed.map((f) => (
                    <div key={f.name + f.error} className="px-3 py-2 text-xs">
                      <p className="font-medium text-slate-700">{f.name}</p>
                      <p className="text-rose-500 mt-0.5">{f.error}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end mt-5">
              <button
                onClick={() => onDone(result)}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-xl transition-colors"
              >
                بستن
              </button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body
  );
}