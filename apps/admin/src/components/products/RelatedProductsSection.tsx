import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, Loader2, Plus, X, ChevronUp, ChevronDown, FolderTree, AlertTriangle, Link, Link2Off } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { MedusaProduct } from '@/types/medusa';
import { adminApiFetch, type RelatedMode } from '@/lib/medusa-client';

/**
 * Related Products management section (C5.3).
 *
 * Controlled component: the parent owns `mode` and the ordered `selected` ids
 * so create/edit persistence can happen once a stable product id exists.
 *
 * - Search: product title / SKU / id via the existing admin product endpoint.
 * - Selection is multi, ordered, removable, reorderable; the current product
 *   and duplicates can never be selected.
 */
export interface RelatedProductsSectionProps {
  mode: RelatedMode;
  onModeChange: (mode: RelatedMode) => void;
  /** Ordered manual target product ids. */
  selected: string[];
  onSelectedChange: (ids: string[]) => void;
  /** Current product id to exclude from search. */
  excludeProductId?: string;
  /** Server summaries for hydration (edit mode). */
  hydratedMeta?: Map<string, { title: string; thumbnail: string | null }>;
  disabled?: boolean;
}

const MODES: Array<{ id: RelatedMode; label: string }> = [
  { id: 'automatic', label: 'خودکار' },
  { id: 'manual', label: 'دستی' },
  { id: 'hybrid', label: 'ترکیبی (پیشنهادی)' },
];

const MODE_HELP: Record<RelatedMode, string> = {
  hybrid: 'در حالت ترکیبی، ابتدا انتخاب‌های دستی و سپس پیشنهادهای خودکار نمایش داده می‌شوند.',
  manual: 'فقط محصولاتی که به‌صورت دستی انتخاب کرده‌اید نمایش داده می‌شوند.',
  automatic: 'پیشنهادها به‌صورت خودکار بر اساس دسته‌بندی، برند و ویژگی‌ها انتخاب می‌شوند.',
};

export function RelatedProductsSection({
  mode,
  onModeChange,
  selected,
  onSelectedChange,
  excludeProductId,
  hydratedMeta,
  disabled = false,
}: RelatedProductsSectionProps) {
  const [searchInput, setSearchInput] = useState('');
  const [results, setResults] = useState<MedusaProduct[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestSeq = useRef(0);
  const [meta, setMeta] = useState<Map<string, { title: string; thumbnail: string | null }>>(
    () => new Map(hydratedMeta || [])
  );

  const selectedSet = useMemo(() => new Set(selected), [selected]);

  useEffect(() => {
    if (hydratedMeta) {
      setMeta((prev) => new Map([...prev, ...hydratedMeta]));
    }
  }, [hydratedMeta]);

  // Debounced search with stale-response protection.
  useEffect(() => {
    const q = searchInput.trim();
    if (!q) {
      setResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const timer = window.setTimeout(async () => {
      const seq = ++requestSeq.current;
      try {
        const res = await adminApiFetch<{ products: MedusaProduct[]; count: number }>(
          '/admin/products',
          { params: { q, limit: 20 } }
        );
        if (seq === requestSeq.current) {
          setResults(res.products || []);
          setError(null);
        }
      } catch (e) {
        if (seq === requestSeq.current) {
          setError('دریافت محصولات مرتبط ناموفق بود. دوباره تلاش کنید.');
        }
      } finally {
        if (seq === requestSeq.current) setSearching(false);
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const addProduct = (id: string, productMeta?: { title: string; thumbnail: string | null }) => {
    if (disabled || selectedSet.has(id)) return;
    if (productMeta) {
      setMeta((prev) => {
        if (prev.has(id)) return prev;
        const next = new Map(prev);
        next.set(id, productMeta);
        return next;
      });
    }
    onSelectedChange([...selected, id]);
  };

  const removeProduct = (id: string) => {
    if (disabled) return;
    onSelectedChange(selected.filter((s) => s !== id));
  };

  const move = (index: number, delta: -1 | 1) => {
    if (disabled) return;
    const next = [...selected];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    onSelectedChange(next);
  };

  const visibleResults = results.filter(
    (p) =>
      (!excludeProductId || p.id !== excludeProductId) &&
      !selectedSet.has(p.id) &&
      p.status === 'published'
  );

const selectMeta = (id: string) => meta.get(id);

  return (
    <div className="bg-white rounded-2xl p-6 card-shadow space-y-4">
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 rounded-xl bg-orange-50 flex items-center justify-center">
          <Link className="w-4 h-4 text-orange-600" />
        </div>
        <h3 className="text-base font-semibold text-slate-800">محصولات مرتبط</h3>
        {selected.length > 0 && (
          <span className="mr-auto text-xs bg-orange-600 text-white px-2 py-0.5 rounded-full font-bold">
            {selected.length} انتخاب
          </span>
        )}
      </div>

      {/* Mode selector */}
      <div className="flex flex-wrap gap-2">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            disabled={disabled}
            onClick={() => onModeChange(m.id)}
            aria-pressed={mode === m.id}
            className={cn(
              'px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors focus-visible:outline-2 focus-visible:outline-orange-500',
              mode === m.id
                ? 'bg-orange-600 text-white border-orange-600'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-orange-50'
            )}
          >
            {m.label}
          </button>
        ))}
      </div>
      <p className="text-xs text-slate-500 flex items-center gap-1">
        <AlertTriangle className="w-3.5 h-3.5 text-orange-400" />
        {MODE_HELP[mode]}
      </p>
      {error && <p className="text-xs text-rose-600">{error}</p>}

      {/* Search */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
        <input
          value={searchInput}
          disabled={disabled}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="جستجو با عنوان، SKU یا شناسه محصول…"
          className="w-full px-3.5 py-2.5 pr-10 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-400"
        />
        {searching && (
          <Loader2 className="w-4 h-4 text-orange-500 absolute left-3 top-1/2 animate-spin -translate-y-1/2" />
        )}
      </div>

      {/* Search results */}
      {searchInput.trim() && (
        <div className="max-h-52 overflow-y-auto border border-slate-100 rounded-xl p-2 space-y-1">
          {searching ? (
            <p className="text-xs text-slate-400 p-2">در حال جستجو...</p>
          ) : visibleResults.length === 0 ? (
            <p className="text-xs text-slate-400 p-2">محصولی با این مشخصات پیدا نشد.</p>
          ) : (
            visibleResults.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={disabled}
                onClick={() => addProduct(p.id, { title: p.title, thumbnail: p.thumbnail ?? null })}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-right text-sm text-slate-700 hover:bg-orange-50 transition-colors focus-visible:outline-2 focus-visible:outline-orange-500"
              >
                {p.thumbnail ? (
                  <img src={p.thumbnail} alt="" className="w-8 h-8 shrink-0 rounded-md object-contain bg-slate-100" />
                ) : (
                  <span className="w-8 h-8 shrink-0 grid place-items-center rounded-md bg-slate-100 text-slate-300">
                    <FolderTree className="w-4 h-4" />
                  </span>
                )}
                <span className="truncate">{p.title}</span>
                <span className="max-w-[110px] truncate text-[9px] font-mono text-slate-400" dir="ltr">
                  {p.id}
                </span>
                <Plus className="w-4 h-4 text-orange-500 mr-auto shrink-0" />
              </button>
            ))
          )}
        </div>
      )}
{/* Selected list */}
      {selected.length === 0 ? (
        <p className="text-xs text-slate-400">هنوز محصولی انتخاب نشده است.</p>
      ) : (
        <ol className="space-y-1.5">
          {selected.map((id, index) => {
            const m = selectMeta(id);
            return (
              <li
                key={id}
                data-product-id={id}
                className="flex items-center gap-2 rounded-xl border border-slate-100 bg-slate-50 px-2.5 py-2"
              >
                <span className="w-5 h-5 shrink-0 grid place-items-center rounded-md bg-slate-200 text-[10px] font-bold text-slate-500">
                  {index + 1}
                </span>
                {m?.thumbnail ? (
                  <img src={m.thumbnail} alt="" className="w-8 h-8 shrink-0 rounded-md object-contain bg-white border border-slate-100" />
                ) : (
                  <span className="w-8 h-8 shrink-0 grid place-items-center rounded-md bg-slate-100 text-slate-300">
                    <FolderTree className="w-4 h-4" />
                  </span>
                )}
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-slate-700">
                    {m?.title || 'محصول انتخاب‌شده'}
                  </span>
                  <span className="block max-w-[220px] truncate text-[9px] font-mono text-slate-400" dir="ltr">
                    {id}
                  </span>
                </span>
                <span className="mr-auto flex items-center gap-0.5">
                  <button
                    type="button"
                    disabled={disabled || index === 0}
                    onClick={() => move(index, -1)}
                    aria-label="انتقال به بالا"
                    className="w-7 h-7 grid place-items-center rounded-md text-slate-400 hover:bg-white hover:text-slate-700 disabled:opacity-30"
                  >
                    <ChevronUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={disabled || index === selected.length - 1}
                    onClick={() => move(index, 1)}
                    aria-label="انتقال به پایین"
                    className="w-7 h-7 grid place-items-center rounded-md text-slate-400 hover:bg-white hover:text-slate-700 disabled:opacity-30"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => removeProduct(id)}
                    aria-label="حذف"
                    className="w-7 h-7 grid place-items-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-500"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </span>
              </li>
            );
          })}
        </ol>
      )}

      <p className="text-xs text-slate-400 flex items-center gap-1">
        <Link2Off className="w-3.5 h-3.5" />
        ترتیب از بالا به پایین، ترتیب نمایش در فروشگاه است. محصول فعلی قابل انتخاب نیست.
      </p>
    </div>
  );
}