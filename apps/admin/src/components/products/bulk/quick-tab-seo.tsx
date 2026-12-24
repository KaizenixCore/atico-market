/**
 * G61-S4c-B2e-8f/8k — quick Tab 5 «سئو و مرتبط».
 * Same form fields as the edit page (handle + lock, meta_title, meta_description,
 * RelatedProductsSection). 8k: ONLY the compact layout changed — slug|عنوان سئو
 * in one row, توضیحات متا|پیش‌نمایش گوگل beside each other, no URL section.
 */
import React, { useState } from 'react';
import { useFormContext } from 'react-hook-form';
import { Link2, Lock, Search, Unlock } from 'lucide-react';
import { cn, slugify } from '@/lib/utils';
import { QSection, QField, qInput } from './quick-ui';
import { sanitizeForJson } from './quick-product-core';
import { RelatedProductsSection } from '@/components/products/RelatedProductsSection';
import type { RelatedMode } from '@/lib/medusa-client';

export function QuickTabSeo({
  relatedMode,
  onRelatedModeChange,
  relatedSelected,
  onRelatedSelectedChange,
  relatedMeta,
  excludeProductId,
}: {
  relatedMode: RelatedMode;
  onRelatedModeChange: (m: RelatedMode) => void;
  relatedSelected: string[];
  onRelatedSelectedChange: (s: string[]) => void;
  relatedMeta: Map<string, { title: string; thumbnail: string | null }>;
  excludeProductId?: string;
}) {
  const { register, watch, setValue } = useFormContext();
  const title = watch('title') || '';
  const handle = watch('handle') || '';
  const metaTitle = watch('meta_title') || '';
  const metaDesc = watch('meta_description') || '';
  const shortDesc = watch('short_description') || '';
  const [slugLocked, setSlugLocked] = useState(!!handle);

  const syncSlug = () => {
    if (slugLocked) return;
    const s = slugify(title);
    if (s && /^[a-z0-9-]{2,}$/.test(s)) setValue('handle', sanitizeForJson(s) as string, { shouldDirty: true });
  };

  return (
    <div className="space-y-3">
      <QSection title="سئو و متا" icon={<Search size={14} />}>
        {/* Row 1 — Handle/Slug | عنوان سئو (*the* handle field, no side URL card) */}
        <div className="grid grid-cols-1 items-start gap-x-3 gap-y-2.5 md:grid-cols-2">
          <QField label="Handle / Slug" hint="از عنوان به‌صورت خودکار ساخته می‌شود" className="min-w-0">
            <div className="flex items-center gap-1.5">
              <input
                {...register('handle')}
                dir="ltr"
                onBlur={syncSlug}
                className={qInput}
                placeholder="my-product"
                aria-label="slug"
              />
              <button
                type="button"
                onClick={() => setSlugLocked((v) => !v)}
                title={slugLocked ? 'تولید خودکار غیرفعال است' : 'تولید خودکار از عنوان فعال است'}
                aria-label="قفل slug"
                className={cn(
                  'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors',
                  slugLocked ? 'border-slate-200 text-slate-400 hover:text-slate-600' : 'border-indigo-200 bg-indigo-50 text-indigo-600'
                )}
              >
                {slugLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
              </button>
            </div>
          </QField>
          <QField label="عنوان سئو" hint="حداکثر ۲۰۰ کاراکتر" className="min-w-0">
            <input
              {...register('meta_title')}
              className={qInput}
              placeholder="عنوان برای موتورهای جستجو"
              maxLength={200}
            />
            <span className="mt-0.5 block truncate text-left text-[10px] tabular-nums text-slate-400">
              {metaTitle.length} / 200
            </span>
          </QField>
        </div>

        {/* Row 2 — توضیحات متا | پیش‌نمایش گوگل */}
        <div className="mt-2.5 grid grid-cols-1 items-start gap-x-3 gap-y-2.5 md:grid-cols-2">
          <QField label="توضیحات متا" hint="حداکثر ۵۰۰ کاراکتر" className="min-w-0">
            <textarea
              {...register('meta_description')}
              rows={2}
              maxLength={500}
              className={cn(qInput, 'h-auto resize-none py-1.5')}
              placeholder="توضیحات برای نتایج جستجو"
            />
            <span className="mt-0.5 block truncate text-left text-[10px] tabular-nums text-slate-400">
              {metaDesc.length} / 500
            </span>
          </QField>

          <div className="min-w-0">
            <p className="mb-1 truncate text-[11px] font-medium text-slate-500" title="پیش‌نمایش نتیجهٔ گوگل — همین متن‌ها ایندکس می‌شوند">پیش‌نمایش گوگل</p>
            <div className="rounded-lg bg-white p-2 ring-1 ring-slate-200">
              <span className="truncate text-[11px] text-emerald-700">www.example.com</span>
              <span className="block truncate text-[14px] font-semibold text-indigo-700">
                {metaTitle.trim() ? metaTitle : title || 'عنوان محصول'}
              </span>
              <p className="truncate text-[11px] leading-4 text-slate-500">
                {metaDesc.trim() ? metaDesc : shortDesc || 'توضیحات کوتاه محصول در نتایج جستجو نمایش داده می‌شود.'}
              </p>
            </div>
          </div>
        </div>
      </QSection>

      {/* محصولات مرتبط — تمام‌عرض (same shared section/API) */}
      <QSection title="محصولات مرتبط" icon={<Link2 size={14} />}>
        <RelatedProductsSection
          mode={relatedMode}
          onModeChange={onRelatedModeChange}
          selected={relatedSelected}
          onSelectedChange={onRelatedSelectedChange}
          hydratedMeta={relatedMeta}
          excludeProductId={excludeProductId}
          disabled={false}
        />
      </QSection>
    </div>
  );
}
