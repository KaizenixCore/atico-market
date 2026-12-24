/**
 * G61-S4c-B2e-5 — Quick-modal PRESENTATION layer (quick-only).
 *
 * These are compact, quick-only primitives + tab bodies. They are NOT the edit-page
 * section components: they bind to the SAME form instance via `useFormContext()`
 * (registered by ProductForm's `<FormProvider>`) using the SAME field names, so the
 * official useForm/handleSubmit/onSubmit/API path and validation stay 100% untouched.
 */
import React, { useEffect, useRef } from 'react';
import { Controller, useFormContext } from 'react-hook-form';
import { cn } from '@/lib/utils';
import { autoPriceWrites, safeJson, sanitizeForJson, toLatinDigits } from './quick-product-core';

/* ─────────────────────────── primitives ─────────────────────────── */

/** Compact input chrome shared by every quick-ui control. */
export const qInput =
  'h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-[13px] text-slate-800 outline-none transition-colors placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/15 disabled:bg-slate-50 disabled:text-slate-400';

/** Section card: rounded-xl border bg-white p-3 + a single 28px header row. */
export function QSection({
  icon,
  title,
  right,
  className,
  children,
}: {
  icon?: React.ReactNode;
  title: string;
  right?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn('rounded-xl border border-slate-200 bg-white p-3', className)}>
      <div className="mb-2.5 flex h-7 items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          {icon && <span className="shrink-0 text-indigo-500">{icon}</span>}
          <h3 className="truncate text-[13px] font-semibold text-slate-800">{title}</h3>
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

/** Field wrapper: 11px label above, control slot, one-line error. NO helper paragraph. */
export function QField({
  label,
  error,
  hint,
  className,
  children,
}: {
  label?: string;
  error?: string;
  /** shown only as a tooltip (title) on the label — keeps rows one line tall */
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn('min-w-0', className)}>
      {label && (
        <label className="mb-1 block truncate text-[11px] font-medium text-slate-500" title={hint}>
          {label}
        </label>
      )}
      {children}
      {error && <p className="mt-0.5 truncate text-[11px] text-rose-600">{error}</p>}
    </div>
  );
}

/** Compact segmented control (h-8, pill). */
export function QSegmented<T extends string>({
  value,
  onChange,
  options,
  className,
  small,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  className?: string;
  small?: boolean;
}) {
  return (
    <div className={cn('inline-flex h-8 items-center rounded-lg bg-slate-100 p-0.5', small && 'h-7', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cn(
            'h-7 rounded-md px-3 text-[12px] font-bold transition-colors',
            small && 'h-6 px-2.5 text-[11px]',
            value === o.value ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Shared chrome for QMoney: suffix inside the field, live thousands separators. */
function QMoneyChrome({
  display,
  onRaw,
  suffix,
  suffixPad,
  maxWidth,
  disabled,
  className,
  invalid,
}: {
  display: string;
  onRaw: (raw: string) => void;
  suffix: string;
  suffixPad: string;
  maxWidth?: number;
  disabled?: boolean;
  className?: string;
  invalid?: boolean;
}) {
  return (
    <div className={cn('relative w-full', className)} style={{ maxWidth }}>
      <input
        dir="ltr"
        inputMode="numeric"
        disabled={disabled}
        value={display}
        onChange={(e) => onRaw(toLatinDigits(e.target.value).replace(/[^\d]/g, ''))}
        className={cn(
          qInput,
          `${suffixPad} text-left tabular-nums`,
          invalid && 'border-rose-300 focus:border-rose-400 focus:ring-rose-500/15'
        )}
      />
      <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">
        {suffix}
      </span>
    </div>
  );
}

/**
 * Money input: raw digits in the form (same as the edit page), thousands shown live.
 * Two modes: `name` = bind to a form field via useFormContext (the SAME name);
 * otherwise `value` + `onValueChange` = local/display-only state (e.g. purchase price).
 */
export function QMoney({
  name,
  value,
  onValueChange,
  suffix = 'تومان',
  suffixPad = 'pl-12',
  maxWidth = 170,
  disabled,
  className,
  invalid,
}: {
  name?: string;
  value?: number | string;
  onValueChange?: (raw: string) => void;
  suffix?: string;
  suffixPad?: string;
  maxWidth?: number;
  disabled?: boolean;
  className?: string;
  invalid?: boolean;
}) {
  const { control } = useFormContext();
  if (name) {
    return (
      <Controller
        name={name}
        control={control}
        render={({ field }) => {
          const raw = field.value == null ? '' : String(field.value).replace(/[^\d]/g, '');
          return (
            <QMoneyChrome
              display={raw ? Number(raw).toLocaleString('en-US') : ''}
              onRaw={(r) => field.onChange(sanitizeForJson(r) as string)}
              suffix={suffix}
              suffixPad={suffixPad}
              maxWidth={maxWidth}
              disabled={disabled}
              className={className}
              invalid={invalid}
            />
          );
        }}
      />
    );
  }
  const raw = value == null ? '' : String(value).replace(/[^\d]/g, '');
  return (
    <QMoneyChrome
      display={raw ? Number(raw).toLocaleString('en-US') : ''}
      onRaw={(r) => onValueChange?.(sanitizeForJson(r) as string)}
      suffix={suffix}
      suffixPad={suffixPad}
      maxWidth={maxWidth}
      disabled={disabled}
      className={className}
      invalid={invalid}
    />
  );
}

/** Compact toggle bound to a boolean form field. */
export function QSwitch({
  name,
  label,
  className,
}: {
  name: string;
  label?: string;
  className?: string;
}) {
  const { control } = useFormContext();
  return (
    <Controller
      name={name}
      control={control}
      render={({ field }) => (
        <label className={cn('inline-flex cursor-pointer select-none items-center gap-2', className)}>
          <button
            type="button"
            role="switch"
            aria-checked={!!field.value}
            onClick={() => field.onChange(!field.value)}
            className={cn('relative h-5 w-9 shrink-0 rounded-full transition-colors', field.value ? 'bg-indigo-600' : 'bg-slate-200')}
          >
            <span
              className={cn(
                'absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all',
                field.value ? 'right-0.5' : 'right-4'
              )}
            />
          </button>
          {label && <span className="text-[12px] font-medium text-slate-600">{label}</span>}
        </label>
      )}
    />
  );
}

/* ─────────────────────────── Tab 1 «اصلی» ─────────────────────────── */

import { useState } from 'react';
import { createBrand, type AdminBrand } from '@/lib/medusa-client';
import { QuickBrandDialog } from './quick-brand-dialog';
import { QuickGallery } from './quick-gallery';
import { useToast } from '@/components/ui/Toast';
import { Images, Package, Plus, X } from 'lucide-react';

export interface QuickVideoBundle {
  videos: { url: string; type?: string }[];
  newVideoUrl: string;
  setNewVideoUrl: (v: string) => void;
  showVideoEmbed: boolean;
  setShowVideoEmbed: (v: boolean) => void;
  embedSnippet: string;
  setEmbedSnippet: (v: string) => void;
  videoInputError: string | null;
  onAddVideo: () => void;
  onAddEmbed: () => void;
  onRemoveVideo: (i: number) => void;
}

export interface QuickTabMainProps {
  brands: { id: string; name: string; logo_url: string | null; description: string | null }[];
  brandsLoading: boolean;
  selectedBrandId: string;
  onBrandSelect: (id: string) => void;
  video: QuickVideoBundle;
}

/** Compact, collapsed-by-default video editor (additive; reuses ProductForm state). */
function QVideoList({ video }: { video: QuickVideoBundle }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-2 border-t border-slate-100 pt-2">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="text-[11px] font-medium text-indigo-600 hover:text-indigo-700"
      >
        {open ? '− بستن ویدیوها' : `+ افزودن ویدیو${video.videos.length ? ` (${video.videos.length})` : ''}`}
      </button>
      {open && (
        <div className="mt-2 space-y-2">
          <textarea
            value={video.newVideoUrl}
            onChange={(e) => video.setNewVideoUrl(e.target.value)}
            rows={2}
            dir="ltr"
            placeholder="لینک یوتیوب/آپارات یا کد جاسازی"
            className={cn(qInput, 'h-auto resize-none py-1.5 text-left font-mono text-[11px]')}
          />
          {video.videoInputError && <p className="text-[11px] text-rose-600">{video.videoInputError}</p>}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={video.onAddVideo}
              className="inline-flex h-7 items-center gap-1 rounded-lg bg-indigo-600 px-2.5 text-[11px] font-bold text-white hover:bg-indigo-700"
            >
              <Plus size={12} /> افزودن ویدیو
            </button>
            <button
              type="button"
              onClick={() => video.setShowVideoEmbed(!video.showVideoEmbed)}
              className="inline-flex h-7 items-center rounded-lg bg-slate-100 px-2.5 text-[11px] font-medium text-slate-600 hover:bg-slate-200"
            >
              {video.showVideoEmbed ? 'انصراف' : 'کد جاسازی'}
            </button>
          </div>
          {video.showVideoEmbed && (
            <div className="space-y-2">
              <textarea
                value={video.embedSnippet}
                onChange={(e) => video.setEmbedSnippet(e.target.value)}
                rows={2}
                dir="ltr"
                placeholder="<iframe ...>"
                className={cn(qInput, 'h-auto resize-none py-1.5 text-left font-mono text-[11px]')}
              />
              <button
                type="button"
                onClick={video.onAddEmbed}
                className="inline-flex h-7 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-[11px] font-bold text-white hover:bg-emerald-700"
              >
                <Plus size={12} /> افزودن از کد
              </button>
            </div>
          )}
          {video.videos.length > 0 && (
            <ul className="space-y-1">
              {video.videos.map((v, i) => (
                <li key={`${v.url}-${i}`} className="flex items-center gap-1 rounded-lg bg-slate-50 px-2 py-1 text-[11px]">
                  <span className="flex-1 truncate text-slate-600" dir="ltr" title={v.url}>
                    {v.url}
                  </span>
                  <button type="button" onClick={() => video.onRemoveVideo(i)} className="text-rose-500 hover:text-rose-700" title="حذف">
                    <X size={12} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}


/**
 * Tab 1 — «اصلی». lg: 8-col QSection (fields) + 4-col QSection (media), media
 * first on mobile. Binding via useFormContext with the SAME field names.
 */
export function QuickTabMain({ brands, brandsLoading, selectedBrandId, onBrandSelect, video }: QuickTabMainProps) {
  const { register, setValue, watch, formState: { errors } } = useFormContext();
  const badgeMode = (watch('badge_mode') as string) || 'none';
  const thumbnail = watch('thumbnail') || '';
  const images = (watch('images') as string[]) || [];
  const badgeColor = (watch('badge_manual_color') as string) || '';
  const bErr = errors as any;
  const [brandsLocal, setBrandsLocal] = useState(brands);
  useEffect(() => setBrandsLocal(brands), [brands]);
  const [brandDialog, setBrandDialog] = useState(false);
  const { pushToast } = useToast();

  // G61-S4c-B2e-8b — «+ ساخت برند جدید» opens the FULL shared brand form (same
  // createBrand API as /brands). On success the brand is added to a local slice
  // of the list and auto-selected through the parent's official select handler.
  const handleBrandChange = (value: string) => {
    if (value === '__quick_add__') {
      setBrandDialog(true);
      return;
    }
    onBrandSelect(value);
  };
  const handleBrandCreated = (b: AdminBrand) => {
    setBrandDialog(false);
    const opt = { id: b.id, name: b.name, logo_url: b.logo_url ?? null, description: b.description ?? null };
    setBrandsLocal((prev) => (prev.some((x) => x.id === b.id) ? prev : [...prev, opt]));
    onBrandSelect(b.id);
    pushToast(`برند «${b.name}» ساخته و انتخاب شد`, 'success');
  };

  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
      <div className="order-first lg:order-none lg:col-span-4">
        <QSection
          title="تصاویر"
          icon={<Images size={14} />}
          right={
            <span className="text-[11px] font-bold tabular-nums text-slate-500">
              {toPersianDigits(String(images.length))}/۱۰
            </span>
          }
          className="lg:sticky lg:top-0"
        >
          {/* G61-S4c-B2e-8i — COMPACT gallery: 4:3 preview + 5-col thumbnails +
              star/x inside-cell overlays, upload/library/video reuse the SAME
              shared stack as the old MediaGalleryField (no new logic). */}
          <QuickGallery
            images={images}
            thumbnail={thumbnail}
            onChange={(urls) => {
              setValue('images', sanitizeForJson(urls), { shouldDirty: true });
              if (!watch('thumbnail') && urls[0]) setValue('thumbnail', sanitizeForJson(urls[0]), { shouldDirty: true });
            }}
            onSetThumbnail={(url) => setValue('thumbnail', sanitizeForJson(url), { shouldDirty: true })}
            onRemoveItem={(url) => {
              if (thumbnail === url) setValue('thumbnail', sanitizeForJson(images.filter((i) => i !== url)[0] || ''), { shouldDirty: true });
            }}
            video={video}
          />
        </QSection>
      </div>

      <div className="lg:col-span-8">
        <QSection title="اطلاعات پایه" icon={<Package size={14} />}>
          <div className="grid grid-cols-1 gap-x-3 gap-y-2.5 md:grid-cols-12">
            <input type="hidden" {...register('brand_name')} />
            <input type="hidden" {...register('brand_logo_url')} />
            <input type="hidden" {...register('brand')} />
            <input type="hidden" {...register('badge_manual_key')} />

            <QField label="عنوان محصول" error={bErr?.title?.message} className="md:col-span-7">
              <input {...register('title')} className={cn(qInput, bErr?.title && 'border-rose-300')} placeholder="عنوان محصول" />
            </QField>
            <QField label="زیرعنوان" error={bErr?.subtitle?.message} className="md:col-span-5">
              <input {...register('subtitle')} className={qInput} placeholder="زیرعنوان" />
            </QField>

            <QField label="برند" className="md:col-span-4">
              {brandsLoading ? (
                <div className={cn(qInput, 'flex items-center text-slate-400')}>در حال بارگذاری…</div>
              ) : (
                <select value={selectedBrandId} onChange={(e) => handleBrandChange(e.target.value)} className={cn(qInput, 'cursor-pointer')}>
                  <option value="">بدون برند</option>
                  {brandsLocal.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                  <option value="__quick_add__">+ ساخت برند جدید</option>
                </select>
              )}
            </QField>
            <QField label="مدل" className="md:col-span-3">
              <input {...register('model')} className={qInput} placeholder="AF400" />
            </QField>
            <QField label="لیبل نوع" className="md:col-span-5">
              <input {...register('product_type_label')} className={qInput} placeholder="سرخ کن بدون روغن" />
            </QField>

            <QField label="امتیاز" className="md:col-span-2">
              <input {...register('rating')} className={qInput} placeholder="4.7" />
            </QField>
            <QField label="تعداد نظرات" className="md:col-span-2">
              <input {...register('review_count')} className={qInput} placeholder="123" />
            </QField>
            <QField label="برچسب محصول" error={bErr?.badge_manual_label?.message || bErr?.badge_manual_color?.message} className="md:col-span-8">
              <div className="flex flex-wrap items-center gap-2">
                <QSegmented
                  value={badgeMode as 'auto' | 'manual' | 'none'}
                  onChange={(v) => {
                    setValue('badge_mode', v, { shouldDirty: true });
                    if (v === 'manual') setValue('badge_manual_key', 'custom', { shouldDirty: true });
                  }}
                  options={[
                    { value: 'auto', label: 'خودکار' },
                    { value: 'manual', label: 'دستی' },
                    { value: 'none', label: 'بدون' },
                  ]}
                />
                {badgeMode === 'manual' && (
                  <>
                    <input {...register('badge_manual_label')} className={cn(qInput, 'max-w-[120px]')} placeholder="متن برچسب" />
                    <input
                      type="color"
                      value={/^#[0-9a-fA-F]{6}$/.test(badgeColor) ? badgeColor : '#6366f1'}
                      onChange={(e) => setValue('badge_manual_color', e.target.value, { shouldDirty: true })}
                      className="h-8 w-9 shrink-0 cursor-pointer rounded-lg border border-slate-200 bg-white p-0.5"
                      aria-label="رنگ برچسب"
                    />
                    <input {...register('badge_manual_color')} dir="ltr" className={cn(qInput, 'max-w-[92px] font-mono')} placeholder="#ef4444" />
                  </>
                )}
              </div>
            </QField>

            <QField label="توضیحات کوتاه" error={bErr?.short_description?.message} className="md:col-span-12">
              <textarea {...register('short_description')} rows={2} className={cn(qInput, 'h-auto resize-none py-1.5')} placeholder="متن کوتاه زیر عنوان در صفحه محصول" />
            </QField>
          </div>
        </QSection>
      </div>
      {brandDialog && (
        <QuickBrandDialog onClose={() => setBrandDialog(false)} onCreated={handleBrandCreated} />
      )}
    </div>
  );
}

/* ─────────────────────────── Tab 2 «قیمت و موجودی» ─────────────────────────── */

import { Boxes } from 'lucide-react';
import { JalaliDateInput } from '@/components/shared/JalaliDateInput';
import { toPersianDigits } from '@/lib/format';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import {
  DEFAULT_ROW,
  rowSchema,
  toPutRows,
  type CostFormRow,
} from '@/components/products/ProductCostPricingTab';
import {
  EMPTY_DRAFT_PRICING,
  PRICING_CODE_LABELS,
  ROUNDING_OPTIONS,
  bumpPricingStateVersion,
  computePreview,
  putProductPricing,
  setDraftPricingMode,
  type DraftPreview,
  type PricingMode,
} from '@/lib/product-pricing';
import { listSuppliers, type SupplierRow } from '@/lib/suppliers-api';
import { computeSalePercent } from '@/lib/sale';
import { setQuickPricingDraft } from './quick-pricing-draft';
import { QuickSupplierDialog } from './quick-supplier-dialog';

const quickRowForm = z.object({ rows: z.array(rowSchema).min(1) });
type QuickRowForm = z.infer<typeof quickRowForm>;

/**
 * G61-S4c-B2e-7 — Tab 2 «قیمت و موجودی» (simple products), COMPACT but with the
 * EXACT pricing backend of the edit page — NOT a new calculator:
 *   • fields  = the OFFICIAL CostFormRow shape (same names as the edit tab's
 *     «هزینه و محاسبه قیمت») + the parent form's price/sale/sku/inventory fields
 *   • math    = computePreview(row) — the same client mirror, zero new formulas
 *   • draft   = setDraftPricingMode — the same store ProductForm subscribes to
 *   • persist = putProductPricing + applyPricing (same lib functions; a
 *     post-create bridge carries the row to NewProductPage once the id exists)
 */
export function QuickTabPricing({ productId }: { productId?: string }) {
  const { register, setValue, watch } = useFormContext();
  const methods = useForm<QuickRowForm>({
    resolver: zodResolver(quickRowForm),
    defaultValues: { rows: [{ ...DEFAULT_ROW }] },
    mode: 'onBlur',
  });
  const { control, getValues, formState } = methods;
  const row = useWatch({ control, name: 'rows.0' }) as CostFormRow | undefined;
  const r: CostFormRow = row ?? DEFAULT_ROW;
  const rowSig = safeJson(r);
  const preview = computePreview(r);
  const previewMode: PricingMode = r.pricing_mode === 'manual' ? 'manual' : 'auto';
  type RowKey =
    | 'supplier_id' | 'supplier_name' | 'supplier_cost_toman' | 'shipping_cost_toman'
    | 'profit_mode' | 'profit_percent' | 'profit_fixed_toman'
    | 'special_profit_mode' | 'special_profit_percent' | 'special_profit_fixed_toman'
    | 'rounding' | 'sale_enabled' | 'pricing_mode' | 'sale_starts_at' | 'sale_ends_at';
  const setRow = (name: RowKey, v: unknown) =>
    methods.setValue(`rows.0.${name}`, sanitizeForJson(v) as string | number | boolean | null, {
      shouldDirty: true,
      shouldValidate: true,
    });

  // G59-D — SAME single publish point as the edit tab's simple-product path, so
  // the parent ProductForm's auto/manual lock + applied chip read identical data.
  useEffect(() => () => setDraftPricingMode(EMPTY_DRAFT_PRICING), []);
  useEffect(() => {
    const cur = row ?? DEFAULT_ROW;
    const local = computePreview(cur);
    const on = cur.sale_enabled === true;
    const driftAny = formState.isDirty;
    const level: DraftPreview = {
      sale_enabled: on,
      special_toman: on ? (local.specialToman ?? null) : null,
      special_percent: on ? (local.specialPercent ?? null) : null,
      drift_any: driftAny,
      starts_at: cur.sale_starts_at || null,
      state: driftAny ? 'pending' : 'applied',
    };
    setDraftPricingMode({
      productLevel: cur.pricing_mode === 'manual' ? 'manual' : 'auto',
      variants: {},
      preview: { productLevel: level, variants: {} },
    });
    // post-create bridge: while there is no product id the row cannot be PUT
    // yet — keep it here so NewProductPage persists it right after createProduct.
    // Only a TOUCHED row travels (the untouched DEFAULT_ROW must not create an
    // empty cost row for every quick-created product).
    if (formState.isDirty) setQuickPricingDraft(sanitizeForJson(cur) as CostFormRow);

    // G61-S4c-B2e-8h — AUTO mode: the engine output is NOT just a preview — the
    // parent form's price fields must receive it, otherwise submit validation
    // fails with «لطفاً قیمت محصول را وارد کنید» although the summary shows a
    // list price. Only TOUCHED rows write; every value is a primitive string
    // (sanitizeForJson). The post-create pricing path (putProductPricing) is
    // untouched — it only needs the price already present in the form.
    if (cur.pricing_mode !== 'manual') {
      const costOk = cur.supplier_cost_toman != null && Number(cur.supplier_cost_toman) > 0;
      setPurchaseError(!costOk);
      if (formState.isDirty) {
        const writes = autoPriceWrites('auto', on, costOk, local);
        if (writes) {
          setValue('price_toman', sanitizeForJson(writes.price_toman) as string, {
            shouldValidate: true,
            shouldDirty: true,
          });
          if (writes.sale_price_toman !== undefined) {
            setValue('sale_price_toman', sanitizeForJson(writes.sale_price_toman) as string, {
              shouldValidate: true,
              shouldDirty: true,
            });
          }
          // keep the parent form's sale_enabled in sync with the row toggle
          if (on !== (watch('sale_enabled') === true)) {
            setValue('sale_enabled', on, { shouldDirty: true });
          }
        }
      }
    } else {
      setPurchaseError(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rowSig, formState.isDirty]);

  // SAME auto-save as the edit tab: blur → debounced putProductPricing (this is a
  // no-op while creating — productId is null — the post-create bridge covers it).
  const blurTimer = useRef<number | null>(null);
  const handleBlur = () => {
    if (!productId) return;
    if (!formState.isDirty) return;
    if (blurTimer.current) window.clearTimeout(blurTimer.current);
    blurTimer.current = window.setTimeout(() => {
      const rows = getValues('rows');
      void putProductPricing(productId, toPutRows(rows))
        .then(() => bumpPricingStateVersion())
        .catch(() => { /* non-fatal — the next blur retries */ });
    }, 1200);
  };

  const [suppliers, setSuppliers] = useState<SupplierRow[]>([]);
  const [supplierDialog, setSupplierDialog] = useState(false);
  // G61-S4c-B2e-8h — AUTO guard: shown on the purchase-cost field when the
  // engine price cannot be derived (auto mode without a purchase cost).
  const [purchaseError, setPurchaseError] = useState(false);
  const { pushToast } = useToast();
  useEffect(() => {
    let alive = true;
    listSuppliers({ status: 'active', pageSize: 50 })
      .then((res) => {
        if (alive) setSuppliers(res.suppliers || []);
      })
      .catch(() => { /* the combobox simply stays empty */ });
    return () => {
      alive = false;
    };
  }, []);

  // G61-S4c-B2e-8a — supplier created inline: keep the SAME list source, select
  // the new row automatically and toast success (the quick modal itself and the
  // form data stay untouched).
  const handleSupplierCreated = (s: SupplierRow) => {
    setSupplierDialog(false);
    setRow('supplier_id', s.id);
    setRow('supplier_name', '');
    void listSuppliers({ status: 'active', pageSize: 50 })
      .then((res) => setSuppliers(res.suppliers || []))
      .catch(() => { /* list stays stale; the new supplier will appear on next open */ });
    pushToast(`تامین‌کنندهٔ «${s.name}» ساخته و انتخاب شد`, 'success');
  };

  const fmt = (n: number | null | undefined) => (n ? n.toLocaleString('en-US') : '—');
  const fewPct = (v: number | null | undefined) => (v == null ? '—' : toPersianDigits(String(v)));
  const chip = formState.isDirty ? 'pending' : 'applied';
  const engineErr = preview.errors.length > 0 ? preview.errors.join('، ') : null;
  const manualSaleOn = r.sale_enabled === true;
  const manualList = Number(String(watch('price_toman') || '').replace(/[^\d]/g, ''));
  const manualSpecial = Number(String(watch('sale_price_toman') || '').replace(/[^\d]/g, ''));
  const manualPct =
    manualList > 0 && manualSpecial > 0 ? computeSalePercent(manualList, manualSpecial) : null;
  const badManual = manualSaleOn && manualSpecial > 0 && manualList > 0 && manualSpecial >= manualList;
  const stockStatus = (watch('stock_status') as string) || 'in_stock';

  const setManualList = (raw: string) => setValue('price_toman', raw, { shouldDirty: true });
  const setManualSpecial = (raw: string) => setValue('sale_price_toman', raw, { shouldDirty: true });
  const cell = (label: string, text: string | null | undefined, valueCls = 'text-slate-700') =>
    text == null ? null : (
      <>
        <span className="text-slate-300">|</span>
        <span className="text-slate-500">{label}</span>
        <b className={cn('tabular-nums font-bold', valueCls)}>{text}</b>
      </>
    );

  return (
    <div className="space-y-3">
      {/* Row A — summary strip (h-10, same engine numbers as the edit page) */}
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 rounded-lg bg-slate-50 px-3 py-2 text-[13px]">
        <span
          className={cn(
            'rounded-full px-2 py-0.5 text-[10px] font-bold',
            previewMode === 'auto' ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-200 text-slate-600'
          )}
        >
          {previewMode === 'auto' ? 'خودکار' : 'دستی'}
        </span>
        <span
          className={cn(
            'rounded-full px-2 py-0.5 text-[10px] font-bold',
            chip === 'applied' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
          )}
        >
          {chip === 'applied' ? 'اعمال‌شده' : 'پیش‌نمایش'}
        </span>
        {previewMode === 'auto' ? (
          <>
            {preview.listToman != null && (
              <>
                <span className="text-slate-500">لیست</span>
                <b className="tabular-nums font-bold text-slate-700">{fmt(preview.listToman)}</b>
              </>
            )}
            {cell('ویژه', fmt(preview.specialToman), 'text-rose-600')}
            {cell('تخفیف', preview.specialPercent == null ? null : `${toPersianDigits(String(preview.specialPercent))}٪`, 'text-indigo-600')}
            {cell('تمام‌شده', fmt(preview.baseToman))}
            {cell('سود', fmt(preview.profit_list), 'text-emerald-700')}
            {cell('حاشیه', preview.margin_list_percent == null ? null : `${fewPct(preview.margin_list_percent)}٪`)}
            {cell('Markup', preview.markup_list_percent == null ? null : `${fewPct(preview.markup_list_percent)}٪`)}
            {engineErr && (
              <span className="font-bold text-[11px] text-rose-600" title={engineErr}>
                ⚠ {toPersianDigits(PRICING_CODE_LABELS[preview.errors[0]] ?? preview.errors[0])}
              </span>
            )}
          </>
        ) : (
          <>
            <span className="text-slate-500">لیست</span>
            <QMoney value={manualList || ''} onValueChange={setManualList} maxWidth={120} suffixPad="pl-9" />
            {manualSaleOn && (
              <>
                <span className="text-slate-300">|</span>
                <span className="text-rose-500">ویژه</span>
                <QMoney value={manualSpecial || ''} onValueChange={setManualSpecial} maxWidth={120} suffixPad="pl-9" />
              </>
            )}
            {manualPct != null && !badManual && (
              <>
                <span className="text-slate-300">|</span>
                <b className="tabular-nums font-bold text-rose-500">{toPersianDigits(String(manualPct))}٪ تخفیف</b>
              </>
            )}
            {badManual && <span className="font-bold text-[11px] text-rose-600">⚠ قیمت ویژه باید کمتر از قیمت فروش باشد</span>}
          </>
        )}
      </div>

      {/* Row B — تامین‌کننده | قیمت خرید | هزینه حمل | حالت قیمت‌گذاری */}
      <div className="grid grid-cols-1 gap-x-3 gap-y-2.5 md:grid-cols-6 lg:grid-cols-12">
        <QField label="تامین‌کننده" hint="تامین‌کننده فعال (وضعیت فعال)" className="md:col-span-3 lg:col-span-3">
          <div className="relative z-10 flex items-center gap-1.5">
            <select
              value={r.supplier_id ?? ''}
              onChange={(e) => {
                setRow('supplier_id', e.target.value === '' ? null : e.target.value);
                setRow('supplier_name', '');
                handleBlur();
              }}
              className={cn(qInput, 'cursor-pointer')}
            >
              <option value="">بدون تامین‌کننده</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setSupplierDialog(true)}
              title="افزودن تامین‌کننده جدید"
              aria-label="افزودن تامین‌کننده جدید"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-dashed border-indigo-300 text-indigo-500 transition-colors hover:bg-indigo-50 hover:text-indigo-600"
            >
              +
            </button>
          </div>
        </QField>
        <QField label="قیمت خرید" hint="قیمت خرید از تامین‌کننده" error={purchaseError ? 'قیمت خرید را وارد کنید.' : undefined} className="md:col-span-3 lg:col-span-3">
          <QMoney
            value={r.supplier_cost_toman ?? ''}
            onValueChange={(raw) => {
              setRow('supplier_cost_toman', raw === '' ? null : Number(raw));
              handleBlur();
            }}
            maxWidth={150}
          />
        </QField>
        <QField label="هزینه حمل" hint="هزینه حمل / سایر هزینه‌ها" className="md:col-span-3 lg:col-span-3">
          <QMoney
            value={r.shipping_cost_toman ?? ''}
            onValueChange={(raw) => {
              setRow('shipping_cost_toman', raw === '' ? null : Number(raw));
              handleBlur();
            }}
            maxWidth={150}
          />
        </QField>
        <QField label="حالت قیمت‌گذاری" className="md:col-span-3 lg:col-span-3">
          <QSegmented
            value={previewMode}
            onChange={(v) => {
              setRow('pricing_mode', v);
              handleBlur();
            }}
            options={[
              { value: 'auto', label: 'خودکار' },
              { value: 'manual', label: 'دستی' },
            ]}
          />
        </QField>
          {/* Row C — سود فروش | سود ویژه | رند کردن */}
        <QField label="سود فروش" hint="درصد از قیمت تمام‌شده یا مبلغ ثابت" className="md:col-span-4 lg:col-span-4">
          <div className="flex items-center gap-1.5">
            <QSegmented
              small
              value={r.profit_mode}
              onChange={(v) => {
                setRow('profit_mode', v);
                handleBlur();
              }}
              options={[
                { value: 'percent', label: 'درصد' },
                { value: 'fixed', label: 'مبلغ' },
              ]}
            />
            {r.profit_mode === 'percent' ? (
              <input
                dir="ltr"
                inputMode="decimal"
                value={r.profit_percent == null ? '' : String(r.profit_percent)}
                onChange={(e) => {
                  const raw = e.target.value.replace(/[^\d.]/g, '');
                  if (raw === '') setRow('profit_percent', null);
                  else {
                    const n = Number(raw);
                    setRow('profit_percent', Number.isFinite(n) && n >= 0 ? n : null);
                  }
                  handleBlur();
                }}
                placeholder="۲۵"
                className={cn(qInput, 'max-w-[80px] text-left tabular-nums')}
              />
            ) : (
              <QMoney
                value={r.profit_fixed_toman ?? ''}
                onValueChange={(raw) => {
                  setRow('profit_fixed_toman', raw === '' ? null : Number(raw));
                  handleBlur();
                }}
                maxWidth={110}
              />
            )}
          </div>
        </QField>
        <QField label="سود فروش ویژه" hint="فقط با فروش ویژه — درصد از قیمت تمام‌شده" className="md:col-span-4 lg:col-span-4">
          <div className="flex items-center gap-1.5">
            <QSegmented
              small
              value={r.special_profit_mode}
              onChange={(v) => {
                setRow('special_profit_mode', v);
                handleBlur();
              }}
              options={[
                { value: 'percent', label: 'درصد' },
                { value: 'fixed', label: 'مبلغ' },
              ]}
            />
            {r.special_profit_mode === 'percent' ? (
              <input
                dir="ltr"
                inputMode="decimal"
                value={r.special_profit_percent == null ? '' : String(r.special_profit_percent)}
                onChange={(e) => {
                  const raw = e.target.value.replace(/[^\d.]/g, '');
                  if (raw === '') setRow('special_profit_percent', null);
                  else {
                    const n = Number(raw);
                    setRow('special_profit_percent', Number.isFinite(n) && n >= 0 ? n : null);
                  }
                  handleBlur();
                }}
                placeholder="۱۵"
                className={cn(qInput, 'max-w-[80px] text-left tabular-nums')}
              />
            ) : (
              <QMoney
                value={r.special_profit_fixed_toman ?? ''}
                onValueChange={(raw) => {
                  setRow('special_profit_fixed_toman', raw === '' ? null : Number(raw));
                  handleBlur();
                }}
                maxWidth={110}
              />
            )}
          </div>
        </QField>
        <QField label="رند کردن" hint="گام رند کردن قیمت لیست و ویژه" className="md:col-span-2 lg:col-span-2">
          <select
            value={r.rounding}
            onChange={(e) => {
              setRow('rounding', Number(e.target.value));
              handleBlur();
            }}
            className={cn(qInput, 'cursor-pointer')}
          >
            {ROUNDING_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </QField>

        {/* Row D — فروش ویژه | تاریخ شروع | تاریخ پایان (same Jalali picker, compact) */}
        <QField label="فروش ویژه" className="md:col-span-2 lg:col-span-2">
          <label className="flex h-8 cursor-pointer select-none items-center gap-2">
            <span className="relative shrink-0">
              <input
                type="checkbox"
                className="sr-only peer"
                checked={manualSaleOn}
                onChange={(e) => {
                  setRow('sale_enabled', e.target.checked);
                  if (previewMode === 'manual') setValue('sale_enabled', e.target.checked, { shouldDirty: true });
                  handleBlur();
                }}
              />
              <div className="h-5 w-9 rounded-full bg-slate-200 peer-checked:bg-rose-500 transition-colors" />
              <div className="absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform peer-checked:translate-x-4" />
            </span>
            <span className="text-[11px] font-medium text-slate-600">{manualSaleOn ? 'فعال' : 'غیرفعال'}</span>
          </label>
        </QField>
        <QField label="تاریخ شروع" className="md:col-span-3 lg:col-span-3">
          <JalaliDateInput
            value={r.sale_starts_at || undefined}
            onChange={(v) => {
              setRow('sale_starts_at', v || '');
              if (previewMode === 'manual') setValue('sale_starts_at', v || '', { shouldDirty: true });
              handleBlur();
            }}
            hideSummary
            className="h-8! min-h-0! px-2.5! py-0! text-[13px]! rounded-lg!"
          />
        </QField>
        <QField label="تاریخ پایان" className="md:col-span-3 lg:col-span-3">
          <JalaliDateInput
            value={r.sale_ends_at || undefined}
            minDate={r.sale_starts_at || undefined}
            onChange={(v) => {
              setRow('sale_ends_at', v || '');
              if (previewMode === 'manual') setValue('sale_ends_at', v || '', { shouldDirty: true });
              handleBlur();
            }}
            hideSummary
            className="h-8! min-h-0! px-2.5! py-0! text-[13px]! rounded-lg!"
          />
        </QField>
      </div>

      {/* Row E — موجودی (same fields as the edit page) */}
      <QSection title="موجودی و شناسه" icon={<Boxes size={14} />}>
        <div className="grid grid-cols-1 gap-x-3 gap-y-2.5 md:grid-cols-6 lg:grid-cols-12">
          <QField label="کد SKU" className="md:col-span-3 lg:col-span-4">
            <input {...register('sku')} dir="ltr" className={qInput} placeholder="SKU-001" />
          </QField>
          <QField label="موجودی" className="md:col-span-2 lg:col-span-2">
            <input
              {...register('inventory_quantity')}
              inputMode="numeric"
              dir="ltr"
              className={cn(qInput, 'max-w-[110px] text-left tabular-nums')}
              placeholder="۵۰"
            />
          </QField>
          <QField label="مدیریت موجودی" className="md:col-span-2 lg:col-span-3">
            <QSwitch name="manage_inventory" className="mt-1" />
          </QField>
          <QField label="وضعیت موجودی" className="md:col-span-3 lg:col-span-3">
            <QSegmented
              value={stockStatus as 'in_stock' | 'out_of_stock' | 'preorder'}
              onChange={(v) => setValue('stock_status', v, { shouldDirty: true })}
              options={[
                { value: 'in_stock', label: 'موجود' },
                { value: 'out_of_stock', label: 'ناموجود' },
                { value: 'preorder', label: 'پیش‌فروش' },
              ]}
            />
          </QField>
        </div>
      </QSection>
      {supplierDialog && (
        <QuickSupplierDialog onClose={() => setSupplierDialog(false)} onCreated={handleSupplierCreated} />
      )}
    </div>
  );
}
