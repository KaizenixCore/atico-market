import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Search, Power, Trash2, Pencil } from 'lucide-react';
import {
  createCategory,
  updateCategory,
  deleteCategory,
} from '@/lib/medusa-client';
import { cn } from '@/lib/utils';
import { toPersianDigits } from '@/lib/format';
import type { MedusaCategory } from '@/types/medusa';
import {
  normalizeFa,
  collectDescendantIds,
  countDirectChildren,
  countProducts,
} from './category-utils';

interface CategoryEditModalProps {
  mode: 'create' | 'edit';
  /** در حالت edit: دسته‌ی ویرایش‌شونده */
  category: MedusaCategory | null;
  /** همه‌ی گره‌ها برای انتخابگر والد */
  categories: MedusaCategory[];
  /** مسیر کامل هر دسته */
  pathById: Map<string, string>;
  onClose: () => void;
  /** بعد از موفقیت — والد refetch کامل می‌کند */
  onSaved: () => void;
}

function makeSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^\w-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function FocusTrap({ children }: { children: React.ReactNode }) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const focusables = el.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    el.addEventListener('keydown', onKey);
    return () => el.removeEventListener('keydown', onKey);
  }, []);

  return <div ref={containerRef}>{children}</div>;
}

export function CategoryEditModal({
  mode,
  category,
  categories,
  pathById,
  onClose,
  onSaved,
}: CategoryEditModalProps) {
  const isEdit = mode === 'edit';

  const [name, setName] = useState(category?.name ?? '');
  const [handle, setHandle] = useState(category?.handle ?? '');
  const [handleOverride, setHandleOverride] = useState(Boolean(category?.handle));
  const [description, setDescription] = useState(category?.description ?? '');
  const [isActive, setIsActive] = useState(category?.is_active ?? true);
  const [parentId, setParentId] = useState<string>(category?.parent_category_id ?? '');
  const [parentQuery, setParentQuery] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showHandleWarn, setShowHandleWarn] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);

  // قفل اسکرول body
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  // فوکوس اولیه روی نام
  useEffect(() => {
    nameInputRef.current?.focus();
  }, []);

  // dirty — اگر فرم تغییر کرده باشد
  const isDirty =
    name !== (category?.name ?? '') ||
    description !== (category?.description ?? '') ||
    isActive !== (category?.is_active ?? true) ||
    parentId !== (category?.parent_category_id ?? '');

  const handleClose = () => {
    if (isDirty && !confirmClose) {
      setConfirmClose(true);
      return;
    }
    onClose();
  };

  // همه‌ی idهایی که نباید والد انتخاب شوند: خودش + همه‌ی نوادگانش (Cycle Guard UI)
  const forbiddenParentIds = useMemo(() => {
    const set = new Set<string>();
    if (isEdit && category) {
      set.add(category.id);
      collectDescendantIds(category).forEach((id) => set.add(id));
      // نوادگانی که فقط از parent_category links پیدا می‌شوند هم حذف شوند
      for (const c of categories) {
        let cur: string | undefined = c.parent_category_id;
        let guard = 0;
        while (cur && guard < 100) {
          if (cur === category.id) {
            set.add(c.id);
            break;
          }
          cur = categories.find((x) => x.id === cur)?.parent_category_id;
          guard++;
        }
      }
    }
    return set;
  }, [isEdit, category, categories]);

  // لیست والدهای مجاز با مسیر کامل — قابل جستجو با normalizeFa
  const availableParents = useMemo(() => {
    const q = normalizeFa(parentQuery);
    const out: MedusaCategory[] = [];
    for (const c of categories) {
      if (forbiddenParentIds.has(c.id)) continue;
      if (q && !normalizeFa(c.name ?? '').includes(q) && !normalizeFa(pathById.get(c.id) ?? '').includes(q)) {
        continue;
      }
      out.push(c);
    }
    return out.sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '', 'fa'));
  }, [categories, forbiddenParentIds, parentQuery, pathById]);

  // Cycle Guard قبل از submit — پیمایش به بالا تا ۱۰۰ تکرار
  const validateCycle = (candidateParentId: string): boolean => {
    if (!isEdit || !category || !candidateParentId) return true;
    let cur: string | undefined = candidateParentId;
    let guard = 0;
    while (cur && guard < 100) {
      if (cur === category.id) {
        return false;
      }
      cur = categories.find((x) => x.id === cur)?.parent_category_id;
      guard++;
    }
    return true;
  };

  const handleNameChange = (v: string) => {
    setName(v);
    if (!isEdit && !handleOverride) {
      setHandle(makeSlug(v));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError('نام باید حداقل ۲ کاراکتر باشد.');
      return;
    }
    if (!validateCycle(parentId)) {
      setError('چرخه: نمی‌توانید این دسته را زیرمجموعه‌ی خودش یا نوادگانش قرار دهید.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      if (isEdit && category) {
        // فقط فیلدهای تغییرکرده (diff) — نه کل آبجکت
        const diff: Record<string, unknown> = {};
        if (name.trim() !== category.name) diff.name = name.trim();
        if (handle.trim() !== category.handle && handleOverride) diff.handle = handle.trim();
        if (description.trim() !== (category.description ?? '')) diff.description = description.trim();
        if (isActive !== category.is_active) diff.is_active = isActive;
        const targetParent = parentId || null;
        if (targetParent !== (category.parent_category_id ?? null)) diff.parent_category_id = targetParent;
        if (Object.keys(diff).length > 0) {
          await updateCategory(category.id, diff);
        }
      } else {
        await createCategory({
          name: name.trim(),
          handle: handle.trim() || undefined,
          description: description.trim() || undefined,
          is_active: isActive,
          is_internal: false,
          parent_category_id: parentId || null,
        });
      }
      onSaved();
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'خطا در ذخیره‌ی دسته‌بندی';
      setError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeactivate = async () => {
    if (!category) return;
    setIsSubmitting(true);
    setError(null);
    try {
      await updateCategory(category.id, { is_active: false });
      onSaved();
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'خطا در غیرفعال‌سازی';
      setError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!category) return;
    // ✅ چک Backend — قبل از فرستادن DELETE، اگر محتوا دارد اصلاً نده
    const childrenCount = countDirectChildren(category);
    const productsCount = countProducts(category);
    if (childrenCount > 0 || productsCount > 0) {
      setError('حذف دسته‌ی دارای محتوا مجاز نیست. ابتدا زیردسته‌ها/محصولات را منتقل کنید.');
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      await deleteCategory(category.id);
      onSaved();
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'خطا در حذف دسته‌بندی';
      setError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const childrenCount = category ? countDirectChildren(category) : 0;
  const productsCount = category ? countProducts(category) : 0;
  const canDelete = isEdit && category && childrenCount === 0 && productsCount === 0;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isEdit ? 'ویرایش دسته‌بندی' : 'دسته‌بندی جدید'}
    >
      {/* backdrop */}
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={handleClose} />

      <FocusTrap>
        <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] flex flex-col">
          {/* header */}
          <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 flex-shrink-0">
            <h3 className="text-base font-semibold text-slate-800">
              {isEdit ? 'ویرایش دسته‌بندی' : 'دسته‌بندی جدید'}
            </h3>
            <button
              onClick={handleClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
              aria-label="بستن"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
            {error && (
              <div className="px-3 py-2 bg-rose-50 border border-rose-100 rounded-xl text-rose-700 text-sm">
                {error}
              </div>
            )}

            {/* نام */}
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-700">نام دسته‌بندی <span className="text-rose-500">*</span></label>
              <input
                ref={nameInputRef}
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="مثال: پوشاک ورزشی"
                required
                minLength={2}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
              />
            </div>

            {/* handle */}
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-700">شناسه (Slug / Handle)</label>
              <div className="flex items-center gap-2">
                <input
                  value={handle}
                  onChange={(e) => { setHandle(e.target.value); setHandleOverride(true); }}
                  disabled={isEdit && !handleOverride}
                  placeholder="sports-clothing"
                  dir="ltr"
                  className={cn(
                    'flex-1 min-w-0 text-left font-mono text-sm px-3.5 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400',
                    isEdit && !handleOverride && 'bg-slate-50 text-slate-400'
                  )}
                  title={handle}
                />
                {isEdit && !handleOverride && (
                  <button
                    type="button"
                    onClick={() => {
                      setHandleOverride(true);
                      setShowHandleWarn(true);
                    }}
                    className="flex-shrink-0 text-[10px] text-indigo-600 hover:text-indigo-800 bg-white px-2 py-1.5 rounded-lg border border-indigo-200 whitespace-nowrap"
                  >
                    تغییر
                  </button>
                )}
              </div>
              {handle && (
                <p className="text-xs text-slate-400 truncate font-mono" dir="ltr" title={handle}>
                  {handle}
                </p>
              )}
              {showHandleWarn && (
                <p className="text-xs text-amber-600">
                  ⚠️ تغییر شناسه، آدرس این دسته در فروشگاه را عوض می‌کند و لینک‌های قبلی ۴۰۴ می‌شوند.
                </p>
              )}
            </div>

            {/* والد — انتخابگر جستجوپذیر با مسیر کامل */}
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-700">دسته‌ی والد (زیرمجموعه)</label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  value={parentQuery}
                  onChange={(e) => setParentQuery(e.target.value)}
                  placeholder="جستجوی دسته‌ی والد..."
                  className="w-full pr-9 pl-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
                />
              </div>
              <select
                value={parentId}
                onChange={(e) => setParentId(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 bg-white"
              >
                <option value="">— بدون والد (دسته اصلی) —</option>
                {availableParents.map((p) => (
                  <option key={p.id} value={p.id}>
                    {pathById.get(p.id) ?? p.name}
                  </option>
                ))}
              </select>
              <p className="text-xs text-slate-400">
                {availableParents.length > 0
                  ? `${toPersianDigits(availableParents.length)} والد قابل انتخاب`
                  : 'هیچ والد مجازی موجود نیست'}
              </p>
            </div>

            {/* توضیحات */}
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-700">توضیحات</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 resize-none"
              />
            </div>

            {/* فعال */}
            <div className="space-y-2">
              <label className="flex items-center justify-between cursor-pointer p-3 rounded-xl bg-slate-50 border border-slate-100">
                <div>
                  <p className="text-sm font-medium text-slate-700">فعال</p>
                  <p className="text-xs text-slate-400 mt-0.5">دسته‌بندی در فروشگاه نمایش داده شود</p>
                </div>
                <div className="relative">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-10 h-6 bg-slate-200 peer-checked:bg-emerald-600 rounded-full transition-colors" />
                  <div className="absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform peer-checked:translate-x-4" />
                </div>
              </label>

              {/* is_internal — فقط نمایش */}
              {category?.is_internal && (
                <p className="text-xs text-violet-600 bg-violet-50 border border-violet-100 rounded-lg px-3 py-2">
                  🔒 این دسته «مخفی از فروشگاه» است (is_internal). منطق آن تغییر نمی‌کند.
                </p>
              )}
            </div>

            {/* ناحیه‌ی حذف (فقط edit) */}
            {isEdit && category && (
              <div className="pt-2 border-t border-slate-100">
                {childrenCount > 0 || productsCount > 0 ? (
                  <div className="space-y-3">
                    <div className="px-3 py-2.5 bg-amber-50 border border-amber-200 rounded-xl text-sm text-amber-800">
                      این دسته {childrenCount > 0 ? `${toPersianDigits(childrenCount)} زیردسته` : ''}
                      {childrenCount > 0 && productsCount > 0 ? ' و ' : ''}
                      {productsCount > 0 ? `${toPersianDigits(productsCount)} محصول متصل` : ''} دارد.
                      برای حفظ یکپارچگی داده، حذف دسته‌های دارای محتوا مجاز نیست. می‌توانید آن را
                      غیرفعال کنید (قابل بازگشت) یا ابتدا زیردسته‌ها/محصولات را منتقل کنید.
                    </div>
                    <button
                      type="button"
                      onClick={handleDeactivate}
                      disabled={isSubmitting}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-slate-800 text-white text-sm font-medium rounded-xl hover:bg-slate-900 transition-colors disabled:opacity-50"
                    >
                      <Power className="w-4 h-4" />
                      غیرفعال کن
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleDelete}
                    disabled={isSubmitting || !canDelete}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 border border-rose-300 text-rose-600 text-sm font-medium rounded-xl hover:bg-rose-50 transition-colors disabled:opacity-50"
                  >
                    <Trash2 className="w-4 h-4" />
                    حذف دسته (بدون محتوا)
                  </button>
                )}
              </div>
            )}

            {/* دکمه‌ها */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={isSubmitting || name.trim().length < 2}
                className="inline-flex items-center gap-2 px-5 py-2 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    در حال ذخیره...
                  </>
                ) : (
                  <>
                    <Pencil className="w-4 h-4" />
                    ذخیره
                  </>
                )}
              </button>
            </div>
          </form>

          {/* مودال تأیید بستن در حالت dirty */}
          {confirmClose && (
            <div className="absolute inset-0 z-10 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="bg-white rounded-xl shadow-2xl w-full max-w-sm p-5">
                <h4 className="text-sm font-semibold text-slate-800 mb-2">تغییرات ذخیره‌نشده دارید</h4>
                <p className="text-sm text-slate-500 mb-4">آیا از فرم خارج می‌شوید؟ تغییرات از بین می‌روند.</p>
                <div className="flex items-center justify-end gap-3">
                  <button
                    onClick={() => setConfirmClose(false)}
                    className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-xl"
                  >
                    انصراف
                  </button>
                  <button
                    onClick={onClose}
                    className="px-4 py-2 text-sm text-rose-600 hover:bg-rose-50 rounded-xl"
                  >
                    خارج شو
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </FocusTrap>
    </div>,
    document.body
  );
}