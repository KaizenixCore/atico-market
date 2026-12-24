import React, { useEffect, useState } from 'react';
import {
  Plus, RefreshCw, Trash2, Check, ChevronDown, FolderTree,
} from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { Skeleton } from '@/components/shared/LoadingState';
import { BlogSubnav } from '@/components/content/blog/BlogSubnav';
import { useToast, ToastViewport } from '@/components/ui/Toast';
import {
  getBlogCategories,
  createBlogCategory,
  updateBlogCategory,
  deleteBlogCategory,
} from '@/lib/medusa-client';
import { generateSlug } from '@/lib/slug-helper';
import { toPersianDigits } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { AdminBlogCategory } from '@/types/blog';

const inputCls = (err?: boolean) =>
  cn(
    'w-full px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all',
    err
      ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-500/20'
      : 'border-slate-200 focus:border-indigo-400 focus:ring-indigo-500/20'
  );

/**
 * G48 — category manager (/content/blog/categories).
 * Add / inline-edit / order (sort_order) / soft-delete. Same visual language
 * as the rest of the content engine.
 */
export function BlogCategoriesPage() {
  const { pushToast, toasts } = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [categories, setCategories] = useState<AdminBlogCategory[]>([]);

  // Create form
  const [createTitle, setCreateTitle] = useState('');
  const [createSlug, setCreateSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getBlogCategories();
      setCategories(res.categories || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت دسته‌ها');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const handleCreateTitle = (value: string) => {
    setCreateTitle(value);
    if (!slugTouched) setCreateSlug(generateSlug(value));
  };

  const handleCreate = async () => {
    const title = createTitle.trim();
    if (!title) {
      pushToast('عنوان دسته الزامی است', 'error');
      return;
    }
    const slug = createSlug.trim() || generateSlug(title);
    if (!slug) {
      pushToast('slug الزامی است', 'error');
      return;
    }
    setSaving(true);
    try {
      await createBlogCategory({ title, slug });
      pushToast('دسته ساخته شد', 'success');
      setCreateTitle('');
      setCreateSlug('');
      setSlugTouched(false);
      await load();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'خطا در ایجاد دسته', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRename = async (id: string, patch: { title?: string; slug?: string; sortOrder?: number }) => {
    try {
      await updateBlogCategory(id, patch);
      pushToast('تغییرات ذخیره شد', 'success');
      await load();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'خطا در ذخیره', 'error');
    }
  };

  const handleDelete = async (category: AdminBlogCategory) => {
    if (!window.confirm(`دستهٔ «${category.title}» حذف شود؟ پست‌های آن بی‌دسته می‌مانند.`)) return;
    try {
      await deleteBlogCategory(category.id);
      pushToast('دسته حذف شد', 'success');
      await load();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'خطا در حذف دسته', 'error');
    }
  };
return (
    <div className="space-y-6">
      <PageHeader title="دسته‌های وبلاگ" subtitle={`${toPersianDigits(categories.length)} دسته`}>
        <button
          onClick={() => void load()}
          className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 transition-colors"
          aria-label="بارگذاری مجدد"
        >
          <RefreshCw className={cn('w-4 h-4', loading && 'animate-spin')} />
        </button>
      </PageHeader>

      <BlogSubnav />

      {/* Create form */}
      <div className="rounded-2xl border border-slate-100 bg-white p-5">
        <div className="flex items-center justify-between gap-2 mb-4">
          <h2 className="text-sm font-bold text-slate-800">افزودن دستهٔ جدید</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label htmlFor="blog-cat-title" className="block text-xs font-medium text-slate-600 mb-1">عنوان</label>
            <input
              id="blog-cat-title"
              value={createTitle}
              onChange={(e) => handleCreateTitle(e.target.value)}
              placeholder="مثلاً: راهنمای خرید"
              className={inputCls(false)}
            />
          </div>
          <div>
            <label htmlFor="blog-cat-slug" className="block text-xs font-medium text-slate-600 mb-1">Slug</label>
            <input
              id="blog-cat-slug"
              value={createSlug}
              onChange={(e) => {
                setCreateSlug(e.target.value);
                setSlugTouched(true);
              }}
              placeholder="buying-guide"
              dir="ltr"
              className={cn(inputCls(false), 'font-mono text-left placeholder:text-right')}
            />
          </div>
          <div>
            <label htmlFor="blog-cat-order" className="block text-xs font-medium text-slate-600 mb-1">ترتیب (از کوچک به بزرگ)</label>
            <input
              id="blog-cat-order"
              type="number"
              min={0}
              value={String(categories.length + 1)}
              className={cn(inputCls(false), 'cursor-pointer')}
              disabled
              aria-label="ترتیب ـ کمی بعد از ذخیرهٔ دسته جدا شود"
            />
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2 justify-end">
          <button
            onClick={() => void handleCreate()}
            disabled={saving}
            data-testid="create-blog-category-button"
            className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors shadow-sm disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            افزودن دسته
          </button>
        </div>
      </div>

      {/* List */}
      <div className="rounded-2xl border border-slate-100 bg-white overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-right">
              <th className="px-4 py-3 text-xs font-semibold text-slate-500">ترتیب</th>
              <th className="px-4 py-3 text-xs font-semibold text-slate-500">دسته</th>
              <th className="px-4 py-3 text-xs font-semibold text-slate-500">پست‌ها</th>
              <th className="px-4 py-3 w-16" />
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 3 }).map((_, i) => (
                <tr key={i} className="border-b border-slate-50">
                  {[0, 1, 2, 3].map((j) => (
                    <td key={j} className="px-4 py-3.5"><Skeleton className="h-4 w-full" /></td>
                  ))}
                </tr>
              ))
            ) : error ? (
              <tr><td colSpan={4} className="px-4 py-10"><ErrorState message={error} onRetry={() => void load()} className="py-6" /></td></tr>
            ) : categories.length === 0 ? (
              <tr><td colSpan={4} className="px-4 py-10"><EmptyState
                title="دسته‌ای ساخته نشده است"
                description="دستهٔ اول را بسازید تا پست‌ها دسته‌بندی شوند."
              /></td></tr>
            ) : (
              categories.map((category) => (
                <CategoryRow
                  key={category.id}
                  category={category}
                  onSave={handleRename}
                  onDelete={() => void handleDelete(category)}
                />
              ))
            )}
          </tbody>
        </table>
      </div>

      <ToastViewport toasts={toasts} />
    </div>
  );
}
// ─── Row ──────────────────────────────────────────────────────────────────────
function CategoryRow({
  category,
  onSave,
  onDelete,
}: {
  category: AdminBlogCategory;
  onSave: (id: string, patch: { title?: string; slug?: string; sortOrder?: number }) => Promise<void>;
  onDelete: () => void;
}) {
  const [title, setTitle] = useState(category.title);
  const [slug, setSlug] = useState(category.slug);
  const [sortOrder, setSortOrder] = useState(String(category.sort_order));
  const [saving, setSaving] = useState(false);

  const changed =
    title.trim() !== (category.title || '') ||
    slug.trim() !== (category.slug || '') ||
    Number(sortOrder) !== Number(category.sort_order);

  const handleSave = async () => {
    if (saving || !changed) return;
    if (!title.trim()) {
      window.alert('عنوان دسته نمی‌تواند خالی باشد');
      return;
    }
    const nextSlug = slug.trim() || generateSlug(title);
    if (!nextSlug) {
      window.alert('slug الزامی است');
      return;
    }
    setSaving(true);
    try {
      await onSave(category.id, {
        title: title.trim() !== category.title ? title.trim() : undefined,
        slug: nextSlug !== category.slug ? nextSlug : undefined,
        sortOrder: Number(sortOrder) !== Number(category.sort_order) ? Number(sortOrder) : undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <tr className="border-b border-slate-50 hover:bg-slate-50/40 transition-colors">
      <td className="px-4 py-3">
        <input
          type="number"
          min={0}
          value={sortOrder}
          onChange={(e) => setSortOrder(e.target.value)}
          aria-label={`ترتیب ${category.title}`}
          className="w-20 px-2 py-1.5 text-xs border rounded-lg bg-white text-slate-700 cursor-pointer border-slate-200 focus:outline-none focus:ring-2 focus:border-indigo-400 focus:ring-indigo-500/20"
        />
      </td>
      <td className="px-4 py-3">
        <div className="flex flex-col sm:flex-row gap-2 items-start sm:items-center min-w-0">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-label={`عنوان ${category.title}`}
            className="flex-1 min-w-[160px] px-3 py-2 text-sm border rounded-xl bg-white text-slate-800 border-slate-200 focus:outline-none focus:ring-2 focus:border-indigo-400 focus:ring-indigo-500/20"
          />
          <input
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            aria-label={`Slug ${category.title}`}
            dir="ltr"
            className="flex-1 min-w-[160px] px-3 py-2 text-sm font-mono text-left border rounded-xl bg-white text-slate-700 border-slate-200 focus:outline-none focus:ring-2 focus:border-indigo-400 focus:ring-indigo-500/20"
          />
        </div>
        {category.description && (
          <p className="text-xs text-slate-400 mt-1 truncate">{category.description}</p>
        )}
      </td>
      <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
        {toPersianDigits(category.post_count || 0)} پست
        {typeof category.published_count === 'number' && (
          <span className="text-slate-400"> ({toPersianDigits(category.published_count)} منتشر)</span>
        )}
      </td>
      <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-end gap-1.5">
          <button
            onClick={() => void handleSave()}
            disabled={saving || !changed}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors disabled:opacity-40"
            aria-label={`ذخیرهٔ ${title || category.title}`}
          >
            <Check className="w-3.5 h-3.5" />
            ذخیره
          </button>
          <button
            onClick={onDelete}
            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 transition-colors"
            aria-label={`حذف ${title || category.title}`}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </td>
    </tr>
  );
}