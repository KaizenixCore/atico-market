import React, { useEffect, useMemo, useState } from 'react';
import {
  FolderTree,
  Plus,
  RefreshCw,
  ChevronDown,
  ChevronLeft,
  Edit,
  Trash2,
  MoreHorizontal,
  Folder,
  FolderOpen,
  Search,
  X,
} from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import {
  getCategories,
  createCategory,
  updateCategory,
  deleteCategory,
} from '@/lib/medusa-client';
import { CategoryEditModal } from '@/components/categories/CategoryEditModal';
import { BulkDeleteModal } from '@/components/categories/BulkDeleteModal';
import { formatDate, toPersianDigits } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { MedusaCategory, CreateCategoryPayload } from '@/types/medusa';

// ─── تبدیل نام فارسی به slug انگلیسی ─────────────────────────────
function makeSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^\w-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

// ─── نرمال‌سازی فارسی برای جستجو (روی هر دو طرف مقایسه اعمال می‌شود) ───
function normalizeFa(s: string): string {
  return s
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\u200c/g, '')
    .replace(/[\u064B-\u0652]/g, '')
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

// ─── ردیف مسطح (Flat Row) — بازگشتی نیست، همه‌ی مسطح‌سازی در useMemo ───

interface CategoryRowProps {
  category: MedusaCategory;
  depth: number;
  isExpanded: boolean;
  isSelected: boolean;
  isCheckboxIndeterminate: boolean;
  onToggle: (id: string) => void;
  onToggleSelect: (id: string) => void;
  onEdit: (cat: MedusaCategory) => void;
  onDelete: (cat: MedusaCategory) => void;
  /** مسیر کامل در حالت جستجو (اگر null باشد، حالت درختی است) */
  shownPath?: string | null;
  /** عبارت جستجو برای highlight (فقط در حالت جستجو) */
  highlightQuery?: string;
}

function CategoryRow({ category, depth, isExpanded, isSelected, isCheckboxIndeterminate, onToggle, onToggleSelect, onEdit, onDelete, shownPath, highlightQuery }: CategoryRowProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  const hasChildren = Boolean(category.category_children && category.category_children.length > 0);
  const showChevron = shownPath == null;
  const hasSelectedChild = hasChildren && isCheckboxIndeterminate;

  // highlight نام در حالت جستجو
  const renderName = () => {
    if (!highlightQuery || shownPath == null) return category.name;
    const q = normalizeFa(highlightQuery);
    if (!q) return category.name;
    const idx = normalizeFa(category.name).indexOf(q);
    if (idx === -1) return category.name;
    const before = category.name.slice(0, idx);
    const match = category.name.slice(idx, idx + highlightQuery.length);
    const after = category.name.slice(idx + highlightQuery.length);
    return <>{before}<mark className="bg-yellow-200 text-slate-900 rounded-sm px-0.5">{match}</mark>{after}</>;
  };

  return (
    <div
      onClick={() => onEdit(category)}
      onKeyDown={(e) => { if (e.key === 'Enter') onEdit(category); }}
      role="button"
      tabIndex={0}
      className={cn(
        'flex items-center gap-3 px-4 py-3 hover:bg-slate-50 transition-colors border-b border-slate-50 group select-none cursor-pointer',
      )}
      style={{ paddingRight: `${16 + depth * 20}px` }}
    >
      {/* Checkbox — انتخاب گروهی (کلیک روی آن مودال را باز نمی‌کند) */}
      <input
        type="checkbox"
        checked={isSelected}
        ref={(el) => { if (el) el.indeterminate = hasSelectedChild; }}
        onClick={(e) => e.stopPropagation()}
        onChange={() => onToggleSelect(category.id)}
        className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 flex-shrink-0 cursor-pointer"
        aria-label={`انتخاب ${category.name}`}
      />

      {/* Expand Toggle — باز/بسته‌کردن فرزندان (در حالت جستجو مخفی) */}
      <button
        onClick={(e) => { e.stopPropagation(); if (hasChildren && showChevron) onToggle(category.id); }}
        disabled={!showChevron || !hasChildren}
        className={cn(
          'w-6 h-6 flex items-center justify-center rounded-lg transition-colors flex-shrink-0 shrink-0',
          hasChildren && showChevron ? 'text-slate-500 hover:bg-slate-200 cursor-pointer' : 'text-transparent cursor-default'
        )}
      >
        {hasChildren && showChevron && (
          isExpanded
            ? <ChevronDown className="w-3.5 h-3.5" />
            : <ChevronLeft className="w-3.5 h-3.5" />
        )}
      </button>

      {/* Folder Icon */}
      <div className={cn(
        'w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0',
        depth === 0 ? 'bg-indigo-50' : 'bg-slate-100'
      )}>
        {hasChildren
          ? <FolderOpen className={cn('w-4 h-4', depth === 0 ? 'text-indigo-600' : 'text-slate-500')} />
          : <Folder className={cn('w-4 h-4', depth === 0 ? 'text-indigo-600' : 'text-slate-500')} />
        }
      </div>

      {/* Name & Handle */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <p className="font-medium text-slate-800 text-sm">{renderName()}</p>
          {!category.is_active && (
            <span className="text-xs px-1.5 py-0.5 bg-slate-100 text-slate-500 rounded-full">
              غیرفعال
            </span>
          )}
          {category.is_internal && (
            <span className="text-xs px-1.5 py-0.5 bg-violet-50 text-violet-600 rounded-full">
              داخلی
            </span>
          )}
        </div>
        {shownPath != null ? (
          <p className="text-xs text-slate-400 mt-0.5 truncate" dir="rtl">{shownPath}</p>
        ) : (
          <p className="text-xs text-slate-400 mt-0.5 font-mono">{category.handle}</p>
        )}
      </div>

      {/* Children Count — تعداد فرزندان مستقیم */}
      {hasChildren && (
        <span className="text-xs text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full flex-shrink-0 hidden sm:inline">
          {toPersianDigits(category.category_children!.length)} زیردسته
        </span>
      )}

      {/* Status */}
      <span className={cn(
        'text-xs font-medium px-2 py-0.5 rounded-full flex-shrink-0 hidden sm:inline',
        category.is_active
          ? 'bg-emerald-50 text-emerald-700'
          : 'bg-slate-100 text-slate-500'
      )}>
        {category.is_active ? 'فعال' : 'غیرفعال'}
      </span>

      {/* Created at */}
      <span className="text-xs text-slate-400 flex-shrink-0 hidden lg:block">
        {formatDate(category.created_at)}
      </span>

      {/* Actions */}
      <div className="relative flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
        <button
          onClick={(e) => { e.stopPropagation(); setMenuOpen(!menuOpen); }}
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition-colors"
        >
          <MoreHorizontal className="w-4 h-4" />
        </button>
        {menuOpen && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
            <div className="absolute left-0 top-8 w-40 bg-white rounded-xl shadow-lg border border-slate-100 z-20 overflow-hidden">
              <div className="p-1">
                <button
                  onClick={() => { onEdit(category); setMenuOpen(false); }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 rounded-lg"
                >
                  <Edit className="w-3.5 h-3.5 text-slate-400" />
                  ویرایش
                </button>
              </div>
              <div className="border-t border-slate-100 p-1">
                <button
                  onClick={() => { onDelete(category); setMenuOpen(false); }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-rose-600 hover:bg-rose-50 rounded-lg"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  حذف
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ─── ابزارهای کمکی درخت ──────────────────────────────────────────────────────

const MAX_DEPTH = 10;

const isRoot = (c: MedusaCategory): boolean =>
  c.parent_category_id === null ||
  c.parent_category_id === undefined ||
  c.parent_category_id === '';

const byRank = (a: MedusaCategory, b: MedusaCategory): number =>
  (a.rank ?? 0) - (b.rank ?? 0) ||
  (a.name ?? '').localeCompare(b.name ?? '', 'fa');

interface CategoryRowData {
  category: MedusaCategory;
  depth: number;
}

// ─── Main Page ─────────────────────────────────────────────────────────────────

const EXPANDED_STORAGE_KEY = 'category-tree-expanded';
const PAGE_SIZE_STORAGE_KEY = 'category-page-size';
const PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const;
const DEFAULT_PAGE_SIZE = 20;

// TODO: اگر تعداد دسته‌ها از ۵۰۰ گذشت، جستجو و صفحه‌بندی باید سمت سرور برود.

export function CategoriesPage() {
  const [categories, setCategories] = useState<MedusaCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingCategory, setEditingCategory] = useState<MedusaCategory | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(() => {
    const stored = localStorage.getItem(PAGE_SIZE_STORAGE_KEY);
    const n = stored ? Number(stored) : NaN;
    return PAGE_SIZE_OPTIONS.includes(n as (typeof PAGE_SIZE_OPTIONS)[number]) ? n : DEFAULT_PAGE_SIZE;
  });
  // ─── حالت انتخاب گروهی ───
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showBulkDelete, setShowBulkDelete] = useState(false);
  const [bulkResult, setBulkResult] = useState<{ success: number; failed: Array<{ name: string; error: string }> } | null>(null);
  const [bulkRunning, setBulkRunning] = useState(false);
  const [deactivateWithChildren, setDeactivateWithChildren] = useState(true);

  const fetchCategories = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getCategories();
      setCategories(data);

      // 🚨 پیش‌فرض: اگر localStorage خالی بود، همه‌ی ریشه‌ها باز باشند
      setExpandedIds((prev) => {
        if (prev.size > 0) return prev;
        const stored = localStorage.getItem(EXPANDED_STORAGE_KEY);
        if (stored) {
          try {
            return new Set<string>(JSON.parse(stored) as string[]);
          } catch {
            return new Set<string>();
          }
        }
        const rootIds = data.filter(isRoot).map((r) => r.id);
        return new Set<string>(rootIds);
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت دسته‌بندی‌ها');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchCategories(); }, []);

  const handleDelete = async (cat: MedusaCategory) => {
    if (cat.category_children && cat.category_children.length > 0) {
      alert('این دسته‌بندی دارای زیردسته است. ابتدا زیردسته‌ها را حذف کنید.');
      return;
    }

    if (!window.confirm(`آیا مطمئن هستید که می‌خواهید دسته‌بندی «${cat.name}» را حذف کنید؟`)) {
      return;
    }

    try {
      await deleteCategory(cat.id);
      await fetchCategories();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'خطا در حذف دسته‌بندی';
      alert(`حذف ناموفق: ${msg}`);
    }
  };

  const handleEdit = (cat: MedusaCategory) => {
    setEditingCategory(cat);
    setShowFormModal(true);
  };

  const handleFormSaved = () => {
    fetchCategories();
  };

  // ─── باز/بسته کردن گره (با ذخیره در localStorage) ───
  const toggleNode = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      try {
        localStorage.setItem(EXPANDED_STORAGE_KEY, JSON.stringify([...next]));
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  // 🚨 جستجوی debounce شده (کلاینت‌ساید، بدون ارسال q به API)
  const [debouncedQuery, setDebouncedQuery] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(search), 250);
    return () => clearTimeout(t);
  }, [search]);

  // گارد ۱: با تغییر جستجو → صفحه به ۱ برگردد
  useEffect(() => { setPage(1); }, [debouncedQuery, pageSize]);

  // ─── زنجیره‌ی محاسبه: allNodes → filtered → roots → paged → visibleRows ───
  // هیچ‌کدام در بدنه‌ی رندر mutate نمی‌شوند (درس فاز ۱.۶)

  // ۱) همه‌ی گره‌ها به صورت flat یکتا (برای جستجو و آمار)
  const allNodes = useMemo<MedusaCategory[]>(() => {
    const seen = new Set<string>();
    const out: MedusaCategory[] = [];
    const walk = (list: MedusaCategory[]) => {
      for (const c of list) {
        if (!c?.id) continue;
        if (seen.has(c.id)) continue;
        seen.add(c.id);
        out.push(c);
        if (c.category_children && c.category_children.length > 0) {
          walk(c.category_children);
        }
      }
    };
    walk(categories);
    return out;
  }, [categories]);

  // مسیر کامل هر دسته (برای نمایش در حالت جستجو)
  const pathById = useMemo<Map<string, string>>(() => {
    const map = new Map<string, string>();
    const byId = new Map(allNodes.map((c) => [c.id, c]));
    const findChain = (c: MedusaCategory, seen: Set<string>): string[] => {
      if (seen.has(c.id)) return [c.name];
      seen.add(c.id);
      if (c.parent_category_id && byId.has(c.parent_category_id)) {
        return [...findChain(byId.get(c.parent_category_id)!, seen), c.name];
      }
      return [c.name];
    };
    for (const n of allNodes) {
      map.set(n.id, findChain(n, new Set()).join(' › '));
    }
    return map;
  }, [allNodes]);

  // ۲) فیلتر جستجو (کلاینت‌ساید، روی name و handle)
  const isSearching = debouncedQuery.trim().length > 0;
  const filtered = useMemo<MedusaCategory[]>(() => {
    if (!isSearching) return allNodes;
    const q = normalizeFa(debouncedQuery.trim());
    if (!q) return allNodes;
    return allNodes.filter((c) =>
      normalizeFa(c.name || '').includes(q) ||
      normalizeFa(c.handle || '').includes(q)
    );
  }, [allNodes, debouncedQuery, isSearching]);

  // ۳) ریشه‌ها (فقط در حالت غیرجستجو استفاده می‌شود)
  const roots = useMemo<MedusaCategory[]>(() => {
    return categories.filter(isRoot).sort(byRank);
  }, [categories]);

  // ۴) آمار روی کل درخت (بدون فیلتر صفحه‌بندی)
  const totalCategories = allNodes.length;
  const activeCategories = allNodes.filter((c) => c.is_active).length;
  const inactiveCategories = allNodes.filter((c) => !c.is_active).length;

  // ۵) واحد صفحه‌بندی = ریشه. در حالت جستجو = نتایج مسطح
  const searchTotal = isSearching ? filtered.length : 0;
  const rootsTotal = isSearching ? 0 : roots.length;
  const paginateCount = isSearching ? searchTotal : rootsTotal;

  // «همه» → صفحه‌بندی عملاً غیرفعال می‌شود (یک صفحه‌ی بزرگ)
  const effectivePageSize = Number.isFinite(pageSize) ? pageSize : Number.MAX_SAFE_INTEGER;

  const totalPages = Math.max(1, Math.ceil(paginateCount / effectivePageSize));

  // گارد ۳: اگر page > totalPages شد (بعد از فیلتر/حذف)، به آخرین صفحه clamp کن
  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  // گارد ۳ (مقدار): به آخرین صفحه‌ی معتبر clamp کن
  const safePage = Math.min(page, totalPages);

  // ۶) ریشه‌های صفحه‌ی فعلی (یا همه نتایج جستجو در حالت جستجو)
  const pagedItems = useMemo<MedusaCategory[]>(() => {
    const list = isSearching ? filtered : roots;
    if (list.length === 0) return [];
    const start = (safePage - 1) * effectivePageSize;
    return list.slice(start, start + effectivePageSize);
  }, [isSearching, filtered, roots, safePage, effectivePageSize]);

  // ۷) ردیف‌های قابل نمایش
  //    - حالت درخت: مسطح‌سازی از ریشه‌های صفحه‌ی فعلی با احترام به expandedIds
  //    - حالت جستجو: ردیف مسطح با مسیر کامل، بدون ترتیب درختی
  const rows = useMemo<CategoryRowData[]>(() => {
    const out: CategoryRowData[] = [];
    const visited = new Set<string>(); // 🚨 داخل useMemo — StrictMode-safe
    let dupCount = 0;

    if (isSearching) {
      // نتایج جستجو: لیست مسطح (همه depth=0)، مسیر کامل زیر نام
      for (const cat of pagedItems) {
        if (!cat?.id) continue;
        if (visited.has(cat.id)) { dupCount++; continue; }
        visited.add(cat.id);
        out.push({ category: cat, depth: 0 });
      }
    } else {
      const walk = (list: MedusaCategory[], depth: number) => {
        if (depth > MAX_DEPTH) {
          console.warn('[categories] max depth reached', depth);
          return;
        }
        for (const cat of [...list].sort(byRank)) {
          if (!cat?.id) continue;
          if (visited.has(cat.id)) { dupCount++; continue; }
          visited.add(cat.id);
          out.push({ category: cat, depth });
          const children = cat.category_children ?? [];
          if (children.length > 0 && expandedIds.has(cat.id)) {
            walk(children, depth + 1);
          }
        }
      };
      walk(pagedItems, 0);
    }

    if (dupCount > 0) console.warn('[categories] skipped duplicates:', dupCount);
    return out;
  }, [isSearching, pagedItems, expandedIds]);

  // عملیات تغییر page size با ذخیره در localStorage
  const changePageSize = (size: number) => {
    setPageSize(size);
    try { localStorage.setItem(PAGE_SIZE_STORAGE_KEY, String(size)); } catch { /* ignore */ }
  };

  // عملیات تغییر جستجو با بازگردانی صفحه به ۱
  const changeSearch = (value: string) => {
    setSearch(value);
  };

  // ─── عملیات انتخاب گروهی ───
  const selectedCategories = useMemo(
    () => allNodes.filter((c) => selectedIds.has(c.id)),
    [allNodes, selectedIds]
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // انتخاب همه‌ی دسته‌های صفحه‌ی فعلی + نوادگانشان
  const selectAllPage = () => {
    const ids = new Set<string>();
    const addTree = (cat: MedusaCategory) => {
      if (ids.has(cat.id)) return;
      ids.add(cat.id);
      for (const child of cat.category_children ?? []) addTree(child);
    };
    const items = isSearching ? filtered : pagedItems;
    for (const c of items) addTree(c as MedusaCategory);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => next.add(id));
      return next;
    });
  };

  const clearSelection = () => setSelectedIds(new Set());

  // شاخص انتخاب همه: اگر همه‌ی ردیف‌های صفحه انتخاب شده‌اند
  const pageIds = useMemo(() => {
    const ids = new Set<string>();
    const addTree = (cat: MedusaCategory) => {
      if (ids.has(cat.id)) return;
      ids.add(cat.id);
      for (const child of cat.category_children ?? []) addTree(child);
    };
    const items = isSearching ? filtered : pagedItems;
    for (const c of items) addTree(c as MedusaCategory);
    return ids;
  }, [isSearching, filtered, pagedItems]);

  const allPageSelected = pageIds.size > 0 && [...pageIds].every((id) => selectedIds.has(id));
  const somePageSelected = [...pageIds].some((id) => selectedIds.has(id));

  const handleHeaderCheckbox = () => {
    if (allPageSelected) {
      // حذف فقط دسته‌های این صفحه از انتخاب
      setSelectedIds((prev) => {
        const next = new Set(prev);
        pageIds.forEach((id) => next.delete(id));
        return next;
      });
    } else {
      selectAllPage();
    }
  };

  // غیرفعال‌سازی گروهی (با گزینه‌ی فرزندان)
  const handleBulkDeactivate = async () => {
    if (bulkRunning || selectedCategories.length === 0) return;
    setBulkRunning(true);
    let success = 0;
    const failed: Array<{ name: string; error: string }> = [];
    const targets = selectedCategories.map((c) => c.id);
    if (deactivateWithChildren) {
      // فرزندان را هم اضافه کن
      for (const cat of selectedCategories) {
        for (const n of allNodes) {
          let cur: string | undefined = n.parent_category_id;
          let guard = 0;
          while (cur && guard < 100) {
            if (targets.includes(cur)) { targets.push(n.id); break; }
            cur = allNodes.find((x) => x.id === cur)?.parent_category_id;
            guard++;
          }
        }
      }
    }
    const unique = [...new Set(targets)];
    for (const id of unique) {
      const cat = allNodes.find((n) => n.id === id);
      if (!cat) continue;
      try {
        await updateCategory(id, { is_active: false });
        success++;
      } catch (err) {
        failed.push({ name: cat.name, error: err instanceof Error ? err.message : 'خطا' });
      }
    }
    setBulkRunning(false);
    setBulkResult({ success, failed });
    clearSelection();
    fetchCategories();
  };

  // فعال‌سازی گروهی
  const handleBulkActivate = async () => {
    if (bulkRunning || selectedCategories.length === 0) return;
    setBulkRunning(true);
    let success = 0;
    const failed: Array<{ name: string; error: string }> = [];
    for (const cat of selectedCategories) {
      try {
        await updateCategory(cat.id, { is_active: true });
        success++;
      } catch (err) {
        failed.push({ name: cat.name, error: err instanceof Error ? err.message : 'خطا' });
      }
    }
    setBulkRunning(false);
    setBulkResult({ success, failed });
    clearSelection();
    fetchCategories();
  };

  // پاک کردن انتخاب‌ها هنگام تغییر صفحه/جستجو (قابل مذاکره: هشدار)
  useEffect(() => {
    if (selectedIds.size > 0 && (debouncedQuery !== search)) {
      clearSelection();
    }
  }, [debouncedQuery, search, selectedIds]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="دسته‌بندی‌ها"
        subtitle={`${toPersianDigits(totalCategories)} دسته‌بندی در فروشگاه`}
      >
        <button
          onClick={fetchCategories}
          className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 transition-colors"
        >
          <RefreshCw className={cn('w-4 h-4', loading && 'animate-spin')} />
        </button>
        <button
          onClick={() => { setEditingCategory(null); setShowFormModal(true); }}
          className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors shadow-sm"
        >
          <Plus className="w-4 h-4" />
          دسته‌بندی جدید
        </button>
      </PageHeader>

      {/* Stats */}
      <div className="grid grid-cols-4 gap-3">
        {[
          { label: 'کل دسته‌بندی‌ها', value: toPersianDigits(totalCategories), color: 'text-slate-800' },
          { label: 'دسته اصلی', value: toPersianDigits(roots.length), color: 'text-indigo-700' },
          { label: 'فعال', value: toPersianDigits(activeCategories), color: 'text-emerald-700' },
          { label: 'غیرفعال', value: toPersianDigits(inactiveCategories), color: 'text-rose-600' },
        ].map((stat) => (
          <div key={stat.label} className="bg-white rounded-xl p-4 card-shadow text-center">
            <p className={cn('text-xl font-bold', stat.color)}>{stat.value}</p>
            <p className="text-xs text-slate-500 mt-0.5">{stat.label}</p>
          </div>
        ))}
      </div>

      {/* Category Tree */}
      <div className="bg-white rounded-2xl card-shadow overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-800">درخت دسته‌بندی</h3>
            <p className="text-xs text-slate-400 mt-0.5">ساختار سلسله‌مراتبی دسته‌بندی‌های محصولات</p>
          </div>
        </div>

        {/* Toolbar: جستجو + تعداد در صفحه */}
        <div className="px-4 py-3 border-b border-slate-100 flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => changeSearch(e.target.value)}
              placeholder="جستجوی دسته (نام یا شناسه)..."
              className="w-full pr-9 pl-8 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
            />
            {search && (
              <button
                onClick={() => changeSearch('')}
                className="absolute left-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 rounded-full"
                title="پاک کردن جستجو"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 text-sm text-slate-500">
            <span>تعداد در صفحه:</span>
            <select
              value={pageSize}
              onChange={(e) => changePageSize(Number(e.target.value))}
              className="px-2 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
            >
              {[...PAGE_SIZE_OPTIONS, 'all'].map((opt) => (
                <option key={String(opt)} value={opt === 'all' ? Infinity : opt}>
                  {opt === 'all' ? 'همه' : toPersianDigits(Number(opt))}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Table Header */}
        <div className="flex items-center gap-3 px-4 py-2.5 bg-slate-50 border-b border-slate-100">
          <input
            type="checkbox"
            checked={allPageSelected}
            ref={(el) => { if (el) el.indeterminate = somePageSelected && !allPageSelected; }}
            onChange={handleHeaderCheckbox}
            className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 flex-shrink-0 cursor-pointer"
            aria-label="انتخاب همه‌ی صفحه"
          />
          <div className="w-6" />
          <div className="w-8" />
          <p className="flex-1 text-xs font-semibold text-slate-500 uppercase tracking-wide">نام</p>
          <p className="text-xs font-semibold text-slate-500 uppercase hidden sm:block w-24 text-center">زیردسته</p>
          <p className="text-xs font-semibold text-slate-500 uppercase hidden sm:block w-16 text-center">وضعیت</p>
          <p className="text-xs font-semibold text-slate-500 uppercase hidden lg:block w-28 text-center">تاریخ</p>
          <div className="w-8" />
        </div>

        {loading ? (
          <div className="space-y-0">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 px-4 py-3 border-b border-slate-50">
                <div className="w-6 h-4 bg-slate-100 rounded animate-pulse" />
                <div className="w-8 h-8 bg-slate-100 rounded-lg animate-pulse" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-4 bg-slate-100 rounded w-1/4 animate-pulse" />
                  <div className="h-3 bg-slate-100 rounded w-1/6 animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={fetchCategories} />
        ) : rows.length === 0 && !isSearching ? (
          <EmptyState
            title="دسته‌بندی‌ای یافت نشد"
            description="هنوز هیچ دسته‌بندی‌ای برای نمایش وجود ندارد."
            icon={<FolderTree className="w-8 h-8 text-slate-400" />}
            action={
              <button
                onClick={() => { setEditingCategory(null); setShowFormModal(true); }}
                className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors"
              >
                <Plus className="w-4 h-4" />
                ایجاد دسته‌بندی
              </button>
            }
          />
        ) : rows.length === 0 && isSearching ? (
          <div className="px-4 py-10 text-center">
            <p className="text-sm text-slate-500">
              نتیجه‌ای برای «{search}» یافت نشد
            </p>
            <button
              onClick={() => changeSearch('')}
              className="mt-3 text-sm text-indigo-600 hover:text-indigo-800 font-medium"
            >
              پاک کردن جستجو
            </button>
          </div>
        ) : (
          <div>
            {rows.map(({ category, depth }) => (
              <CategoryRow
                key={category.id}
                category={category}
                depth={depth}
                isExpanded={expandedIds.has(category.id)}
                isSelected={selectedIds.has(category.id)}
                isCheckboxIndeterminate={somePageSelected}
                onToggle={toggleNode}
                onToggleSelect={toggleSelect}
                onEdit={handleEdit}
                onDelete={handleDelete}
                shownPath={isSearching ? pathById.get(category.id) ?? null : null}
                highlightQuery={isSearching ? debouncedQuery : undefined}
              />
            ))}
          </div>
        )}

        {/* Status + Pagination */}
        {!loading && !error && rows.length > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t border-slate-100">
            <p className="text-xs text-slate-500">
              {isSearching
                ? `${toPersianDigits(filtered.length)} نتیجه یافت شد`
                : `نمایش ${toPersianDigits(safePage === 1 ? 1 : (safePage - 1) * effectivePageSize + 1)} تا ${toPersianDigits(Math.min(safePage * effectivePageSize, rootsTotal))} از ${toPersianDigits(rootsTotal)} دسته اصلی (${toPersianDigits(totalCategories)} دسته کل)`}
            </p>
            {totalPages > 1 && (
              <div className="flex items-center gap-1 text-sm">
                <button
                  onClick={() => setPage(Math.max(1, safePage - 1))}
                  disabled={safePage <= 1}
                  className="px-2 py-1 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  قبلی
                </button>
                {Array.from({ length: totalPages }).map((_, i) => {
                  const p = i + 1;
                  // خلاصه‌سازی با … اگر بیش از ۷ صفحه بود
                  if (totalPages > 7 && p > 1 && p < totalPages && Math.abs(p - safePage) > 2) {
                    if (p === 2 || p === totalPages - 1) return <span key={p} className="px-1 text-slate-400">…</span>;
                    return null;
                  }
                  return (
                    <button
                      key={p}
                      onClick={() => setPage(p)}
                      className={cn(
                        'w-8 h-8 rounded-md text-sm transition-colors',
                        p === safePage ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                      )}
                    >
                      {toPersianDigits(p)}
                    </button>
                  );
                })}
                <button
                  onClick={() => setPage(Math.min(totalPages, safePage + 1))}
                  disabled={safePage >= totalPages}
                  className="px-2 py-1 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  بعدی
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bulk Action Bar — شناور پایین صفحه وقتی چیزی انتخاب شده */}
      {selectedIds.size > 0 && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 bg-slate-900 text-white rounded-2xl shadow-2xl px-5 py-3 flex flex-wrap items-center justify-center gap-4">
          <span className="text-sm font-medium">
            {toPersianDigits(selectedIds.size)} مورد انتخاب شده
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={handleBulkActivate}
              disabled={bulkRunning}
              className="px-3 py-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors disabled:opacity-50"
            >
              فعال‌سازی
            </button>
            <button
              onClick={handleBulkDeactivate}
              disabled={bulkRunning}
              className="px-3 py-1.5 text-xs bg-slate-700 hover:bg-slate-600 rounded-lg transition-colors disabled:opacity-50"
            >
              غیرفعال‌سازی
            </button>
            <button
              onClick={() => setShowBulkDelete(true)}
              disabled={bulkRunning}
              className="px-3 py-1.5 text-xs bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors disabled:opacity-50"
            >
              حذف
            </button>
            <button
              onClick={clearSelection}
              disabled={bulkRunning}
              className="px-3 py-1.5 text-xs text-slate-300 hover:text-white transition-colors disabled:opacity-50"
            >
              لغو انتخاب
            </button>
          </div>
        </div>
      )}

      {/* Bulk Delete Modal */}
      {showBulkDelete && (
        <BulkDeleteModal
          selected={selectedCategories}
          allNodes={allNodes}
          onClose={() => setShowBulkDelete(false)}
          onDone={(result) => {
            setShowBulkDelete(false);
            setBulkResult(result);
            clearSelection();
            fetchCategories();
          }}
        />
      )}

      {/* Bulk Result Modal */}
      {bulkResult && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setBulkResult(null)} />
          <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
            <h3 className="text-base font-semibold text-slate-800 mb-3">نتیجه‌ی عملیات گروهی</h3>
            <p className="text-sm text-slate-600 mb-4">
              <span className="font-semibold text-emerald-600">{toPersianDigits(bulkResult.success)}</span> موفق،{' '}
              <span className="font-semibold text-rose-600">{toPersianDigits(bulkResult.failed.length)}</span> ناموفق
            </p>
            {bulkResult.failed.length > 0 && (
              <div className="max-h-40 overflow-y-auto border border-slate-100 rounded-xl divide-y divide-slate-50 mb-4">
                {bulkResult.failed.map((f) => (
                  <div key={f.name} className="px-3 py-2 text-sm">
                    <p className="text-slate-700 font-medium">{f.name}</p>
                    <p className="text-rose-500 text-xs mt-0.5">{f.error}</p>
                  </div>
                ))}
              </div>
            )}
            <div className="flex items-center justify-end">
              <button
                onClick={() => setBulkResult(null)}
                className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
              >
                بستن
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create/Edit Modal — با Portal، انتخابگر والد و Cycle Guard */}
      {showFormModal && (
        <CategoryEditModal
          mode={editingCategory ? 'edit' : 'create'}
          category={editingCategory}
          categories={allNodes}
          pathById={pathById}
          onClose={() => { setShowFormModal(false); setEditingCategory(null); }}
          onSaved={() => { fetchCategories(); }}
        />
      )}
    </div>
  );
}
