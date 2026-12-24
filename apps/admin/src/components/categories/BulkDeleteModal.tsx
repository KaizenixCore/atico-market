import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Trash2, AlertTriangle, X } from 'lucide-react';
import { deleteCategory } from '@/lib/medusa-client';
import { toPersianDigits } from '@/lib/format';
import type { MedusaCategory } from '@/types/medusa';
import { countProducts } from './category-utils';

interface BulkDeleteModalProps {
  selected: MedusaCategory[];
  allNodes: MedusaCategory[];
  onClose: () => void;
  onDone: (result: { success: number; failed: Array<{ name: string; error: string }> }) => void;
}

function collectDescendantIdsFlat(rootId: string, allNodes: MedusaCategory[]): Set<string> {
  const ids = new Set<string>();
  const walk = (id: string) => {
    for (const c of allNodes) {
      if (c.parent_category_id === id && !ids.has(c.id)) {
        ids.add(c.id);
        walk(c.id);
      }
    }
  };
  walk(rootId);
  return ids;
}

export function BulkDeleteModal({ selected, allNodes, onClose, onDone }: BulkDeleteModalProps) {
  const [confirmText, setConfirmText] = useState('');
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  const { totalDescendants, totalProducts, allToDelete } = useMemo(() => {
    const seen = new Set<string>();
    const toDelete: MedusaCategory[] = [];
    const products = new Set<string>();

    const addWithDescendants = (cat: MedusaCategory) => {
      if (seen.has(cat.id)) return;
      seen.add(cat.id);
      toDelete.push(cat);
      collectDescendantIdsFlat(cat.id, allNodes).forEach((id) => {
        if (!seen.has(id)) {
          seen.add(id);
          const d = allNodes.find((n) => n.id === id);
          if (d) toDelete.push(d);
        }
      });
    };

    selected.forEach(addWithDescendants);
    toDelete.forEach((c) => { if (countProducts(c) > 0) products.add(c.id); });

    return {
      totalDescendants: toDelete.length - selected.length,
      totalProducts: products.size,
      allToDelete: toDelete,
    };
  }, [selected, allNodes]);

  const totalCount = allToDelete.length;
  const needsTyping = totalCount > 5 || totalProducts > 0;
  const canConfirm = !needsTyping || confirmText.trim() === 'حذف';

  const orderedForDelete = useMemo(() => {
    const depth = new Map<string, number>();
    const computeDepth = (id: string): number => {
      if (depth.has(id)) return depth.get(id)!;
      const cat = allNodes.find((n) => n.id === id);
      if (!cat?.parent_category_id) { depth.set(id, 0); return 0; }
      const d = computeDepth(cat.parent_category_id) + 1;
      depth.set(id, d);
      return d;
    };
    return [...allToDelete].sort((a, b) => computeDepth(b.id) - computeDepth(a.id));
  }, [allToDelete, allNodes]);

  const handleDelete = async () => {
    if (!canConfirm || running) return;
    setRunning(true);
    setProgress({ done: 0, total: orderedForDelete.length });

    let success = 0;
    const failed: Array<{ name: string; error: string }> = [];
    let index = 0;

    const queue = [...orderedForDelete];
    const workers = Array.from({ length: Math.min(3, queue.length) }, async () => {
      while (index < queue.length) {
        const cat = queue[index++];
        try {
          await deleteCategory(cat.id);
          success++;
        } catch (err) {
          failed.push({ name: cat.name, error: err instanceof Error ? err.message : 'خطا' });
        }
        setProgress({ done: index, total: queue.length });
      }
    });

    await Promise.all(workers);
    setRunning(false);
    onDone({ success, failed });
  };

  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={running ? undefined : onClose} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 flex-shrink-0">
          <h3 className="text-base font-semibold text-slate-800 flex items-center gap-2">
            <Trash2 className="w-4 h-4 text-rose-600" />
            تأیید حذف گروهی
          </h3>
          <button onClick={onClose} disabled={running} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors disabled:opacity-40" aria-label="بستن">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 overflow-y-auto flex-1">
          <div className="space-y-2">
            <p className="text-sm text-slate-700">
              <span className="font-semibold">{toPersianDigits(selected.length)}</span> دسته انتخاب‌شده
            </p>
            {totalDescendants > 0 && (
              <p className="text-sm text-slate-600">
                به‌همراه <span className="font-semibold">{toPersianDigits(totalDescendants)}</span> زیردسته
              </p>
            )}
            {totalProducts > 0 && (
              <p className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                ⚠️ {toPersianDigits(totalProducts)} دسته به محصول متصل است — حذف آن‌ها محصولات را بی‌دسته می‌کند.
              </p>
            )}
          </div>

          <div className="max-h-40 overflow-y-auto border border-slate-100 rounded-xl divide-y divide-slate-50">
            {allToDelete.map((c) => (
              <div key={c.id} className="px-3 py-2 text-sm text-slate-600 flex items-center gap-2">
                <FolderIcon />
                {c.name}
                {countProducts(c) > 0 && (
                  <span className="text-xs text-rose-500">({toPersianDigits(countProducts(c))} محصول)</span>
                )}
              </div>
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
              <p className="text-xs text-slate-500 text-center">
                {toPersianDigits(progress.done)} از {toPersianDigits(progress.total)} در حال حذف...
              </p>
            </div>
          ) : (
            <>
              {needsTyping && (
                <div className="space-y-1.5">
                  <label className="text-sm text-slate-600">
                    برای تأیید، کلمه‌ی <span className="font-mono text-rose-600">حذف</span> را تایپ کنید:
                  </label>
                  <input
                    value={confirmText}
                    onChange={(e) => setConfirmText(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-400"
                    placeholder="حذف"
                  />
                </div>
              )}
              <div className="flex items-center justify-end gap-3 pt-2">
                <button onClick={onClose} disabled={running} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-xl transition-colors disabled:opacity-50">
                  انصراف
                </button>
                <button
                  onClick={handleDelete}
                  disabled={!canConfirm}
                  className="inline-flex items-center gap-2 px-5 py-2 bg-rose-600 text-white text-sm font-medium rounded-xl hover:bg-rose-700 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  حذف {toPersianDigits(totalCount)} دسته
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

/** آیکون کوچک پوشه — بدون lucide اضافی */
function FolderIcon() {
  return (
    <span className="w-4 h-4 rounded bg-slate-100 flex items-center justify-center flex-shrink-0">
      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-slate-400">
        <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
      </svg>
    </span>
  );
}