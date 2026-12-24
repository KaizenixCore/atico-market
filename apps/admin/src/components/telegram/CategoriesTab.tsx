import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, RefreshCw } from 'lucide-react';
import { getCategories } from '@/lib/medusa-client';
import { telegramApi } from '@/lib/telegram-api';
import { cn } from '@/lib/utils';
import { toPersianDigits } from '@/lib/format';

interface FlatCategory {
  id: string;
  name: string;
  depth: number;
}

function flatten(
  nodes: Array<{ id: string; name?: string; category_children?: unknown[] }>,
  depth = 0,
  out: FlatCategory[] = []
): FlatCategory[] {
  for (const c of nodes || []) {
    out.push({ id: c.id, name: c.name || c.id, depth });
    if (Array.isArray(c.category_children) && c.category_children.length) {
      flatten(c.category_children as any, depth + 1, out);
    }
  }
  return out;
}

interface CategoriesTabProps {
  notify: (message: string, type?: 'success' | 'error') => void;
}

export function CategoriesTab({ notify }: CategoriesTabProps) {
  const [all, setAll] = useState<FlatCategory[]>([]);
  const [enabled, setEnabled] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [cats, toggles] = await Promise.all([
        getCategories(),
        telegramApi.getCategories(),
      ]);
      setAll(flatten(cats));
      setEnabled(
        new Set(toggles.categories.filter((c) => c.enabled).map((c) => c.id))
      );
    } catch (err: any) {
      notify(err?.message || 'خطا در دریافت دسته‌بندی‌ها', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter((c) => c.name.toLowerCase().includes(q));
  }, [all, query]);

  const handleToggle = async (cat: FlatCategory, current: boolean) => {
    setSavingId(cat.id);
    // به‌روزرسانی خوش‌بینانه
    setEnabled((prev) => {
      const next = new Set(prev);
      if (current) next.delete(cat.id);
      else next.add(cat.id);
      return next;
    });
    try {
      await telegramApi.setCategory(cat.id, cat.name, !current);
      notify(
        current ? `دستهٔ «${cat.name}» غیرفعال شد` : `دستهٔ «${cat.name}» فعال شد`
      );
    } catch (err: any) {
      setEnabled((prev) => {
        const next = new Set(prev);
        if (current) next.add(cat.id);
        else next.delete(cat.id);
        return next;
      });
      notify(err?.message || 'خطا در تغییر وضعیت دسته', 'error');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl card-shadow border border-slate-100 p-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 justify-between">
          <p className="text-sm text-slate-600 leading-relaxed">
            محصولاتی که هنگام ایجاد در این دسته‌ها (و زیردسته‌ها) باشند،
            به صف ارسال افزوده می‌شوند.{' '}
            <span className="font-bold text-indigo-600">
              {toPersianDigits(enabled.size)}
            </span>{' '}
            دستهٔ فعال.
          </p>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="جستجوی دسته…"
                className="pr-9 pl-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-400"
              />
            </div>
            <button
              type="button"
              onClick={load}
              className="p-2 rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50 transition-colors"
              title="بروزرسانی"
            >
              <RefreshCw className={cn('w-4 h-4', loading && 'animate-spin')} />
            </button>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl card-shadow border border-slate-100 overflow-hidden">
        {loading ? (
          <p className="p-8 text-center text-slate-400">در حال بارگذاری…</p>
        ) : filtered.length === 0 ? (
          <p className="p-8 text-center text-slate-400">دسته‌ای یافت نشد</p>
        ) : (
          <div className="max-h-[540px] overflow-y-auto divide-y divide-slate-50">
            {filtered.map((cat) => {
              const active = enabled.has(cat.id);
              const saving = savingId === cat.id;
              return (
                <div
                  key={cat.id}
                  className={cn(
                    'flex items-center justify-between gap-3 px-4 py-3',
                    active && 'bg-emerald-50/40'
                  )}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      style={{ marginRight: `${cat.depth * 18}px` }}
                      className="text-slate-300 text-xs flex-shrink-0"
                    >
                      {cat.depth > 0 ? '└' : ''}
                    </span>
                    <p className="text-sm text-slate-700 truncate">{cat.name}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={active}
                    disabled={saving}
                    onClick={() => handleToggle(cat, active)}
                    className={cn(
                      'relative w-11 h-6 flex-shrink-0 rounded-full transition-all duration-200',
                      active ? 'bg-emerald-500' : 'bg-slate-200',
                      saving && 'opacity-60 cursor-wait'
                    )}
                  >
                    <span
                      className={cn(
                        'absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow-sm transition-transform duration-200',
                        active && 'translate-x-5'
                      )}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}