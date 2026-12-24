import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useForm, useFieldArray, useWatch, FormProvider } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link } from 'react-router-dom';
import {
  Star, Save, X, ImageIcon, Info, Plus, Trash2, Package,
  CheckCircle2, XCircle, Infinity as InfinityIcon,
  FileText, Images, Tag, Layers3, Settings2,
  Box, GitBranch, FolderTree, Search,
  Store, Loader2, AlertCircle, Video, Link as LinkIcon, ChevronDown, Calculator, Clock,
} from 'lucide-react';
import { cn, slugify } from '@/lib/utils';
import { MediaField } from '@/components/shared/MediaField';
import { MediaGalleryField } from '@/components/shared/MediaGalleryField';
import { toPersianDigits, formatToman, formatDate } from '@/lib/format';
import { ProductFormTabs, type TabItem } from './ProductFormTabs';
// G61-S4c-B2d-B — deep-link: `?tab=<key>` (embed mode) selects the initial tab.
// UI-only + additive: without the param the behaviour is exactly as before.
import { readEmbedTab } from './bulk/bulk-frame';
// G61-S4c-B2e-5 — quick-only compact presentation layer (tab 1 / tab 2).
import { QuickTabMain, QuickTabPricing, QSegmented } from './bulk/quick-ui';
import { QuickTabCategories } from './bulk/quick-tab-categories';
import { QuickTabContent } from './bulk/quick-tab-content';
import { QuickTabSeo } from './bulk/quick-tab-seo';
import { ProductCostPricingTab } from './ProductCostPricingTab';
import { CollapsibleCard, CollapsibleProvider } from '@/components/shared/CollapsibleCard';
import {
  getProductPricing,
  subscribePricingState,
  getDraftPricingMode,
  subscribeDraftPricingMode,
  EMPTY_DRAFT_PRICING,
  type DraftPricingMode,
  type PricingMode,
} from '@/lib/product-pricing';
import { SpecValuesEditor } from './SpecValuesEditor';
import { AttributeOptionPicker, type OptionRowValue } from './variants/AttributeOptionPicker';
import type { MedusaVariant } from '@/types/medusa';
import { adminApiFetch, type ProductSpecValueRow } from '@/lib/medusa-client';
import { buildCategoryForest, flattenCategoryForest, categoryPath, formatCategoryPath, type CategoryNode } from '@/lib/category-tree';
import { RelatedProductsSection } from './RelatedProductsSection';
import { parseVideoUrl } from '@/lib/video';
import { JalaliDateInput } from '@/components/shared/JalaliDateInput';
import { computeSalePrice } from '@/lib/sale';
import {
  computeAutoBadge,
  BADGE_PRESET_COLORS,
  BADGE_PRESET_LABELS,
  type BadgeKey,
} from '@/lib/badge';
import { ProductRibbon } from './ProductRibbon';
import { ProductContentBlocksField } from './ProductContentBlocksField';
import {
  PRODUCT_WARRANTY_ALLOWLIST,
  PRODUCT_DESCRIPTION_ALLOWLIST,
  PRODUCT_DESCRIPTION_MAX_BLOCKS,
  PRODUCT_WARRANTY_MAX_BLOCKS,
  PRODUCT_BLOCKS_MAX_BYTES,
  PRODUCT_WARRANTY_MAX_BYTES,
} from '@atico/content-core';

const variantRowSchema = z.object({
  title: z.string().min(1, 'عنوان لازم است'),
  sku: z.string().optional().or(z.literal('')),
  price_toman: z.string().optional().or(z.literal('')),
  inventory_quantity: z.string().optional().or(z.literal('')),
  manage_inventory: z.boolean().optional(),
  allow_backorder: z.boolean().optional(),
  options: z.record(z.string(), z.string()).optional(),
  // Per-variant sale fields
  sale_enabled: z.boolean().optional(),
  sale_percent: z.string().optional().or(z.literal('')),
  sale_price_toman: z.string().optional().or(z.literal('')),
  sale_starts_at: z.string().optional().or(z.literal('')),
  sale_ends_at: z.string().optional().or(z.literal('')),
});

// G60-C — the old amber banner «قیمت این محصول از بخش محاسبهٔ قیمت مدیریت می‌شود /
// رفتن به محاسبهٔ قیمت» (CostManagedNotice) was removed: in the merged pricing flow
// the jump affordance is redundant, and it duplicated state already conveyed by the
// pricing card and the 3-state applied chip.

const specificationSchema = z.object({
  label: z.string().optional().or(z.literal('')),
  value: z.string().optional().or(z.literal('')),
})

const specificationGroupSchema = z.object({
  group: z.string().optional().or(z.literal('')),
  specs: z.array(specificationSchema).optional(),
})

const faqItemSchema = z.object({
  question: z.string().optional().or(z.literal('')),
  answer: z.string().optional().or(z.literal('')),
})

const productSchema = z.object({
  title: z.string().min(2, 'عنوان باید حداقل ۲ کاراکتر باشد').max(200),
  subtitle: z.string().max(300).optional().or(z.literal('')),
  description: z.string().max(5000).optional().or(z.literal('')),
  handle: z.string().min(2).max(255).regex(/^[a-z0-9-]+$/, 'فقط حروف کوچک انگلیسی، اعداد و خط تیره'),
  thumbnail: z.string().url('آدرس نامعتبر').optional().or(z.literal('')),
  status: z.enum(['draft', 'published']),
  images: z.array(z.string()).optional(),
  product_type: z.enum(['simple', 'variable']),
  sku: z.string().optional().or(z.literal('')),
  price_toman: z.string().optional().or(z.literal('')),
  inventory_quantity: z.string().optional().or(z.literal('')),
  manage_inventory: z.boolean().optional(),
  allow_backorder: z.boolean().optional(),
  product_options: z.array(z.object({
    title: z.string().min(1, 'نام گزینه لازم است'),
    values_text: z.string().optional().or(z.literal('')),
    attribute_id: z.string().optional().or(z.literal('')).nullable(),
    display_type: z.string().optional().or(z.literal('')).nullable(),
  })).optional(),
  variant_rows: z.array(variantRowSchema).optional(),
  // Metadata fields for enhanced product data
  brand: z.string().optional().or(z.literal('')),
  model: z.string().optional().or(z.literal('')),
  short_description: z.string().max(500).optional().or(z.literal('')),
  rating: z.string().optional().or(z.literal('')),
  review_count: z.string().optional().or(z.literal('')),
  stock_status: z.string().optional().or(z.literal('')),
  product_type_label: z.string().optional().or(z.literal('')),
  brand_name: z.string().optional().or(z.literal('')),
  brand_logo_url: z.string().optional().or(z.literal('')),
  highlights: z.array(z.object({
    icon: z.string().optional().or(z.literal('')),
    label: z.string().optional().or(z.literal('')),
  })).optional(),
  key_features: z.array(z.object({
    label: z.string().optional().or(z.literal('')),
    value: z.string().optional().or(z.literal('')),
  })).optional(),
  specifications: z.array(specificationGroupSchema).optional(),
  warranty_text: z.string().optional().or(z.literal('')),
  // G36 — structured blocks JSON for «توضیحات کامل» and «متن گارانتی».
  // The string is the serialized block array the field edits; the page maps it
  // to metadata.description_blocks / metadata.warranty_blocks on submit.
  description_blocks_json: z.string().optional(),
  warranty_blocks_json: z.string().optional(),
  // G36-D — «کد (React TSX)» source of each product content field (third mode;
  // the compile outputs are server-owned and never round-trip through the form).
  description_react_source: z.string().optional(),
  warranty_react_source: z.string().optional(),
  // G36-E — «فقط محتوا» (slot, default) vs «کل سکشن» (section) per «کد» field.
  description_react_scope: z.enum(['slot', 'section']).default('slot').optional(),
  warranty_react_scope: z.enum(['slot', 'section']).default('slot').optional(),
  pros: z.array(z.string()).optional(),
  cons: z.array(z.string()).optional(),
  faq: z.array(faqItemSchema).optional(),
  meta_title: z.string().max(200).optional().or(z.literal('')),
  meta_description: z.string().max(500).optional().or(z.literal('')),
  authenticity_guarantee: z.boolean().optional(),
  // Sale / discount fields
  sale_enabled: z.boolean().optional(),
  sale_percent: z.string().optional().or(z.literal('')),
  sale_price_toman: z.string().optional().or(z.literal('')),
  sale_starts_at: z.string().optional().or(z.literal('')),
  sale_ends_at: z.string().optional().or(z.literal('')),
  // Product Badge fields
  badge_mode: z.enum(['auto', 'manual', 'none']).optional(),
  badge_manual_key: z
    .enum(['new', 'sale', 'bestseller', 'trending', 'custom'])
    .optional()
    .or(z.literal('')),
  badge_manual_label: z.string().optional().or(z.literal('')),
  badge_manual_color: z.string().optional().or(z.literal('')),
}).superRefine((data, ctx) => {
  // When badge_mode === "manual", key/label/color are ALL REQUIRED.
  if (data.badge_mode === 'manual') {
    if (!data.badge_manual_key) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['badge_manual_key'],
        message: 'نوع برچسب را انتخاب کنید',
      });
    }
    if (!data.badge_manual_label || data.badge_manual_label.trim().length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['badge_manual_label'],
        message: 'متن برچسب الزامی است',
      });
    }
    if (!data.badge_manual_color || !/^#[0-9a-fA-F]{6}$/.test(data.badge_manual_color)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['badge_manual_color'],
        message: 'رنگ برچسب باید یک کد هگز معتبر باشد (مثل #ef4444)',
      });
    }
  }
})

type ProductFormSchema = z.infer<typeof productSchema>;

interface ProductFormProps {
  /** B3 — rendered inside the bulk modal: hide the duplicate page header (title + انصراف). */
  embedded?: boolean;
  defaultValues?: Partial<ProductFormSchema> & {
    category_ids?: string[];
    selected_attributes?: Record<string, string[]>;
  };
  /**
   * C5 Phase 2 — initial Related-Products state supplied by the page (loaded
   * from the admin API on edit). The form owns the live state and carries it
   * through `values.related_mode / related_selected / related_meta`.
   */
  relatedInitial?: {
    mode: import('@/lib/medusa-client').RelatedMode;
    selected: string[];
    meta: Array<[string, { title: string; thumbnail: string | null }]>;
  };
  onSubmit: (values: ProductFormSchema & { category_ids?: string[]; selected_attributes?: Record<string, string[]> }) => Promise<void>;
  isSubmitting?: boolean;
  mode?: 'create' | 'edit';
  productId?: string;
  variants?: MedusaVariant[];
  specValues?: ProductSpecValueRow[];
  onSpecValuesChange?: (rows: ProductSpecValueRow[]) => void;
  /**
   * G36-D — last COMPILE outcome of the SAVE path for each «کد (React TSX)»
   * field (a 400 carries { message, compileError: { line, column } }). Shown
   * inline under the matching editor, exactly like the CMS page editor does.
   */
  descriptionReactCompileStatus?: import('@/components/content/pages/ReactTsxEditor').TsxCompileStatus;
  warrantyReactCompileStatus?: import('@/components/content/pages/ReactTsxEditor').TsxCompileStatus;
  /**
   * G61-S4c-B2e-2 — compact render inside the QuickProductModal: the form's own
   * tab bar + header action bar are hidden and the sections are grouped into 5
   * fixed panels (`compactPanel` 0..4). Panels keep mounting; inactive ones are
   * CSS-hidden. Without `compact` the form renders exactly as the full page does.
   */
  compact?: boolean;
  /** Active compact panel (0..4) — with `compact`. */
  compactPanel?: number;
  /** Receives the <form> element so the modal shell can call requestSubmit(). */
  formRef?: React.RefObject<HTMLFormElement | null>;
  /** Receives a live getValues() so the modal shell can snapshot current values. */
  getValuesRef?: React.MutableRefObject<(() => Record<string, any>) | null>;
  /**
   * G61-S4c-B2e-3 — quick-mode presentation + post-save flow (QuickProductModal only):
   * `quick` = the compact quick variant; `resetRef` receives reset() so the shell can
   * clear the form after a keep-open save; `onErrorPanels` / `onValidationError` let
   * the shell show a red dot per tab and jump to the first tab that has an error.
   */
  quick?: boolean;
  resetRef?: React.MutableRefObject<(() => void) | null>;
  onErrorPanels?: (panels: number[]) => void;
  onValidationError?: (panel: number, field: string, message?: string) => void;
}

function FormField({ label, error, required, hint, children }: {
  label: string; error?: string; required?: boolean; hint?: string; children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label className="block text-sm font-medium text-slate-700">
        {label}{required && <span className="text-rose-500 mr-1">*</span>}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-slate-400 flex items-center gap-1"><Info className="w-3 h-3" />{hint}</p>}
      {error && <p className="text-xs text-rose-600 flex items-center gap-1"><span className="w-1 h-1 bg-rose-500 rounded-full" />{error}</p>}
    </div>
  );
}

const inp = (err: boolean) => cn(
  'w-full px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all',
  err ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-500/20' : 'border-slate-200 focus:border-indigo-400 focus:ring-indigo-500/20'
);

/**
 * Prevent accidental value changes on numeric money/quantity inputs:
 * mouse-wheel scroll blurs the field instead of nudging the value,
 * and ArrowUp/ArrowDown are swallowed so they never step the number.
 */
function blockWheelChange(e: React.WheelEvent<HTMLInputElement>) {
  e.currentTarget.blur();
}
function blockArrowChange(e: React.KeyboardEvent<HTMLInputElement>) {
  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') e.preventDefault();
}

function InventoryBadge({ variant }: { variant: MedusaVariant }) {
  const manages = variant.manage_inventory === true;
  const qty = Number(variant.inventory_quantity || 0);
  if (!manages) return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">
      <InfinityIcon className="w-3 h-3" />نامحدود
    </span>
  );
  if (qty <= 0) {
    if (variant.allow_backorder) return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-100">پیش‌سفارش</span>
    );
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-100">
        <XCircle className="w-3 h-3" />ناموجود
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 bg-slate-50 px-2 py-0.5 rounded-full border border-slate-200">
      <CheckCircle2 className="w-3 h-3 text-emerald-500" />{toPersianDigits(qty)} عدد
    </span>
  );
}

/* ── Video URL parser — delegates to shared library ───────── */
function __parseVideoUrl(input: string): { platform: string; videoId: string } | null {
  const r = parseVideoUrl(input);
  if (!r) return null;
  return { platform: r.platform, videoId: r.videoId };
}

// G61-S4c-B2e-3 — compact quick-modal layout (tab order per owner):
//   tab 1 اصلی · tab 2 قیمت و موجودی · tab 3 تصاویر · tab 4 محتوا و ویژگیها · tab 5 سئو و مرتبط
// The numeric VALUES define the order; the section checks reference the names, so
// reordering here reorders the tabs without touching any panel body.
export const COMPACT_GROUP_MAIN = 0; // تب ۱ — اصلی
export const COMPACT_GROUP_PRICING = 1; // تب ۲ — قیمت و موجودی
export const COMPACT_GROUP_MEDIA = 2; // تب ۳ — تصاویر (گالری + دسته‌بندی)
export const COMPACT_GROUP_CONTENT = 3; // تب ۴ — محتوا و ویژگی‌ها
export const COMPACT_GROUP_SEO = 4; // تب ۵ — سئو و مرتبط

export function ProductForm({ defaultValues, onSubmit, isSubmitting = false, mode = 'create', productId, variants = [], specValues, onSpecValuesChange, relatedInitial, descriptionReactCompileStatus, warrantyReactCompileStatus, embedded = false, compact = false, compactPanel = 0, formRef, getValuesRef, quick = false, resetRef, onErrorPanels, onValidationError }: ProductFormProps) {
  const methods = useForm<ProductFormSchema>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      status: 'draft', images: [], product_type: 'simple', sku: '', price_toman: '',
      inventory_quantity: '', manage_inventory: true, allow_backorder: false,
      product_options: [], variant_rows: [], badge_mode: 'none' as const,
      // C5.1: a NEW product must have the discount explicitly disabled by
      // default. Nothing is written unless the owner enables a valid sale.
      sale_enabled: false, sale_percent: '', sale_price_toman: '',
      sale_starts_at: '', sale_ends_at: '',
      ...defaultValues,
    },
  });
  const { register, handleSubmit, watch, setValue, getValues, control, reset, formState: { errors, dirtyFields } } = methods;
  // G61-S4c-B2e-2 — snapshot hook for the compact modal shell (form values live here).
  if (getValuesRef) getValuesRef.current = () => getValues();
  // G61-S4c-B2e-3 — reset hook so the quick shell can clear after a keep-open save.
  if (resetRef) resetRef.current = () => reset();
  // G61-S4c-B2e-3 — map a form field to its compact panel so the quick modal can
  // jump to the first tab with an error and show a red dot on it.
  const fieldToCompactPanel = React.useCallback((field: string): number => {
    const f = field.split('.')[0];
    if (
      f.startsWith('sale_') ||
      ['price_toman', 'inventory_quantity', 'sku', 'manage_inventory', 'allow_backorder',
        'product_type', 'variant_rows', 'product_options', 'cost', 'pricing'].includes(f)
    ) return COMPACT_GROUP_PRICING;
    if (['images', 'thumbnail', 'category_ids', 'videos', 'metadata'].includes(f)) return COMPACT_GROUP_MEDIA;
    if (f.startsWith('description') || f.startsWith('warranty') || ['features', 'features_highlight', 'features_key'].includes(f)) return COMPACT_GROUP_CONTENT;
    if (['handle', 'meta_title', 'meta_description', 'related_mode', 'related_selected', 'faq'].includes(f)) return COMPACT_GROUP_SEO;
    return COMPACT_GROUP_MAIN;
  }, []);
  // Publish the compact panels that currently hold a validation error (the quick
  // modal shows a red dot on each such tab). Ref keeps the callback fresh without
  // ever re-subscribing, so this can never loop.
  const errorSig = Object.keys(errors).map((k) => `${k}:${(errors as any)[k]?.message ?? ''}`).join('|');
  const onErrorPanelsRef = React.useRef(onErrorPanels);
  onErrorPanelsRef.current = onErrorPanels;
  React.useEffect(() => {
    const cb = onErrorPanelsRef.current;
    if (!cb) return;
    const set = new Set<number>();
    Object.keys(errors).forEach((k) => set.add(fieldToCompactPanel(k)));
    cb([...set]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errorSig, fieldToCompactPanel]);

  const title = watch('title');
  const thumbnail = watch('thumbnail');
  const images = watch('images') || [];
  // G36 — watched values for the two block fields (simple + blocky state).
  const description = watch('description') || '';
  const warrantyText = watch('warranty_text') || '';
  const descriptionBlocksJson = watch('description_blocks_json') || '';
  const warrantyBlocksJson = watch('warranty_blocks_json') || '';
  // G36-D — watched values for the two «کد (React TSX)» sources (third mode).
  const descriptionReactSource = watch('description_react_source') || '';
  const warrantyReactSource = watch('warranty_react_source') || '';
  // G36-E — watched scope of each «کد» field (slot | section).
  const descriptionReactScope = watch('description_react_scope') || 'slot';
  const warrantyReactScope = watch('warranty_react_scope') || 'slot';

  // ─── Badge live-preview watches (scoped to badge_* + thumbnail only) ──
  const badgeMode = useWatch({ control, name: 'badge_mode' }) || 'none';
  const badgeManualKey = useWatch({ control, name: 'badge_manual_key' }) as BadgeKey | undefined;
  const badgeManualLabel = useWatch({ control, name: 'badge_manual_label' }) || '';
  const badgeManualColor = useWatch({ control, name: 'badge_manual_color' }) || '';
  const badgeThumbnail = useWatch({ control, name: 'thumbnail' }) || '';
  const badgeSaleEnabled = useWatch({ control, name: 'sale_enabled' });
  const badgeSalePrice = useWatch({ control, name: 'sale_price_toman' });
  const badgePrice = useWatch({ control, name: 'price_toman' });
  // created_at is not a form field (it comes from the server product), so read it
  // from defaultValues for the auto "new" badge computation.
  const badgeCreatedAt = (defaultValues as any)?.created_at as string | undefined;

  // ─── Real sale info (live price lists) — fetched only when editing + auto mode ──
  const [realSale, setRealSale] = useState<import('@/lib/badge').RealSaleInfo | null>(null);
  const [saleLoading, setSaleLoading] = useState(false);
  useEffect(() => {
    if (mode !== 'edit' || !productId || badgeMode !== 'auto') return;
    let cancelled = false;
    setSaleLoading(true);
    adminApiFetch(`/admin/products/${encodeURIComponent(productId)}/sale-price`)
      .then((d: any) => { if (!cancelled) setRealSale(d); })
      .catch(() => { if (!cancelled) setRealSale(null); })
      .finally(() => { if (!cancelled) setSaleLoading(false); });
    return () => { cancelled = true; };
  }, [mode, productId, badgeMode]);

  // ─── G59-B3 — cost-managed targets (pricing_mode 'auto' in the cost table) ────
  // The «محاسبهٔ قیمت» section owns the base + special price of these targets, so
  // their manual price/sale inputs are LOCKED (disabled only — never cleared).
  // Re-read whenever cost rows change (the pricing tab bumps the version).
  // G59-C: also track each cost row's sale_enabled so the manual sale accordion
  // and toggle FOLLOW the cost section (the engine owns the sale for auto rows)
  // instead of re-opening from a still-active live sale.
  // G59-D — live (unsaved) pricing modes published by the cost section. Used
  // ONLY to UNLOCK server-managed targets the moment a row is switched to «دستی».
  const [draftPricingMode, setDraftPricingModeState] = useState<DraftPricingMode>(
    EMPTY_DRAFT_PRICING
  );
  useEffect(
    () => subscribeDraftPricingMode(() => setDraftPricingModeState(getDraftPricingMode())),
    []
  );
  const [costManaged, setCostManaged] = useState<{
    productLevel: boolean;
    variantIds: string[];
    productLevelSaleEnabled: boolean;
    variantSaleEnabled: Record<string, boolean>;
    // G59-D — engine-computed LIST price per target (read-only display in the
    // legacy price inputs, so the admin sees «محاسبه خودکار از بخش هزینه»).
    productLevelListToman: number | null;
    variantListToman: Record<string, number | null>;
  }>({
    productLevel: false,
    variantIds: [],
    productLevelSaleEnabled: false,
    variantSaleEnabled: {},
    productLevelListToman: null,
    variantListToman: {},
  });
  const [pricingVersion, setPricingVersion] = useState(0);
  useEffect(() => subscribePricingState(() => setPricingVersion((v) => v + 1)), []);
  useEffect(() => {
    if (mode !== 'edit' || !productId) {
      setCostManaged({ productLevel: false, variantIds: [], productLevelSaleEnabled: false, variantSaleEnabled: {}, productLevelListToman: null, variantListToman: {} });
      return;
    }
    let cancelled = false;
    getProductPricing(productId)
      .then((view) => {
        if (cancelled) return;
        const productLevel = view.product_level_cost?.pricing_mode === 'auto';
        const productLevelSaleEnabled =
          productLevel && view.product_level_cost?.sale_enabled === true;
        const variantSaleEnabled: Record<string, boolean> = {};
        const variantListToman: Record<string, number | null> = {};
        for (const v of view.variants || []) {
          if (v.variant_id) variantListToman[v.variant_id] = v.computed?.listToman ?? null;
        }
        const productLevelListToman = view.variants?.[0]?.computed?.listToman ?? null;
        const variantIds = (view.variants || [])
          .filter((v) => {
            const managed =
              v.cost_source === 'variant'
                ? v.cost?.pricing_mode === 'auto'
                : v.cost_source === 'product' && productLevel;
            if (managed && v.variant_id) {
              variantSaleEnabled[v.variant_id] = v.cost?.sale_enabled === true;
            }
            return managed;
          })
          .map((v) => v.variant_id);
        setCostManaged({ productLevel, variantIds, productLevelSaleEnabled, variantSaleEnabled, productLevelListToman, variantListToman });
      })
      .catch(() => {
        if (!cancelled) setCostManaged({ productLevel: false, variantIds: [], productLevelSaleEnabled: false, variantSaleEnabled: {}, productLevelListToman: null, variantListToman: {} });
      });
    return () => { cancelled = true; };
  }, [mode, productId, pricingVersion]);

  const isTargetCostManaged = (index?: number): boolean => {
    const vid = index === undefined ? undefined : variants[index]?.id;
    // server truth: is this target owned by «محاسبه قیمت»?
    const serverManaged =
      productType === 'simple'
        ? costManaged.productLevel
        : !!vid && costManaged.variantIds.includes(vid);
    if (!serverManaged) return false;
    // G59-D: the LIVE (unsaved) mode of the cost row wins — switching the row to
    // «دستی» in the cost section immediately unlocks the legacy price/sale inputs.
    const draft =
      productType === 'simple'
        ? draftPricingMode.productLevel
        : vid
          ? draftPricingMode.variants[vid]
          : undefined;
    return !(draft && draft !== 'auto');
  };

  // G59-C — the sale state the manual accordion/toggle must SHOW: the cost
  // row's sale_enabled for cost-managed targets, the form field otherwise.
  // NOTE: must stay LAZY (a function, read during render below) — `productType`
  // is declared further down, so calling this at this point in the component body
  // would hit a temporal-dead-zone ReferenceError and blank the page.
  const simpleSaleEffective = (): boolean =>
    isTargetCostManaged() ? costManaged.productLevelSaleEnabled : !!watch('sale_enabled');
  const saleEffectiveForRow = (idx: number): boolean => {
    if (!isTargetCostManaged(idx)) return !!watch(`variant_rows.${idx}.sale_enabled`);
    return costManaged.variantSaleEnabled[variants[idx]?.id ?? ''] ?? false;
  };
  // G59-D — the engine's computed LIST price for a cost-managed target (shown
  // read-only in the legacy price input). Returns null for non-managed targets.
  const managedListFor = (index?: number): number | null => {
    if (!isTargetCostManaged(index)) return null;
    if (productType === 'simple') return costManaged.productLevelListToman;
    const vid = index === undefined ? undefined : variants[index]?.id;
    return vid ? costManaged.variantListToman[vid] ?? null : null;
  };
  // G60-C — scrollToCostSection was removed together with the CostManagedNotice banner.

  // Resolve the badge to render in the live preview.
  const resolvedBadge = (() => {
    if (badgeMode === 'none') return null;
    if (badgeMode === 'manual') {
      const key = badgeManualKey || 'custom';
      const label = badgeManualLabel.trim() || BADGE_PRESET_LABELS[key] || 'برچسب';
      const color = badgeManualColor || BADGE_PRESET_COLORS[key];
      return { key, label, color, note: undefined };
    }
    // auto — compute from form values (Phase A: sale / new only)
    const auto = computeAutoBadge(
      {
        sale_enabled: badgeSaleEnabled,
        sale_price_toman: badgeSalePrice ? Number(badgeSalePrice) : undefined,
        price_toman: badgePrice ? Number(badgePrice) : undefined,
        created_at: badgeCreatedAt,
      },
      { realSale, realSaleLoading: saleLoading }
    );
    return auto;
  })();
  const manageInventory = watch('manage_inventory');
  const productType = watch('product_type');
  const variantRows = watch('variant_rows') || [];
  const keyFeatures = watch('key_features') || [];
  const specifications = watch('specifications') || [];
  const pros = watch('pros') || [];
  const cons = watch('cons') || [];
  const faq = watch('faq') || [];
  const [newVideoUrl, setNewVideoUrl] = useState('');
  const [showVideoEmbed, setShowVideoEmbed] = useState(false);
  const [embedSnippet, setEmbedSnippet] = useState('');
  const [videoInputError, setVideoInputError] = useState<string | null>(null);
  const [videos, setVideos] = useState<{ url: string; type?: string }[]>(
    (defaultValues as any)?.videos || []
  );
  const [videoUploading, setVideoUploading] = useState(false);
  const [videoUploadProgress, setVideoUploadProgress] = useState(0);
  const [activeTab, setActiveTab] = useState(() => readEmbedTab(window.location.search) ?? 'general');

  const [availableCategories, setAvailableCategories] = useState<any[]>([]);
  // ✅ مقداردهی اولیه از defaultValues
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>(
    (defaultValues as any)?.category_ids || []
  );
  const [categorySearch, setCategorySearch] = useState('');

  // C5 Phase 2: one canonical category forest keyed by ID. The admin API
  // returns every category as a top-level entry WITH its nested subtree
  // (include_descendants_tree), which used to duplicate every non-root
  // category and flatten the hierarchy in the picker.
  const categoryForest = useMemo(
    () => buildCategoryForest(availableCategories),
    [availableCategories]
  );

  // ── Collapsible tree state (C5). Identity-keyed by category ID. ──────────
  const [expandedCategoryIds, setExpandedCategoryIds] = useState<Set<string>>(new Set());
  const categoryInitRef = useRef(false);

  const toggleCategoryExpanded = (id: string) => {
    setExpandedCategoryIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const expandAllCategories = () => {
    const all = new Set<string>();
    const walk = (node: CategoryNode) => {
      if (node.children.length > 0) {
        all.add(node.id);
        for (const child of node.children) walk(child);
      }
    };
    categoryForest.roots.forEach(walk);
    setExpandedCategoryIds(all);
  };

  const collapseAllCategories = () => setExpandedCategoryIds(new Set());

  // On first hydration, auto-expand ancestors of selected categories so the
  // selection can be located; the user's manual toggles rule afterwards.
  useEffect(() => {
    if (categoryInitRef.current || categoryForest.roots.length === 0) return;
    categoryInitRef.current = true;
    const init = new Set<string>();
    for (const id of uniqueSelectedCategoryIds) {
      for (const anc of categoryPath(categoryForest.byId, id)) {
        if (anc.id !== id) init.add(anc.id);
      }
    }
    setExpandedCategoryIds(init);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoryForest]);

  const uniqueSelectedCategoryIds = useMemo(
    () => [...new Set(selectedCategoryIds)],
    [selectedCategoryIds]
  );

  // ── Related Products (C5 Phase 2) — form-owned live state. ──────────────
  const [relatedMode, setRelatedMode] = useState<import('@/lib/medusa-client').RelatedMode>(
    relatedInitial?.mode || 'hybrid'
  );
  const [relatedSelected, setRelatedSelected] = useState<string[]>(
    relatedInitial?.selected || []
  );
  const [relatedMeta, setRelatedMeta] = useState<Map<string, { title: string; thumbnail: string | null }>>(
    () => new Map(relatedInitial?.meta || [])
  );
  const relatedInitializedRef = useRef(false);

  useEffect(() => {
    if (!relatedInitial || relatedInitializedRef.current) return;
    relatedInitializedRef.current = true;
    setRelatedMode(relatedInitial.mode);
    setRelatedSelected(relatedInitial.selected);
    setRelatedMeta(new Map(relatedInitial.meta || []));
  }, [relatedInitial]);

  // ─── Brand Select ──────────────────────────────────────────────
  type BrandOption = { id: string; name: string; logo_url: string | null; description: string | null };
  const [brands, setBrands] = useState<BrandOption[]>([]);
  const [brandsLoading, setBrandsLoading] = useState(true);
  const [selectedBrandId, setSelectedBrandId] = useState<string>('');
  const [showEmbedInput, setShowEmbedInput] = useState(false);
  const [showQuickAddBrand, setShowQuickAddBrand] = useState(false);
  const [quickAddName, setQuickAddName] = useState('');
  const [quickAddLogoUrl, setQuickAddLogoUrl] = useState<string>('');
  const [quickAddSaving, setQuickAddSaving] = useState(false);
  const [quickAddError, setQuickAddError] = useState<string | null>(null);
  const videoFileInputRef = useRef<HTMLInputElement>(null);

  // Load brands from API
  useEffect(() => {
    (async () => {
      try {
        setBrandsLoading(true);
        const res = await adminApiFetch<{ brands: BrandOption[] }>('/admin/brands');
        setBrands(res.brands || []);
      } catch (e) { console.error(e); }
      finally { setBrandsLoading(false); }
    })();
  }, []);

  // Load videos from metadata when editing
  useEffect(() => {
    const dv = defaultValues as any;
    const metadataVideos = dv?.metadata?.videos;
    if (Array.isArray(metadataVideos) && metadataVideos.length > 0) {
      setVideos(metadataVideos);
    }
  }, [defaultValues]);

  // Sync selectedBrandId from defaultValues
  useEffect(() => {
    const dv = defaultValues as any;
    const brandName = dv?.brand_name || '';
    if (brandName && brands.length > 0) {
      const match = brands.find(b => b.name === brandName);
      if (match) {
        setSelectedBrandId(match.id);
      }
    }
  }, [defaultValues, brands]);

  const handleBrandSelect = (brandId: string) => {
    setSelectedBrandId(brandId);
    if (brandId === '__quick_add__') {
      setShowQuickAddBrand(true);
      return;
    }
    const brand = brands.find(b => b.id === brandId);
    if (brand) {
      setValue('brand_name', brand.name, { shouldDirty: true });
      setValue('brand_logo_url', brand.logo_url || '', { shouldDirty: true });
      setValue('brand', brand.name, { shouldDirty: true });
    }
  };

  const handleQuickAddSubmit = async () => {
    if (!quickAddName.trim()) return;
    setQuickAddSaving(true);
    setQuickAddError(null);
    try {
      const logo_url = quickAddLogoUrl?.trim() || null;
      const newBrand = await adminApiFetch<{ brand: BrandOption }>('/admin/brands', {
        method: 'POST',
        body: JSON.stringify({ name: quickAddName.trim(), logo_url, description: null }),
      });
      const created = newBrand.brand || newBrand;
      // Add to list and select it
      setBrands(prev => [...prev, created]);
      handleBrandSelect(created.id);
      // Reset quick-add form
      setShowQuickAddBrand(false);
      setQuickAddName('');
      setQuickAddLogoUrl('');
    } catch (e: any) {
      setQuickAddError(e?.message || 'خطا در ساخت برند');
    } finally {
      setQuickAddSaving(false);
    }
  };

  // ✅ این ref ردیابی میکنه که آیا defaultValues جدید آمده
  const initializedRef = useRef(false);

  // Guard against the percent↔price sync round-trip overwriting the
  // user-typed discount percentage (±1 drift). Tracks which field the
  // user last edited so the reciprocal write is skipped for that pass.
  const lastEditedField = useRef<'percent' | 'price' | null>(null);
  const lastEditedFieldByVariant = useRef<Record<number, 'percent' | 'price' | null>>({});

  // ✅ وقتی defaultValues از API لود شد، selectedCategoryIds رو آپدیت کن
  useEffect(() => {
    const incomingIds = (defaultValues as any)?.category_ids;
    if (
      incomingIds !== undefined &&
      !initializedRef.current &&
      incomingIds.length >= 0
    ) {
      setSelectedCategoryIds(Array.isArray(incomingIds) ? [...new Set(incomingIds)] : incomingIds);
      initializedRef.current = true;
    }
  }, [defaultValues]);

  const { fields: optionFields, append: appendOption, remove: removeOption } = useFieldArray({ control, name: 'product_options' });
  const { fields: specGroupFields, append: appendSpecGroup, remove: removeSpecGroup } = useFieldArray({ control, name: 'specifications' });
  const { fields: keyFeatureFields, append: appendKeyFeature, remove: removeKeyFeature } = useFieldArray({ control, name: 'key_features' });
  const { fields: highlightFields, append: appendHighlight, remove: removeHighlight } = useFieldArray({ control, name: 'highlights' });
  const { fields: variantFields, append: appendVariant, remove: removeVariant, replace: replaceVariants } = useFieldArray({ control, name: 'variant_rows' });

  useEffect(() => {
    (async () => {
      if (availableCategories.length > 0) return;
      try {
        const { getCategories } = await import('@/lib/medusa-client');
        setAvailableCategories(await getCategories());
      } catch {}
    })();
  }, []);

  const tabs: TabItem[] = [
    { id: 'general', label: 'اطلاعات اصلی', icon: FileText },
    { id: 'media', label: 'تصاویر', icon: Images, badge: images.length || undefined },
    { id: 'categories', label: 'دسته‌بندی', icon: FolderTree, badge: selectedCategoryIds.length || undefined },
    { id: 'metadata', label: 'اطلاعات تکمیلی', icon: Settings2 },
    { id: 'seo', label: 'سئو', icon: Tag },
    { id: 'related', label: 'محصولات مرتبط', icon: LinkIcon, badge: relatedSelected.length || undefined },
  ];
  if (productType === 'simple') {
    tabs.push({ id: 'pricing', label: 'قیمت و موجودی', icon: Tag });
  } else {
    tabs.push({ id: 'variants', label: 'متغیرها', icon: Layers3, badge: variantRows.length || undefined });
  }
  // G59-B3 — the cost engine section is merged INTO these two tabs (pricing /
  // variants) instead of living in a tab of its own; tab ids stay unchanged.

  useEffect(() => {
    if (mode === 'create' && title) {
      setValue('handle', slugify(title) || title.toLowerCase().replace(/\s+/g, '-').replace(/[^\w-]/g, ''));
    }
  }, [title, mode, setValue]);

  const handleProductTypeChange = (newType: 'simple' | 'variable') => {
    if (productType === newType) return;
    const hasData = productType === 'variable'
      ? (getValues('product_options')?.length || 0) > 0 || variantRows.length > 0
      : !!getValues('price_toman') || !!getValues('inventory_quantity');
    if (hasData && mode === 'edit') {
      const confirmed = window.confirm(
        newType === 'simple'
          ? 'تغییر به «محصول ساده» باعث حذف گزینه‌ها و واریانت‌های فعلی می‌شود. ادامه می‌دهید؟'
          : 'تغییر به «محصول متغیر» باعث می‌شود قیمت و موجودی فعلی برای تعریف واریانت‌ها استفاده شود. ادامه می‌دهید؟'
      );
      if (!confirmed) return;
    }
    setValue('product_type', newType, { shouldDirty: true });
    if (newType === 'simple') {
      setValue('product_options', [], { shouldDirty: true });
      replaceVariants([]);
    }
  };

  const handleSetThumbnail = (url: string) => setValue('thumbnail', url, { shouldDirty: true });

  const handleAddVideo = () => {
    const input = newVideoUrl.trim();
    if (!input) return;
    // Parse as URL or embed snippet
    const parsed = parseVideoUrl(input);
    if (!parsed) {
      setVideoInputError('فرمت ویدیو قابل تشخیص نیست');
      return;
    }
    setVideoInputError(null);
    // Dedup by platform:videoId (ignore query string differences)
    const isDuplicate = videos.some(v => {
      const existing = parseVideoUrl(v.url);
      return existing && existing.platform === parsed.platform && existing.videoId === parsed.videoId;
    });
    if (isDuplicate) { setNewVideoUrl(''); return; }
    // Store raw input as url (iframe snippet stored as-is), type always set
    const newVideos = [...videos, { url: input, type: parsed.platform }];
    setVideos(newVideos);
    setNewVideoUrl('');
  };

  const handleAddEmbed = () => {
    const input = embedSnippet.trim();
    if (!input) { setVideoInputError('کد جاسازی را وارد کنید'); return; }
    // Must contain <iframe
    if (!input.includes('<iframe')) {
      setVideoInputError('فرمت کد جاسازی قابل تشخیص نیست — مطمئن شوید که شامل <iframe> است');
      return;
    }
    const parsed = parseVideoUrl(input);
    if (!parsed) {
      setVideoInputError('کد جاسازی قابل تشخیص نیست');
      return;
    }
    setVideoInputError(null);
    // Dedup by platform:videoId (two snippets of same video = duplicate)
    const isDuplicate = videos.some(v => {
      const existing = parseVideoUrl(v.url);
      return existing && existing.platform === parsed.platform && existing.videoId === parsed.videoId;
    });
    if (isDuplicate) { setEmbedSnippet(''); setShowVideoEmbed(false); return; }
    // Store the RAW snippet as url, type = "iframe"
    const newVideos = [...videos, { url: input, type: parsed.platform }];
    setVideos(newVideos);
    setEmbedSnippet('');
    setShowVideoEmbed(false);
  };

  const handleRemoveVideo = (index: number) => {
    setVideos(prev => prev.filter((_, i) => i !== index));
  };

  const handleMoveVideo = (fromIndex: number, toIndex: number) => {
    setVideos(prev => {
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  };

  const handleUploadVideo = async (file: File) => {
    // Validate file type
    if (!file.type.startsWith('video/') || !['video/mp4', 'video/webm'].includes(file.type)) {
      setVideoInputError('فقط فایل MP4 یا WebM مجاز است');
      return;
    }
    // Validate file size (100MB)
    const MAX_SIZE = 100 * 1024 * 1024;
    if (file.size > MAX_SIZE) {
      setVideoInputError('حجم فایل نباید بیشتر از ۱۰۰ مگابایت باشد');
      return;
    }
    setVideoInputError(null);
    setVideoUploading(true);
    setVideoUploadProgress(0);
    try {
      const formData = new FormData();
      formData.append('files', file);
      // یکپارچه با adminApiFetch — توکن/401 مشترک (سقف و فرمت همان بالا حفظ شده)
      const data = await adminApiFetch<{ files?: Array<{ url?: string }>; uploads?: Array<{ url?: string }> }>('/admin/uploads', {
        method: 'POST',
        body: formData,
      });
      const files = data.files || data.uploads || [];
      if (files.length > 0 && files[0]?.url) {
        setVideos(prev => [...prev, { url: files[0].url!, type: 'upload' }]);
        setVideoUploadProgress(100);
      } else {
        throw new Error('URL از سرور دریافت نشد');
      }
    } catch (e: any) {
      setVideoInputError(e?.message || 'خطا در آپلود ویدیو');
    } finally {
      setVideoUploading(false);
    }
  };

  /** Build a normalised option-signature (title:value pairs, sorted, lowercased) */
  const signatureOf = (options: Record<string, string>) =>
    Object.entries(options || {})
      .map(([k, v]) => `${k.trim().toLowerCase()}:${String(v).trim().toLowerCase()}`)
      .sort()
      .join('|');

  /**
   * Generate variants via MERGE (not overwrite):
   *  - existing combination → keep its data (price/SKU/stock/sale)
   *  - new combination      → add as empty row
   *  - removed combination (with real data) → confirm before dropping
   */
  const generateVariants = () => {
    const opts = getValues('product_options') || [];
    const valid = opts.map(o => ({
      title: o.title?.trim(),
      values: (o.values_text || '').split(/[,،]/).map(v => v.trim()).filter(Boolean),
    })).filter(o => o.title && o.values.length > 0);
    if (valid.length === 0) { alert('حداقل یک گزینه با مقدار وارد کنید'); return; }

    // Build target combos (cartesian product)
    let combos: Record<string, string>[] = [{}];
    for (const opt of valid) {
      const next: Record<string, string>[] = [];
      for (const combo of combos) {
        for (const val of opt.values) next.push({ ...combo, [opt.title!]: val });
      }
      combos = next;
    }

    // Index existing variant rows by signature (for data preservation)
    const existingRows = getValues('variant_rows') || [];
    const existingBySig = new Map<string, any>();
    for (const row of existingRows) {
      const sig = signatureOf(row.options || {});
      if (sig) existingBySig.set(sig, row);
    }

    // Detect rows that will be REMOVED (have real data) → confirm
    const targetSigs = new Set(combos.map(c => signatureOf(c)));
    const removedWithData = existingRows.filter(row => {
      const sig = signatureOf(row.options || {});
      if (!sig || targetSigs.has(sig)) return false;
      return !!(row.price_toman || row.sku || row.inventory_quantity || row.sale_enabled);
    });
    if (removedWithData.length > 0) {
      const ok = window.confirm(
        `${removedWithData.length} واریانت دارای قیمت/موجودی حذف می‌شود. ادامه می‌دهید؟`
      );
      if (!ok) return;
    }

    // Build merged rows: keep data for existing sig, empty for new
    const nextRows = combos.map(combo => {
      const sig = signatureOf(combo);
      const existing = existingBySig.get(sig);
      if (existing) {
        return {
          ...existing,
          title: Object.values(combo).join(' / '),
          options: combo,
        };
      }
      return {
        title: Object.values(combo).join(' / '), sku: '', price_toman: '', inventory_quantity: '',
        manage_inventory: true, allow_backorder: false, options: combo,
      };
    });

    replaceVariants(nextRows);
  };

  const toggleCategory = (catId: string) => {
    setSelectedCategoryIds(prev =>
      prev.includes(catId) ? prev.filter(id => id !== catId) : [...prev, catId]
    );
  };

  // C5 Phase 2: render one canonical forest (dedup by ID, correctly nested,
  // unlimited depth). The old code rendered the raw API array where every
  // non-root category appeared twice (once as its own row, once nested), so
  // children were duplicated and the hierarchy looked flattened.
  const renderCategoryNode = (node: CategoryNode, level: number): React.ReactNode => {
    const hasChildren = node.children.length > 0;
    const isExpanded = expandedCategoryIds.has(node.id);
    return (
      <div key={node.id}>
        <div className="flex items-center gap-1.5">
          {hasChildren ? (
            <button
              type="button"
              onClick={() => toggleCategoryExpanded(node.id)}
              aria-expanded={isExpanded}
              aria-label={isExpanded ? `جمع‌کردن ${node.name}` : `بازکردن ${node.name}`}
              className="w-6 h-6 shrink-0 grid place-items-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-2 focus-visible:outline-indigo-500"
            >
              <ChevronDown className={cn('w-4 h-4 transition-transform', !isExpanded && '-rotate-90')} />
            </button>
          ) : (
            <span className="w-6 h-6 shrink-0" />
          )}
          <label
            className={cn(
              'flex flex-1 min-w-0 items-center gap-2 px-2 py-1.5 rounded-lg cursor-pointer transition-colors hover:bg-slate-50',
              selectedCategoryIds.includes(node.id) ? 'bg-indigo-50/50' : ''
            )}
            style={{ paddingRight: '8px' }}
          >
            <input
              type="checkbox"
              checked={selectedCategoryIds.includes(node.id)}
              onChange={() => toggleCategory(node.id)}
              className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500/20 shrink-0"
            />
            <FolderTree className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
            <span className="truncate text-sm text-slate-700">{node.name}</span>
            <span className="truncate text-[10px] text-slate-400 font-mono mr-auto">{node.handle}</span>
          </label>
        </div>
        {hasChildren && isExpanded && (
          <div className="mr-4 border-r border-slate-100 pl-1">{node.children.map((child) => renderCategoryNode(child, level + 1))}</div>
        )}
      </div>
    );
  };

  // Search over the canonical forest; each match shows its full ancestry path
  // so ambiguous names stay unambiguous and unrelated branches are excluded.
  const renderCategorySearchResults = (): React.ReactNode => {
    const q = categorySearch.trim().toLowerCase();
    const matches = flattenCategoryForest(categoryForest).filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.handle || '').toLowerCase().includes(q)
    );
    return matches.map((node) => {
      const path = formatCategoryPath(categoryPath(categoryForest.byId, node.id));
      return (
        <div key={node.id}>
          <label
            className={cn(
              'flex items-center gap-2 px-2 py-1.5 rounded-lg cursor-pointer transition-colors hover:bg-slate-50',
              selectedCategoryIds.includes(node.id) ? 'bg-indigo-50/50' : ''
            )}
            style={{ paddingRight: '8px' }}
          >
            <input
              type="checkbox"
              checked={selectedCategoryIds.includes(node.id)}
              onChange={() => toggleCategory(node.id)}
              className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500/20"
            />
            <FolderTree className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
            <div className="min-w-0">
              <span className="block truncate text-sm text-slate-700">{node.name}</span>
              {path !== node.name && (
                <span className="block truncate text-[10px] text-slate-400">{path}</span>
              )}
            </div>
            <span className="mr-auto text-[10px] font-mono text-slate-400">{node.handle}</span>
          </label>
        </div>
      );
    });
  };

  const renderCategoryTree = (): React.ReactNode => {
    if (categorySearch.trim()) return renderCategorySearchResults();
    return categoryForest?.roots?.map((node) => renderCategoryNode(node, 0)) ?? null;
  };

  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleFormSubmit = handleSubmit(
    async (values) => {
      // Merge videos into metadata.videos
      setSubmitError(null);
      const metadata = { ...((values as any).metadata || {}) };
      metadata.videos = videos;
      (values as any).metadata = metadata;
      await onSubmit({
        ...values,
        category_ids: uniqueSelectedCategoryIds,
        related_mode: relatedMode,
        related_selected: relatedSelected,
        related_meta: [...relatedMeta.entries()],
      } as any);
    },
    (invalid) => {
      // B6: validation failure MUST be visible — never silently reject.
      // G61-S4c-B2e-8g — a polluted field (DOM node/Event inside formState.errors)
      // must never turn the submit into an uncaught JSON.stringify crash; the
      // dump is best-effort only, the visible Persian toast flows out anyway.
      let invalidDump = '';
      try {
        invalidDump = JSON.stringify(invalid, null, 2);
      } catch {
        invalidDump = '[non-serialisable errors]';
      }
      console.error('[Form Invalid] full formState.errors:', invalidDump);
      const firstError = Object.keys(invalid)[0];
      if (firstError) {
        const msg = (invalid as any)[firstError]?.message || 'لطفاً فیلدهای لازم را تکمیل کنید.';
        setSubmitError(msg);
        // G61-S4c-B2e-3 — tell the quick shell which tab holds the error so it can
        // switch there and focus the field (the field may be CSS-hidden right now).
        onValidationError?.(fieldToCompactPanel(firstError), firstError, msg);
        const el = document.querySelector(`[name="${firstError}"]`);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  );

  return (
    <FormProvider {...methods}>
      {/* G61-S4c-B2e-5 — quick-only layer (QuickTabMain/QuickTabPricing) binds below via useFormContext. */}
    <form ref={formRef as React.Ref<HTMLFormElement>} onSubmit={handleFormSubmit} className="space-y-0">
      {submitError && (
        <div className="flex items-center gap-2 px-4 py-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-sm mb-4">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{submitError}</span>
        </div>
      )}
      {/* G61-S4c-B2e-2 — compact mode hides the page action bar; the modal shell owns save/cancel. */}
      {!compact && (
      <div className={cn('z-20 mb-3 border-b border-slate-200 bg-white shadow-sm', embedded ? 'rounded-xl' : 'sticky top-[var(--topbar-h)] h-[var(--pagebar-h)]')}>
        <div className="flex h-14 items-center gap-3">
          {!embedded && (
          <div className="flex min-w-0 items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-indigo-50 flex items-center justify-center shrink-0">
              <Package className="w-3.5 h-3.5 text-indigo-600" />
            </div>
            <h1 className="truncate text-sm font-semibold text-slate-800">
              {mode === 'create'
                ? 'ایجاد محصول'
                : ((title as string)?.trim() ? (title as string) : 'ویرایش محصول')}
            </h1>
          </div>
          )}
          <div className="mr-auto flex items-center gap-2.5">
            {!embedded && (
            <Link to="/products"
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-slate-600 text-sm font-medium rounded-xl hover:bg-slate-100 hover:text-slate-700 transition-colors border border-slate-200 focus-visible:outline-2 focus-visible:outline-indigo-500 focus-visible:outline-offset-2 min-h-10">
              <X className="w-4 h-4" />انصراف
            </Link>
            )}
            <button type="submit" disabled={isSubmitting}
              className={cn('inline-flex items-center justify-center gap-2 px-5 py-2 rounded-xl text-white text-sm font-semibold transition-all min-h-10',
                'bg-gradient-to-l from-indigo-600 to-indigo-500 hover:from-indigo-700 hover:to-indigo-600',
                'shadow-md shadow-indigo-200 hover:shadow-lg hover:shadow-indigo-200',
                'focus-visible:outline-2 focus-visible:outline-indigo-500 focus-visible:outline-offset-2',
                'disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none')}>
              {isSubmitting ? (
                <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />در حال ذخیره...</>
              ) : (
                <><Save className="w-4 h-4" />{mode === 'create' ? 'ایجاد محصول' : 'ذخیره تغییرات'}</>
              )}
            </button>
          </div>
        </div>
      </div>
      )}


      <div className={cn('grid grid-cols-1 gap-5 pb-4', !compact && 'lg:grid-cols-12', quick && 'gap-3 pb-1 lg:grid-cols-12')}>
        {/* G61-S4c-B2e-4e — quick: the column wrapper becomes display:contents on lg so
            the inner cards (8-col fields + 4-col media) really sit side-by-side in the
            OUTER 12-col grid instead of nesting their spans in a single column. */}
        <div className={cn('min-w-0 space-y-4', !compact && 'lg:col-span-8', quick && 'lg:contents')}>

          {/* نوع محصول + وضعیت — G61-S4c-B2e-6a: compact h-7 segmented controls in the
              sticky block directly under the modal header (title + tabs). */}
          {quick ? (
            <div className="sticky top-0 z-10 -mx-3 mb-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-slate-200 bg-background px-3 py-1.5 lg:col-span-12">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-medium text-slate-500">نوع محصول</span>
                <QSegmented
                  small
                  value={productType as 'simple' | 'variable'}
                  onChange={(v) => handleProductTypeChange(v as 'simple' | 'variable')}
                  options={[
                    { value: 'simple', label: 'ساده' },
                    { value: 'variable', label: 'متغیر' },
                  ]}
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-medium text-slate-500">وضعیت</span>
                <QSegmented
                  small
                  value={(watch('status') as 'draft' | 'published') || 'draft'}
                  onChange={(v) => setValue('status', v, { shouldDirty: true })}
                  options={[
                    { value: 'draft', label: 'پیش‌نویس' },
                    { value: 'published', label: 'منتشرشده' },
                  ]}
                />
              </div>
            </div>
          ) : (
          <div className="bg-white rounded-2xl p-5 card-shadow">
            <h3 className="text-sm font-semibold text-slate-800 mb-4">نوع محصول</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button type="button" onClick={() => handleProductTypeChange('simple')}
                className={cn('relative flex items-start gap-3 p-4 rounded-2xl border-2 text-right transition-all', productType === 'simple' ? 'border-indigo-500 bg-indigo-50/50 shadow-sm shadow-indigo-100' : 'border-slate-200 hover:border-slate-300 bg-white')}>
                <div className={cn('w-5 h-5 rounded-full border-2 flex items-center justify-center mt-0.5 flex-shrink-0', productType === 'simple' ? 'border-indigo-500' : 'border-slate-300')}>
                  {productType === 'simple' && <div className="w-2.5 h-2.5 rounded-full bg-indigo-500" />}
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-800">محصول ساده</p>
                  <p className="text-xs text-slate-500 mt-0.5 leading-5">یک محصول با یک قیمت و موجودی.</p>
                </div>
                <Box className="w-8 h-8 text-indigo-400/60 absolute left-3 top-3" />
              </button>
              <button type="button" onClick={() => handleProductTypeChange('variable')}
                className={cn('relative flex items-start gap-3 p-4 rounded-2xl border-2 text-right transition-all', productType === 'variable' ? 'border-indigo-500 bg-indigo-50/50 shadow-sm shadow-indigo-100' : 'border-slate-200 hover:border-slate-300 bg-white')}>
                <div className={cn('w-5 h-5 rounded-full border-2 flex items-center justify-center mt-0.5 flex-shrink-0', productType === 'variable' ? 'border-indigo-500' : 'border-slate-300')}>
                  {productType === 'variable' && <div className="w-2.5 h-2.5 rounded-full bg-indigo-500" />}
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-800">محصول متغیر</p>
                  <p className="text-xs text-slate-500 mt-0.5 leading-5">چند واریانت با قیمت و موجودی جداگانه.</p>
                </div>
                <GitBranch className="w-8 h-8 text-indigo-400/60 absolute left-3 top-3" />
              </button>
            </div>
          </div>
          )}

          {/* G61-S4c-B2e-5b — quick tab 1 «اصلی»: quick-only presentation layer */}
          {quick && (
            <div className={cn('lg:col-span-12', compactPanel !== COMPACT_GROUP_MAIN && 'hidden')}>
              <QuickTabMain
                brands={brands}
                brandsLoading={brandsLoading}
                selectedBrandId={selectedBrandId}
                onBrandSelect={handleBrandSelect}
                video={{
                  videos,
                  newVideoUrl,
                  setNewVideoUrl,
                  showVideoEmbed,
                  setShowVideoEmbed,
                  embedSnippet,
                  setEmbedSnippet,
                  videoInputError,
                  onAddVideo: handleAddVideo,
                  onAddEmbed: handleAddEmbed,
                  onRemoveVideo: handleRemoveVideo,
                }}
              />
            </div>
          )}

          {/* G61-S4c-B2e-5c — quick tab 2 «قیمت و موجودی»: quick-only layer (simple products) */}
          {quick && productType === 'simple' && (
            <div className={cn('lg:col-span-12', compactPanel !== COMPACT_GROUP_PRICING && 'hidden')}>
              <QuickTabPricing productId={productId} />
            </div>
          )}

          {/* G61-S4c-B2e-8d/8e/8f — quick tabs 3-5 (دسته‌بندی / محتوا و ویژگی‌ها / سئو و
              مرتبط): quick-only layers bound to the SAME form fields and the SAME
              handlers as the edit page (category_ids, key_features, description,
              warranty, handle, meta, related). */}
          {quick && productType === 'simple' && (
            <>
              <div className={cn('lg:col-span-12', compactPanel !== COMPACT_GROUP_MEDIA && 'hidden')}>
                <QuickTabCategories
                  forest={categoryForest}
                  selectedIds={selectedCategoryIds}
                  onToggle={toggleCategory}
                  onSetPrimary={(id) => setSelectedCategoryIds((prev) => [id, ...prev.filter((x) => x !== id)])}
                  loading={availableCategories.length === 0}
                />
              </div>
              <div className={cn('lg:col-span-12', compactPanel !== COMPACT_GROUP_CONTENT && 'hidden')}>
                <QuickTabContent
                  specValues={specValues}
                  onSpecValuesChange={onSpecValuesChange}
                />
              </div>
              <div className={cn('lg:col-span-12', compactPanel !== COMPACT_GROUP_SEO && 'hidden')}>
                <QuickTabSeo
                  relatedMode={relatedMode}
                  onRelatedModeChange={setRelatedMode}
                  relatedSelected={relatedSelected}
                  onRelatedSelectedChange={setRelatedSelected}
                  relatedMeta={relatedMeta}
                  excludeProductId={productId}
                />
              </div>
            </>
          )}

          {/* نوار تب */}
          {!compact && (
          <div className="bg-white/70 backdrop-blur-sm rounded-2xl p-1.5 card-shadow">
            <ProductFormTabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} />
          </div>
          )}

          {/* G59-B3 — بخش «محاسبهٔ قیمت» داخل تب‌های «قیمت و موجودی» / «متغیرها» ادغام شده است */}

          {/* تب اطلاعات اصلی — G61-S4c-B2e-4e: در quick این تب ۸ ستون است و کارت
              رسانه (گالری) در ۴ ستون کنارش مینشیند. */}
          {(activeTab === 'general' || compact) && (
            <div className={cn('bg-white rounded-2xl p-6 card-shadow space-y-4', compact && 'rounded-xl p-3', quick && compactPanel === COMPACT_GROUP_MAIN && 'hidden', quick && (compactPanel === COMPACT_GROUP_MAIN ? 'lg:col-span-8' : 'lg:col-span-12'), compact && compactPanel !== COMPACT_GROUP_MAIN && compactPanel !== COMPACT_GROUP_CONTENT && 'hidden')}>
              {/* G61-S4c-B2e-2 — گروه «اطلاعات اصلی» (panel 1) — G61-S4c-B2e-5: unmounted in quick (QuickTabMain owns these fields) */}
              {!quick && (
              <div className={cn(quick ? 'grid grid-cols-1 gap-x-3 gap-y-2 md:grid-cols-2 lg:grid-cols-3' : 'space-y-4', compact && compactPanel !== COMPACT_GROUP_MAIN && 'hidden')}>
              <div className="md:col-span-2">
              <FormField label="عنوان محصول" required error={errors.title?.message}>
                <input {...register('title')} type="text" placeholder="مثال: کفش ورزشی نایک ایر مکس" className={inp(!!errors.title)} />
              </FormField>
              </div>
              <FormField label="زیرعنوان" error={errors.subtitle?.message} hint="توضیح کوتاه زیر عنوان">
                <input {...register('subtitle')} type="text" placeholder="مثال: سبک، راحت و بادوام" className={inp(!!errors.subtitle)} />
              </FormField>
              <FormField label="توضیحات کوتاه" error={errors.short_description?.message} hint="متن کوتاه زیر عنوان در صفحه محصول">
                <textarea {...register('short_description')} rows={2} placeholder="مثال: راحتی و دوام مهندسی‌شده با فناوری پخت هم‌زمان" className={cn(inp(!!errors.short_description), 'resize-none')} />
              </FormField>
              </div>
)}
              {/* G61-S4c-B2e-2 — «توضیحات کامل» به تب ۳ (ویژگیها و محتوا) تعلق دارد؛ فقط visibility به‌صورت CSS عوض می‌شود. */}
              <div className={quick && productType === 'simple' ? 'hidden' : cn('space-y-4', compact && compactPanel !== COMPACT_GROUP_CONTENT && 'hidden')}>
              <FormField label="توضیحات کامل" error={errors.description?.message}>
                <ProductContentBlocksField
                  value={descriptionBlocksJson}
                  onChange={(next) => setValue('description_blocks_json', next, { shouldDirty: true })}
                  simpleValue={description}
                  onSimpleChange={(next) => setValue('description', next, { shouldDirty: true })}
                  allow={PRODUCT_DESCRIPTION_ALLOWLIST}
                  variant="description"
                  maxBlocks={PRODUCT_DESCRIPTION_MAX_BLOCKS}
                  maxBytes={PRODUCT_BLOCKS_MAX_BYTES}
                  label="توضیحات کامل محصول را اینجا بنویسید..."
                  hint="بلوکی: پاراگراف، تصویر، لیست ویژگی، نکتهٔ برجسته، تصویر+متن، جداکننده و فاصله."
                  codeValue={descriptionReactSource}
                  onCodeChange={(next) => setValue('description_react_source', next, { shouldDirty: true })}
                  codeCompileStatus={descriptionReactCompileStatus}
                  codeScope={descriptionReactScope}
                  onCodeScopeChange={(next) => setValue('description_react_scope', next, { shouldDirty: true })}
                />
              </FormField>
              </div>
            </div>
          )}

          {/* تب تصاویر — G61-S4c-B2e-4e: در quick گالری به تب ۱ (کنار فیلدها) منتقل شده
              و این پنل فقط در حالت کلاسیک/غیرquick به‌عنوان تب مستقل نمایش می‌یابد. */}
          {!quick && (activeTab === 'media' || compact) && (
            <div className={cn('bg-white rounded-2xl p-6 card-shadow space-y-4', compact && 'rounded-xl p-3', quick && 'lg:col-span-4', compact && compactPanel !== (quick ? COMPACT_GROUP_MAIN : COMPACT_GROUP_MEDIA) && 'hidden')}>
              <div>
                <p className="text-xs font-semibold text-slate-600 mb-2 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full" />گالری تصاویر
                </p>
                <MediaGalleryField
                  label="تصاویر محصول"
                  value={images}
                  onChange={(urls) => { setValue('images', urls, { shouldDirty: true });
                    // Default featured = first image until the user picks one explicitly.
                    if (!getValues('thumbnail') && urls[0]) setValue('thumbnail', urls[0], { shouldDirty: true });
                  }}
                  thumbnail={thumbnail}
                  onSetThumbnail={handleSetThumbnail}
                  onRemoveItem={(url) => { if (thumbnail === url) setValue('thumbnail', images.filter(i => i !== url)[0] || '', { shouldDirty: true }); }}
                  maxItems={10}
                  specKey="product-gallery"
                  hint="حداکثر ۱۰ تصویر · هر تصویر تا ۵ مگابایت"
                />
              </div>

              {/* ── Video section ─────────────────────────────────────── */}
              <div className="border-t border-slate-100 pt-4 mt-4">
                <p className="text-xs font-semibold text-slate-600 mb-3 flex items-center gap-1.5">
                  <Video className="w-3.5 h-3.5 text-indigo-500" />ویدیوهای محصول
                </p>

                {/* Video URL / embed snippet textarea */}
                <textarea
                  value={newVideoUrl}
                  onChange={e => setNewVideoUrl(e.target.value)}
                  rows={3}
                  placeholder="لینک یوتیوب/آپارات یا کل کد جاسازی <iframe ...> را اینجا بچسبانید"
                  className={cn(inp(!!videoInputError), 'text-left text-xs font-mono resize-none')} dir="ltr"
                />
                {videoInputError && (
                  <p className="text-xs text-rose-600 mt-1">{videoInputError}</p>
                )}
                <div className="flex gap-2 mt-2">
                  <button
                    type="button"
                    onClick={handleAddVideo}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />افزودن ویدیو
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowVideoEmbed(!showVideoEmbed)}
                    className="text-xs text-indigo-600 hover:text-indigo-700 font-medium bg-indigo-50 hover:bg-indigo-100 px-3 py-2 rounded-lg transition-colors"
                  >
                    {showVideoEmbed ? 'انصراف' : 'چسباندن کد جاسازی (iframe)'}
                  </button>
                </div>
                {showVideoEmbed && (
                  <div className="space-y-2 mt-2">
                    <textarea
                      value={embedSnippet}
                      onChange={e => setEmbedSnippet(e.target.value)}
                      rows={4}
                      placeholder="کد <iframe> یا کد جاسازی کامل (شامل <style>) را اینجا بچسبانید..."
                      className={cn(inp(false), 'text-left text-xs font-mono resize-none')} dir="ltr"
                    />
                    <button
                      type="button"
                      onClick={handleAddEmbed}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />افزودن از کد جاسازی
                    </button>
                  </div>
                )}

                {/* Video list */}
                {videos.length > 0 && (
                  <div className="space-y-2 mt-3">
                    <p className="text-xs font-semibold text-slate-600">ویدیوهای اضافه شده ({videos.length})</p>
                    {videos.map((v, idx) => {
                      const parsed = parseVideoUrl(v.url);
                      const label = parsed
                        ? parsed.displayTitle
                        : v.type === 'upload'
                          ? 'ویدیو • آپلود شده'
                          : v.url.substring(0, 40);
                      const typeBadge = v.type || 'youtube';
                      return (
                        <div key={idx} className="flex items-center gap-2 px-3 py-2 bg-slate-50 rounded-xl border border-slate-100 text-xs">
                          <Video className="w-4 h-4 text-indigo-500 flex-shrink-0" />
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold text-white uppercase"
                            style={{
                              backgroundColor: typeBadge === 'youtube' ? '#dc2626' : typeBadge === 'aparat' ? '#9333ea' : typeBadge === 'iframe' ? '#0891b2' : '#059669'
                            }}>
                            {typeBadge}
                          </span>
                          <span className="truncate flex-1 text-slate-700" title={v.url}>{label}</span>
                          {idx > 0 && (
                            <button type="button" onClick={() => handleMoveVideo(idx, idx - 1)}
                              className="text-slate-400 hover:text-slate-600 hover:bg-slate-200 p-1 rounded-lg transition-colors" title="حرکت به بالا">
                              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7"/></svg>
                            </button>
                          )}
                          {idx < videos.length - 1 && (
                            <button type="button" onClick={() => handleMoveVideo(idx, idx + 1)}
                              className="text-slate-400 hover:text-slate-600 hover:bg-slate-200 p-1 rounded-lg transition-colors" title="حرکت به پایین">
                              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7"/></svg>
                            </button>
                          )}
                          <button type="button" onClick={() => handleRemoveVideo(idx)}
                            className="text-rose-400 hover:text-rose-600 hover:bg-rose-50 p-1 rounded-lg transition-colors" title="حذف ویدیو">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* تب دسته‌بندی */}
          {(activeTab === 'categories' || compact) && !(quick && productType === 'simple') && (
            <div className={cn('bg-white rounded-2xl p-6 card-shadow space-y-4', compact && 'rounded-xl p-3', quick && 'lg:col-span-12', compact && compactPanel !== COMPACT_GROUP_MEDIA && 'hidden')}>
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 flex items-center justify-center">
                  <FolderTree className="w-4 h-4 text-indigo-600" />
                </div>
                <h3 className="text-base font-semibold text-slate-800">دسته‌بندی محصول</h3>
                {selectedCategoryIds.length > 0 && (
                  <span className="mr-auto text-xs bg-indigo-600 text-white px-2 py-0.5 rounded-full font-bold">
                    {selectedCategoryIds.length} انتخاب شده
                  </span>
                )}
              </div>

              {/* چیپ‌های انتخاب شده */}
              {selectedCategoryIds.length > 0 && (
                <div className="flex flex-wrap gap-1.5 p-3 bg-indigo-50/50 rounded-xl border border-indigo-100">
                  {uniqueSelectedCategoryIds.map(id => {
                    const cat = categoryForest.byId.get(id);
                    if (!cat) return null;
                    const path = formatCategoryPath(categoryPath(categoryForest.byId, id));
                    return (
                      <span key={id} title={path} className="inline-flex items-center gap-1 text-xs bg-white text-indigo-700 px-2.5 py-1 rounded-full border border-indigo-200 shadow-sm">
                        <FolderTree className="w-3 h-3" />
                        {path}
                        <button type="button" onClick={() => toggleCategory(id)} className="text-indigo-300 hover:text-rose-500 transition-colors mr-0.5">✕</button>
                      </span>
                    );
                  })}
                </div>
              )}

              {/* جستجو */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  value={categorySearch}
                  onChange={e => setCategorySearch(e.target.value)}
                  placeholder="جستجوی دسته‌بندی..."
                  className="w-full px-3.5 py-2.5 pr-10 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
                />
                {categorySearch && (
                  <button
                    type="button"
                    onClick={() => setCategorySearch('')}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* درخت دسته‌بندی */}
              {!categorySearch.trim() && categoryForest.roots.length > 0 && (
                <div className="flex items-center gap-2">
                  <button type="button" onClick={expandAllCategories} className="text-xs text-indigo-600 hover:text-indigo-700 font-medium focus-visible:outline-2 focus-visible:outline-indigo-500 rounded px-1 py-0.5">
                    باز کردن همه
                  </button>
                  <button type="button" onClick={collapseAllCategories} className="text-xs text-slate-500 hover:text-slate-700 font-medium focus-visible:outline-2 focus-visible:outline-indigo-500 rounded px-1 py-0.5">
                    بستن همه
                  </button>
                </div>
              )}
              <div className="max-h-72 overflow-y-auto space-y-0.5 border border-slate-100 rounded-xl p-2">
                {availableCategories.length === 0 ? (
                  <div className="flex flex-col items-center py-6 gap-2">
                    <div className="w-6 h-6 border-2 border-indigo-200 border-t-indigo-600 rounded-full animate-spin" />
                    <p className="text-sm text-slate-400">در حال بارگذاری دسته‌بندی‌ها...</p>
                  </div>
                ) : (
                  renderCategoryTree()
                )}
              </div>

              <p className="text-xs text-slate-400 flex items-center gap-1">
                <Info className="w-3 h-3" />دسته‌بندی‌های انتخاب شده برای محصول ذخیره می‌شوند.
              </p>
            </div>
          )}

          {/* تب قیمت و موجودی */}
          {(activeTab === 'pricing' || (compact && productType === 'simple')) && !(quick && productType === 'simple') && (
            <div className={cn('space-y-4', quick && 'lg:col-span-12', compact && !(productType === 'simple' && compactPanel === COMPACT_GROUP_PRICING) && 'hidden')}>
              {/* G61-S4c-B2e-3d — quick: display-only pricing summary strip with live
                  special-price badge + inline warning (no new inputs, no duplication). */}
              {quick && productType === 'simple' && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[12px]">
                  {(() => {
                    const base = Number(watch('price_toman') || 0);
                    const saleOn = !!watch('sale_enabled');
                    const sale = Number(watch('sale_price_toman') || 0);
                    const fmt = (n: number) => n.toLocaleString('en-US');
                    const pct = base > 0 && sale > 0 ? Math.round((1 - sale / base) * 100) : 0;
                    const bad = saleOn && sale > 0 && base > 0 && sale >= base;
                    return (
                      <>
                        <span className="text-slate-500">قیمت فروش:</span>
                        <span className="font-bold text-slate-700">{base ? fmt(base) : '—'}</span>
                        {saleOn && (<>
                          <span className="text-slate-300">|</span>
                          <span className="text-rose-500">قیمت ویژه:</span>
                          <span className="font-bold text-rose-600">{sale ? fmt(sale) : '—'}</span>
                          {pct > 0 && !bad && <span className="rounded-full bg-rose-100 px-2 py-0.5 font-bold text-rose-600">{pct}٪ تخفیف ویژه</span>}
                        </>)}
                        {bad && <span className="font-bold text-rose-600">⚠ قیمت فروش ویژه باید کمتر از قیمت فروش باشد</span>}
                        {!base && !saleOn && <span className="text-slate-400">قیمت و موجودی را در همین تب وارد کنید</span>}
                      </>
                    );
                  })()}
                </div>
              )}
              {/* G60-C 2b — MANUAL mode keeps the editable price field in its own card;
                  AUTO mode is covered by the sticky summary strip inside the pricing tab. */}
              {!isTargetCostManaged() && (
              <div className="bg-white rounded-xl border border-slate-200 p-4 lg:p-5">
                <div className="flex items-center gap-2 mb-5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-50 flex items-center justify-center">
                    <Tag className="w-4 h-4 text-emerald-600" />
                  </div>
                  <h3 className="text-base font-semibold text-slate-800">قیمت‌گذاری</h3>
                  <span className="mr-auto text-xs text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100 font-medium">تومان</span>
                  {/* G59-D R2 — 3-state applied chip for AUTO targets */}
                  {isTargetCostManaged() && draftPricingMode.preview?.productLevel && (
                    <span
                      data-g59d="applied-chip"
                      data-g59d-state={draftPricingMode.preview.productLevel.state}
                      className={cn(
                        'inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-full border whitespace-nowrap',
                        draftPricingMode.preview.productLevel.state === 'pending'
                          ? 'text-amber-700 bg-amber-50 border-amber-200'
                          : draftPricingMode.preview.productLevel.state === 'scheduled'
                            ? 'text-blue-700 bg-blue-50 border-blue-200'
                            : 'text-emerald-700 bg-emerald-50 border-emerald-200'
                      )}
                    >
                      {draftPricingMode.preview.productLevel.state === 'pending' && (
                        <><Info className="w-3 h-3" />پیش‌نمایش — هنوز اعمال نشده</>
                      )}
                      {draftPricingMode.preview.productLevel.state === 'scheduled' && (
                        <><Clock className="w-3 h-3" />زمان‌بندی‌شده — از {draftPricingMode.preview.productLevel.starts_at ? formatDate(draftPricingMode.preview.productLevel.starts_at) : '—'}</>
                      )}
                      {draftPricingMode.preview.productLevel.state === 'applied' && (
                        <><CheckCircle2 className="w-3 h-3" />اعمال‌شده</>
                      )}
                    </span>
                  )}
                </div>
                <FormField
                  label="قیمت محصول (تومان)"
                  hint={isTargetCostManaged() ? 'محاسبه خودکار از بخش هزینه' : 'بدون کاما — مثال: ۸۵۰۰۰'}
                >
                  {isTargetCostManaged() ? (
                    <div className="relative">
                      <input
                        type="text"
                        readOnly
                        tabIndex={-1}
                        aria-readonly="true"
                        data-g59d="auto-list-price"
                        value={managedListFor() == null ? '—' : formatToman(managedListFor() as number)}
                        className={cn(inp(false), 'pl-16 text-left bg-slate-50 text-slate-600 cursor-not-allowed')}
                        dir="ltr"
                      />
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 font-medium bg-slate-50 px-1.5 py-0.5 rounded-md">تومان</span>
                    </div>
                  ) : (
                    <div className="relative">
                      <input {...register('price_toman')} type="number" min="0" step="1000" placeholder="85000"
                        className={cn(inp(false), 'pl-16 text-left')} dir="ltr"
                        onWheel={blockWheelChange} onKeyDown={blockArrowChange} />
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 font-medium bg-slate-50 px-1.5 py-0.5 rounded-md">تومان</span>
                    </div>
                  )}
                </FormField>

                {/* G59-D R2 — special-sale row in the top card (AUTO + sale ON) */}
                {isTargetCostManaged() &&
                  draftPricingMode.preview?.productLevel?.sale_enabled === true && (
                    <FormField
                      label="قیمت فروش ویژه (تومان)"
                      hint="محاسبه خودکار از بخش هزینه"
                    >
                      <div className="relative">
                        <input
                          type="text"
                          readOnly
                          tabIndex={-1}
                          aria-readonly="true"
                          data-g59d="auto-special-price"
                          value={
                            draftPricingMode.preview.productLevel.special_toman == null
                              ? '—'
                              : formatToman(draftPricingMode.preview.productLevel.special_toman)
                          }
                          className={cn(inp(false), 'pl-16 text-left bg-rose-50/40 text-rose-600 cursor-not-allowed')}
                          dir="ltr"
                        />
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-rose-400 font-medium bg-rose-50 px-1.5 py-0.5 rounded-md">تومان</span>
                        {draftPricingMode.preview.productLevel.special_percent != null && (
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-rose-500 bg-rose-100 px-2 py-0.5 rounded-full">
                            {toPersianDigits(draftPricingMode.preview.productLevel.special_percent)}٪ تخفیف
                          </span>
                        )}
                      </div>
                    </FormField>
                  )}

                {/* ── Sale / Discount subsection ──
                    G59-D: fully HIDDEN for cost-managed (auto) targets — the
                    engine in «محاسبه قیمت» owns their list + special prices. */}
                {!isTargetCostManaged() && (
                <div className="mt-5 pt-5 border-t border-slate-100">
                  <label className="flex items-center justify-between cursor-pointer p-3 rounded-xl bg-slate-50 border border-slate-100 hover:bg-slate-100 transition-colors">
                    <div>
                      <p className="text-sm font-medium text-slate-700">فعال‌سازی تخفیف</p>
                      <p className="text-xs text-slate-400 mt-0.5">با فعال‌سازی، قیمت حراجی تعریف می‌شود</p>
                    </div>
                    <div className="relative">
                      <input {...register('sale_enabled')} type="checkbox" className="sr-only peer"
                        disabled={isTargetCostManaged()}
                        checked={isTargetCostManaged() ? costManaged.productLevelSaleEnabled : undefined} />
                      <div className={cn('w-10 h-6 bg-slate-200 peer-checked:bg-rose-500 rounded-full transition-colors', isTargetCostManaged() && 'opacity-50')}></div>
                      <div className={cn('absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform peer-checked:translate-x-4', isTargetCostManaged() && 'opacity-70')}></div>
                    </div>
                  </label>

                  {simpleSaleEffective() && (
                    <div className="mt-3 space-y-3 p-3 rounded-xl bg-rose-50/50 border border-rose-100">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <FormField label="درصد تخفیف" hint="مثال: ۲۰">
                          <input
                            {...register('sale_percent')}
                            type="number"
                            min="1"
                            max="99"
                            placeholder="۲۰"
                            className={cn(inp(!!errors.sale_percent), 'text-left')}
                            dir="ltr"
                            onWheel={blockWheelChange} onKeyDown={blockArrowChange}
                            onChange={(e) => {
                              lastEditedField.current = 'percent'
                              const pct = Number(e.target.value)
                              const base = Number(watch('price_toman') || 0)
                              if (pct > 0 && pct <= 99 && base > 0) {
                                // Bug A: use the shared helper — no 1000-rounding.
                                // 50% of 35000 must be exactly 17500.
                                setValue('sale_price_toman', String(computeSalePrice(base, pct)))
                              }
                              setTimeout(() => { lastEditedField.current = null }, 0)
                            }}
                          />
                        </FormField>
                        <FormField label="قیمت با تخفیف (تومان)" hint="بدون کاما">
                          <input
                            {...register('sale_price_toman')}
                            type="number"
                            min="1000"
                            placeholder="68000"
                            className={cn(inp(!!errors.sale_price_toman), 'text-left')}
                            dir="ltr"
                            onWheel={blockWheelChange} onKeyDown={blockArrowChange}
                            onChange={(e) => {
                              if (lastEditedField.current === 'percent') {
                                lastEditedField.current = null
                                return
                              }
                              lastEditedField.current = 'price'
                              const salePrice = Number(e.target.value)
                              const base = Number(watch('price_toman') || 0)
                              if (salePrice > 0 && base > 0 && salePrice < base) {
                                const pct = Math.round((1 - salePrice / base) * 100)
                                setValue('sale_percent', String(pct))
                              }
                              setTimeout(() => { lastEditedField.current = null }, 0)
                            }}
                          />
                        </FormField>
                      </div>

                      {watch('sale_price_toman') && watch('price_toman') && (
                        <p className="text-xs text-emerald-600 font-medium">
                          {(() => {
                            const base = Number(watch('price_toman') || 0)
                            const sale = Number(watch('sale_price_toman') || 0)
                            if (sale >= base) return 'قیمت تخفیف باید کمتر از قیمت اصلی باشد'
                            const savings = base - sale
                            const pct = Math.round((savings / base) * 100)
                            return `💰 صرفه‌جویی: ${savings.toLocaleString()} تومان (${pct}٪)`
                          })()}
                        </p>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <JalaliDateInput
                          label="شروع تخفیف"
                          value={watch('sale_starts_at')}
                          onChange={(v) => setValue('sale_starts_at', v || '')}
                        />
                        <JalaliDateInput
                          label="پایان تخفیف"
                          value={watch('sale_ends_at')}
                          onChange={(v) => setValue('sale_ends_at', v || '')}
                          minDate={watch('sale_starts_at')}
                        />
                      </div>
                    </div>
                  )}
                </div>
                )}

                </div>
              )}

              {/* G59-B3 / G60-C — بخش «هزینه و محاسبهٔ قیمت» (ادغام‌شده در این تب).
                  G60-C: the outer CollapsibleCard wrapper was removed — the pricing tab
                  now owns its own card structure, and the old wrapper duplicated the
                  «هزینه و محاسبهٔ قیمت» header (it rendered twice). */}
              <div id="cost-section" className="scroll-mt-4">
                <ProductCostPricingTab
                  productId={productId}
                  variants={variants.map((v) => ({ id: v.id, title: v.title, sku: v.sku }))}
                  isVariable={false}
                />
              </div>

              {/* g) G60-C 2b.1 — Card4 «SKU و موجودی انبار» (ONE row at md+, compact). */}
              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-indigo-50 flex items-center justify-center">
                    <Package className="w-3.5 h-3.5 text-indigo-600" />
                  </div>
                  <h3 className="text-sm font-semibold text-slate-800">SKU و موجودی انبار</h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                  <div className="md:col-span-5">
                    <FormField label="شناسه SKU (اختیاری)">
                      <input {...register('sku')} type="text" placeholder="کد یکتا — مثال: NIKE-AIR-001"
                        className={cn(inp(false), 'font-mono text-left text-xs')} dir="ltr"
                        onWheel={blockWheelChange} onKeyDown={blockArrowChange} />
                    </FormField>
                  </div>
                  <label
                    className="md:col-span-3 flex items-center justify-between gap-2 cursor-pointer p-2.5 rounded-xl bg-slate-50 border border-slate-100 hover:bg-slate-100 transition-colors text-xs font-medium text-slate-600"
                    title="خاموش = موجودی نامحدود"
                  >
                    <span>مدیریت موجودی</span>
                    <span className="relative shrink-0">
                      <input {...register('manage_inventory')} type="checkbox" className="sr-only peer" />
                      <div className="w-9 h-5 bg-slate-200 peer-checked:bg-indigo-600 rounded-full transition-colors"></div>
                      <div className="absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform peer-checked:translate-x-4"></div>
                    </span>
                  </label>
                  {manageInventory && (
                    <>
                      <div className="md:col-span-2">
                        <FormField label="تعداد در انبار">
                          <input {...register('inventory_quantity')} type="number" min="0" placeholder="مثال: 50" className={cn(inp(false), 'text-left')} dir="ltr" onWheel={blockWheelChange} onKeyDown={blockArrowChange} />
                        </FormField>
                      </div>
                      <label
                        className="md:col-span-2 flex items-center justify-between gap-2 cursor-pointer p-2.5 rounded-xl bg-slate-50 border border-slate-100 hover:bg-slate-100 transition-colors text-xs font-medium text-slate-600"
                        title="با موجودی صفر هم سفارش پذیرفته می‌شود"
                      >
                        <span>پیش‌سفارش</span>
                        <span className="relative shrink-0">
                          <input {...register('allow_backorder')} type="checkbox" className="sr-only peer" />
                          <div className="w-9 h-5 bg-slate-200 peer-checked:bg-indigo-600 rounded-full transition-colors"></div>
                          <div className="absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform peer-checked:translate-x-4"></div>
                        </span>
                      </label>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* تب متغیرها */}
          {(activeTab === 'variants' || (compact && productType === 'variable')) && (
            <div className={cn('bg-white rounded-2xl p-6 card-shadow space-y-5', quick && 'lg:col-span-12', compact && !(productType === 'variable' && compactPanel === COMPACT_GROUP_PRICING) && 'hidden')}>
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 flex items-center justify-center"><Layers3 className="w-4 h-4 text-indigo-600" /></div>
                <h3 className="text-base font-semibold text-slate-800">متغیرها (Variants)</h3>
              </div>
              <div className="space-y-5">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold text-slate-700 flex items-center gap-1.5"><Settings2 className="w-4 h-4 text-indigo-500" />تعریف گزینه‌ها</p>
                    <button type="button" onClick={() => appendOption({ title: '', values_text: '' })}
                      className="inline-flex items-center gap-1 text-xs text-indigo-600 hover:text-indigo-700 font-semibold bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-lg transition-colors">
                      <Plus className="w-3.5 h-3.5" />افزودن گزینه
                    </button>
                  </div>
                  {optionFields.length === 0 ? (
                    <div className="text-center py-6 rounded-xl border-2 border-dashed border-slate-200">
                      <Layers3 className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                      <p className="text-sm text-slate-500 font-medium">هنوز گزینه‌ای تعریف نشده</p>
                      <p className="text-xs text-slate-400 mt-1">مثلاً «رنگ» یا «سایز» اضافه کنید</p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {optionFields.map((field, idx) => {
                        const current = (getValues('product_options') || [])[idx] || { title: '', values_text: '' };
                        return (
                          <AttributeOptionPicker
                            key={field.id}
                            value={current as OptionRowValue}
                            onChange={(next) => {
                              setValue(`product_options.${idx}.title`, next.title, { shouldDirty: true });
                              setValue(`product_options.${idx}.values_text`, next.values_text, { shouldDirty: true });
                              setValue(`product_options.${idx}.attribute_id`, next.attribute_id || '', { shouldDirty: true });
                              setValue(`product_options.${idx}.display_type`, next.display_type || '', { shouldDirty: true });
                            }}
                            onRemove={() => removeOption(idx)}
                          />
                        );
                      })}
                      <button type="button" onClick={generateVariants}
                        className="w-full mt-2 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-l from-indigo-600 to-indigo-500 text-white text-sm font-semibold hover:from-indigo-700 hover:to-indigo-600 transition-all shadow-sm shadow-indigo-200">
                        <Layers3 className="w-4 h-4" />ساخت خودکار واریانت‌ها
                      </button>
                    </div>
                  )}
                </div>
                {variantFields.length > 0 && (
                  <div className="space-y-3 pt-4 border-t border-slate-100">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold text-slate-700">لیست واریانت‌ها <span className="mr-2 text-xs font-normal text-slate-400">({toPersianDigits(variantFields.length)} مورد)</span></p>
                      <button type="button" onClick={() => appendVariant({ title: '', sku: '', price_toman: '', inventory_quantity: '', manage_inventory: true, allow_backorder: false, options: {} })}
                        className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-700 font-medium bg-slate-50 hover:bg-slate-100 px-3 py-1.5 rounded-lg transition-colors border border-slate-200">
                        <Plus className="w-3.5 h-3.5" />افزودن دستی
                      </button>
                    </div>
                    <div className="space-y-2">
                      {variantFields.map((field, idx) => {
                        const variantManageInv = watch(`variant_rows.${idx}.manage_inventory`);
                        const variantPrice = watch(`variant_rows.${idx}.price_toman`);
                        // G59-B3 — this variant's price is owned by «محاسبهٔ قیمت»
                        const rowCostManaged = isTargetCostManaged(idx);
                        return (
                          <div key={field.id} className="flex flex-col gap-2 p-2 rounded-xl bg-slate-50 border border-slate-100">
                            {rowCostManaged && (
                              <p className="text-[10px] text-slate-400 px-1">قیمت این واریانت از بخش «هزینه و محاسبهٔ قیمت» مدیریت می‌شود.</p>
                            )}
                            <div className="flex flex-wrap gap-2 items-center">
                              <input {...register(`variant_rows.${idx}.title`)} placeholder="عنوان" className={cn(inp(false), 'flex-[2] text-xs py-2 min-w-[80px]')} />
                              <input {...register(`variant_rows.${idx}.sku`)} placeholder="SKU" className={cn(inp(false), 'flex-1 text-xs py-2 font-mono min-w-[70px]')} dir="ltr" />
                              {rowCostManaged ? (
                                <input
                                  type="text"
                                  readOnly
                                  tabIndex={-1}
                                  aria-readonly="true"
                                  data-g59d="auto-list-price"
                                  title="محاسبه خودکار از بخش هزینه"
                                  value={managedListFor(idx) == null ? '—' : formatToman(managedListFor(idx) as number)}
                                  className={cn(inp(false), 'flex-1 text-xs py-2 min-w-[70px] bg-slate-100 text-slate-500 cursor-not-allowed text-left')}
                                  dir="ltr"
                                />
                              ) : (
                                <input {...register(`variant_rows.${idx}.price_toman`)} type="number" placeholder="قیمت" className={cn(inp(false), 'flex-1 text-xs py-2 min-w-[70px]')} dir="ltr" onWheel={blockWheelChange} onKeyDown={blockArrowChange} />
                              )}
                              <input {...register(`variant_rows.${idx}.inventory_quantity`)} type="number" placeholder="تعداد" disabled={!variantManageInv} className={cn(inp(!!errors.variant_rows?.[idx]?.inventory_quantity), 'flex-1 text-xs py-2 min-w-[70px]', !variantManageInv && 'opacity-40 cursor-not-allowed')} dir="ltr" onWheel={blockWheelChange} onKeyDown={blockArrowChange} />
                              <label className="flex items-center gap-1 text-[10px] text-slate-500 cursor-pointer whitespace-nowrap" title={variantManageInv ? 'خاموش = نامحدود' : 'روشن = مدیریت موجودی'}>
                                <input {...register(`variant_rows.${idx}.manage_inventory`)} type="checkbox" className="sr-only peer" />
                                <div className="w-7 h-4 bg-slate-200 peer-checked:bg-indigo-500 rounded-full transition-colors relative">
                                  <div className="absolute top-0.5 left-0.5 w-3 h-3 bg-white rounded-full shadow transition-transform peer-checked:translate-x-3"></div>
                                </div>
                                <span className="hidden sm:inline">مدیریت موجودی</span>
                              </label>
                              <button type="button" onClick={() => removeVariant(idx)} className="p-1.5 rounded-lg text-rose-400 hover:text-rose-600 hover:bg-rose-50"><Trash2 className="w-3.5 h-3.5" /></button>
                            </div>
                            {/* ── Per-variant sale toggle — HIDDEN for cost-managed (auto) rows:
                                the engine in «محاسبه قیمت» owns their list + special prices. ── */}
                            {!rowCostManaged && (<>
                            <div className="flex items-center gap-2 px-1">
                              <label className="flex items-center gap-1.5 cursor-pointer">
                                <input {...register(`variant_rows.${idx}.sale_enabled`)} type="checkbox" className="sr-only peer" disabled={rowCostManaged}
                              checked={rowCostManaged ? saleEffectiveForRow(idx) : undefined} />
                                <div className={cn('w-8 h-5 bg-slate-200 peer-checked:bg-rose-500 rounded-full transition-colors relative', rowCostManaged && 'opacity-50')}>
                                  <div className="absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform peer-checked:translate-x-3"></div>
                                </div>
                                <span className="text-[10px] font-medium text-slate-600 peer-checked:text-rose-600">فعال‌سازی تخفیف برای این {field.title || 'واریانت'}</span>
                              </label>
                            </div>
                            {saleEffectiveForRow(idx) && (
                              <div className="space-y-2 px-1">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  <div className="space-y-1">
                                    <label className="text-[10px] font-medium text-slate-500">درصد تخفیف</label>
                                    <input
                                      {...register(`variant_rows.${idx}.sale_percent`)}
                                      type="number"
                                      min="1"
                                      max="99"
                                      placeholder="۲۰"
                                      className={cn(inp(false), 'text-xs py-1.5 text-left')}
                                      dir="ltr"
                                      onWheel={blockWheelChange} onKeyDown={blockArrowChange}
                                      onChange={(e) => {
                                        lastEditedFieldByVariant.current[idx] = 'percent'
                                        const pct = Number(e.target.value)
                                        const base = Number(variantPrice || 0)
                                        if (pct > 0 && pct <= 99 && base > 0) {
                                          // Bug A: use the shared helper — no 1000-rounding.
                                          setValue(`variant_rows.${idx}.sale_price_toman`, String(computeSalePrice(base, pct)))
                                        }
                                        setTimeout(() => { lastEditedFieldByVariant.current[idx] = null }, 0)
                                      }}
                                    />
                                  </div>
                                  <div className="space-y-1">
                                    <label className="text-[10px] font-medium text-slate-500">قیمت با تخفیف (تومان)</label>
                                    <input
                                      {...register(`variant_rows.${idx}.sale_price_toman`)}
                                      type="number"
                                      min="1000"
                                      placeholder="68000"
                                      className={cn(inp(false), 'text-xs py-1.5 text-left')}
                                      dir="ltr"
                                      onWheel={blockWheelChange} onKeyDown={blockArrowChange}
                                      onChange={(e) => {
                                        if (lastEditedFieldByVariant.current[idx] === 'percent') {
                                          lastEditedFieldByVariant.current[idx] = null
                                          return
                                        }
                                        lastEditedFieldByVariant.current[idx] = 'price'
                                        const salePrice = Number(e.target.value)
                                        const base = Number(variantPrice || 0)
                                        if (salePrice > 0 && base > 0 && salePrice < base) {
                                          const pct = Math.round((1 - salePrice / base) * 100)
                                          setValue(`variant_rows.${idx}.sale_percent`, String(pct))
                                        }
                                        setTimeout(() => { lastEditedFieldByVariant.current[idx] = null }, 0)
                                      }}
                                    />
                                  </div>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  <JalaliDateInput
                                    label="شروع تخفیف"
                                    value={watch(`variant_rows.${idx}.sale_starts_at`)}
                                    onChange={(v) => setValue(`variant_rows.${idx}.sale_starts_at`, v || '')}
                                  />
                                  <JalaliDateInput
                                    label="پایان تخفیف"
                                    value={watch(`variant_rows.${idx}.sale_ends_at`)}
                                    onChange={(v) => setValue(`variant_rows.${idx}.sale_ends_at`, v || '')}
                                    minDate={watch(`variant_rows.${idx}.sale_starts_at`)}
                                  />
                                </div>
                              </div>
                            )}
                            </>)}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* G59-B3 / G60-C — بخش «هزینه و محاسبهٔ قیمت» (ادغام‌شده در این تب).
                  G60-C: outer CollapsibleCard wrapper removed (duplicated header). */}
              <div id="cost-section" className="scroll-mt-4">
                <ProductCostPricingTab
                  productId={productId}
                  variants={variants.map((v) => ({ id: v.id, title: v.title, sku: v.sku }))}
                  isVariable={true}
                />
              </div>
            </div>
          )}

          {/* تب اطلاعات تکمیلی */}
          {(activeTab === 'metadata' || compact) && !(quick && productType === 'simple') && (
            <div className={cn('bg-white rounded-2xl p-6 card-shadow space-y-6', compact && 'rounded-xl p-3 space-y-4', quick && 'lg:col-span-12', quick && compactPanel === COMPACT_GROUP_MAIN && 'hidden', compact && compactPanel !== COMPACT_GROUP_MAIN && compactPanel !== COMPACT_GROUP_CONTENT && compactPanel !== COMPACT_GROUP_SEO && 'hidden')}>
              {!compact && (
              <div className="flex items-center gap-2 mb-4">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 flex items-center justify-center">
                  <Settings2 className="w-4 h-4 text-indigo-600" />
                </div>
                <h3 className="text-base font-semibold text-slate-800">اطلاعات تکمیلی محصول</h3>
              </div>
              )}

              {/* G61-S4c-B2e-2 — بخش‌های «برند/برچسب/امتیاز» → تب ۱ — G61-S4c-B2e-5: unmounted in quick (QuickTabMain owns these fields) */}
              {!quick && (
              <div className={cn('space-y-6', quick && 'space-y-3', compact && compactPanel !== COMPACT_GROUP_MAIN && 'hidden')}>
              {/* ── Product Badge Section ───────────────────────────── */}
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-violet-50 flex items-center justify-center">
                    <Tag className="w-3.5 h-3.5 text-violet-600" />
                  </div>
                  <p className="text-sm font-semibold text-slate-700">برچسب محصول (Badge)</p>
                </div>

                {/* Radio: auto / manual / none — G61-S4c-B2e-4d: quick = one compact
                    segmented row (no big cards); classic keeps the card radios. */}
                {quick ? (
                  <div className="inline-flex overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                    {([
                      { id: 'auto', label: 'خودکار' },
                      { id: 'manual', label: 'دستی' },
                      { id: 'none', label: 'بدون' },
                    ] as const).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setValue('badge_mode', opt.id, { shouldDirty: true })}
                        className={cn(
                          'px-3 py-1.5 text-xs font-bold transition-colors',
                          badgeMode === opt.id ? 'bg-violet-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {([
                    { id: 'auto', label: 'خودکار', desc: 'بر اساس تخفیف/جدید بودن' },
                    { id: 'manual', label: 'دستی', desc: 'انتخاب دستی متن و رنگ' },
                    { id: 'none', label: 'بدون برچسب', desc: 'نمایش هیچ ربانی' },
                  ] as const).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setValue('badge_mode', opt.id, { shouldDirty: true })}
                      className={cn(
                        'relative flex items-start gap-2.5 p-3 rounded-xl border-2 text-right transition-all cursor-pointer',
                        badgeMode === opt.id
                          ? 'border-violet-500 bg-violet-50/60 shadow-sm shadow-violet-100'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      )}
                    >
                      <span className={cn('w-4 h-4 rounded-full border-2 mt-0.5 flex-shrink-0 flex items-center justify-center', badgeMode === opt.id ? 'border-violet-500' : 'border-slate-300')}>
                        {badgeMode === opt.id && <span className="w-2 h-2 rounded-full bg-violet-500" />}
                      </span>
                      <span>
                        <span className="block text-xs font-bold text-slate-800">{opt.label}</span>
                        <span className="block text-[10px] text-slate-400 mt-0.5 leading-4">{opt.desc}</span>
                      </span>
                    </button>
                  ))}
                </div>
                )}

                {/* Auto mode hint */}
                {badgeMode === 'auto' && (
                  <p className="text-xs text-slate-500 bg-slate-50 border border-slate-100 rounded-lg px-3 py-2 flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 text-indigo-500 flex-shrink-0" />
                    برچسب بر اساس این قوانین خودکار تعیین می‌شود: تخفیف از قیمت واقعی ثبت‌شده (price list فروش) خوانده می‌شود؛ اگر هنوز ذخیره نشده باشد درصد فرم نمایش داده می‌شود؛ محصول تازه (کمتر از ۱۴ روز) → «جدید».
                  </p>
                )}

                {/* Manual mode controls */}
                {badgeMode === 'manual' && (
                  <div className="space-y-3 p-3 rounded-xl bg-slate-50 border border-slate-100">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-slate-600">نوع برچسب</label>
                        <select
                          value={badgeManualKey || 'custom'}
                          onChange={(e) => {
                            const key = e.target.value as BadgeKey;
                            setValue('badge_manual_key', key, { shouldDirty: true });
                            // Pre-fill label & color from the preset when a preset key is chosen
                            if (key !== 'custom') {
                              setValue('badge_manual_label', BADGE_PRESET_LABELS[key], { shouldDirty: true });
                              setValue('badge_manual_color', BADGE_PRESET_COLORS[key], { shouldDirty: true });
                            }
                          }}
                          className={cn(inp(!!(errors as any)?.badge_manual_key), 'cursor-pointer text-sm')}
                        >
                          <option value="sale">تخفیف (sale)</option>
                          <option value="new">جدید (new)</option>
                          <option value="bestseller">پرفروش (bestseller)</option>
                          <option value="trending">در حال رشد (trending)</option>
                          <option value="custom">سفارشی (custom)</option>
                        </select>
                      </div>
                      <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-slate-600">متن برچسب {badgeMode === 'manual' && <span className="text-rose-500">*</span>}</label>
                        <input
                          {...register('badge_manual_label')}
                          type="text"
                          placeholder="مثال: پرفروش"
                          className={inp(!!(errors as any)?.badge_manual_label)}
                        />
                        {(errors as any)?.badge_manual_label && (
                          <p className="text-[10px] text-rose-600">متن برچسب الزامی است</p>
                        )}
                      </div>
                      <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-slate-600">رنگ برچسب {badgeMode === 'manual' && <span className="text-rose-500">*</span>}</label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={/^#[0-9a-fA-F]{6}$/.test(badgeManualColor) ? badgeManualColor : '#6366f1'}
                            onChange={(e) => setValue('badge_manual_color', e.target.value, { shouldDirty: true })}
                            className="w-10 h-10 rounded-lg border border-slate-200 cursor-pointer bg-white p-0.5"
                          />
                          <input
                            {...register('badge_manual_color')}
                            type="text"
                            dir="ltr"
                            placeholder="#ef4444"
                            className={cn(inp(!!(errors as any)?.badge_manual_color), 'font-mono text-left text-sm')}
                          />
                        </div>
                        {(errors as any)?.badge_manual_color && (
                          <p className="text-[10px] text-rose-600">رنگ باید کد هگز معتبر باشد (مثل #ef4444)</p>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* None mode hint */}
                {badgeMode === 'none' && (
                  <p className="text-xs text-slate-500 bg-slate-50 border border-slate-100 rounded-lg px-3 py-2 flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                    هیچ برچسبی روی تصویر محصول نمایش داده نمی‌شود.
                  </p>
                )}

                {/* ── Live preview ── */}
                <div>
                  <p className="text-xs font-semibold text-slate-600 mb-2 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 bg-violet-500 rounded-full" />پیش‌نمایش زنده
                  </p>
                  <div className="relative aspect-square w-44 rounded-xl overflow-hidden bg-slate-100 border border-slate-200">
                    {badgeThumbnail ? (
                      <img src={badgeThumbnail} alt="پیش‌نمایش برچسب" className="w-full h-full object-cover"
                        onError={(e) => { (e.target as HTMLImageElement).style.opacity = '0.3'; }} />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <ImageIcon className="w-8 h-8 text-slate-300" />
                      </div>
                    )}
                    <ProductRibbon badge={resolvedBadge} />
                    {saleLoading && badgeMode === 'auto' && (
                      <span className="absolute bottom-2 inset-x-0 text-center text-[10px] text-slate-400">
                        در حال بررسی تخفیف…
                      </span>
                    )}
                    {!saleLoading && resolvedBadge?.note && (
                      <span className="absolute bottom-2 inset-x-0 text-center text-[10px] font-bold text-amber-600">
                        {resolvedBadge.note}
                      </span>
                    )}
                    {!resolvedBadge && badgeMode !== 'none' && !saleLoading && (
                      <span className="absolute bottom-2 inset-x-0 text-center text-[10px] text-slate-400">
                        {badgeMode === 'auto' ? 'بدون برچسب (شرایط خودکار برقرار نیست)' : 'برچسبی نمایش داده نمی‌شود'}
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1.5">ربان روی گوشه بالا-چپ تصویر شاخص نمایش داده می‌شود.</p>
                </div>
              </div>

              {/* برند - Select Dropdown */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-slate-700">برند</label>
                  {brandsLoading ? (
                    <div className="flex items-center gap-2 px-3.5 py-2.5 text-sm border rounded-xl bg-slate-50 text-slate-400">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      در حال بارگذاری برندها...
                    </div>
                  ) : (
                    <select
                      value={selectedBrandId}
                      onChange={e => handleBrandSelect(e.target.value)}
                      className={cn(inp(false), 'cursor-pointer')}
                    >
                      <option value="">بدون برند</option>
                      {brands.map(b => (
                        <option key={b.id} value={b.id}>
                          {b.name}{b.description ? ` — ${b.description}` : ''}
                        </option>
                      ))}
                      <option value="__quick_add__" className="text-indigo-600 font-semibold">
                        + ساخت برند جدید
                      </option>
                    </select>
                  )}
                  {selectedBrandId && (() => {
                    const brand = brands.find(b => b.id === selectedBrandId);
                    if (!brand) return null;
                    return (
                      <div className="flex items-center gap-2 mt-1.5 p-2 rounded-lg bg-indigo-50/50 border border-indigo-100">
                        {brand.logo_url ? (
                          <img src={brand.logo_url} alt={brand.name} className="w-7 h-7 rounded object-contain bg-white" />
                        ) : (
                          <div className="w-7 h-7 rounded bg-indigo-100 flex items-center justify-center text-indigo-600 font-bold text-xs">{brand.name[0]}</div>
                        )}
                        <span className="text-xs font-medium text-indigo-700">{brand.name}</span>
                      </div>
                    );
                  })()}
                </div>
                {/* مدل (پنهان) - hidden inputs برای brand_name, brand_logo_url, brand */}
                <input type="hidden" {...register('brand_name')} />
                <input type="hidden" {...register('brand_logo_url')} />
                <input type="hidden" {...register('brand')} />
                <FormField label="مدل" hint="مثال: AF400">
                  <input {...register('model')} type="text" placeholder="AF400" className={inp(false)} />
                </FormField>
              </div>

              {/* لیبل نوع محصول */}
              <div className="pt-2">
                <FormField label="لیبل نوع محصول" hint="مثال: سرخ کن بدون روغن (کنار برند نمایش می‌یابد)">
                  <input {...register('product_type_label')} type="text" placeholder="سرخ کن بدون روغن" className={inp(false)} />
                </FormField>
              </div>

              {/* امتیاز، تعداد نظرات */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <FormField label="امتیاز" hint="مثال: 4.7">
                  <input {...register('rating')} type="text" placeholder="4.7" className={inp(false)} />
                </FormField>
                <FormField label="تعداد نظرات" hint="مثال: 123">
                  <input {...register('review_count')} type="text" placeholder="123" className={inp(false)} />
                </FormField>
              </div>
              </div>
)}

              {/* G61-S4c-B2e-2 — بخش‌های «ویژگی‌ها و گارانتی» → تب ۳ */}
              <div className={cn('space-y-6', quick && 'space-y-3', compact && compactPanel !== COMPACT_GROUP_CONTENT && 'hidden')}>
              {/* ویژگی‌های برجسته (Highlights) */}
              <div className="space-y-3 pt-4 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-slate-700">ویژگی‌های برجسته (نمایش با آیکون)</p>
                  <button type="button" onClick={() => appendHighlight({ icon: 'Layers', label: '' })}
                    className="inline-flex items-center gap-1 text-xs text-indigo-600 hover:text-indigo-700 font-semibold bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-lg transition-colors">
                    <Plus className="w-3.5 h-3.5" />افزودن
                  </button>
                </div>
                {highlightFields.length === 0 ? (
                  <p className="text-xs text-slate-400">هنوز ویژگی برجسته‌ای اضافه نشده. این موارد با آیکون در صفحه محصول نمایش می‌یابند.</p>
                ) : (
                  <div className="space-y-2">
                    {highlightFields.map((field, idx) => (
                      <div key={field.id} className="flex gap-2 items-center">
                        <select {...register(`highlights.${idx}.icon` as const)}
                          className={cn(inp(false), 'flex-1 text-sm')}>
                          <option value="Layers">Layers</option>
                          <option value="Users">Users</option>
                          <option value="Zap">Zap</option>
                          <option value="Thermometer">Thermometer</option>
                          <option value="Droplets">Droplets</option>
                          <option value="Sparkles">Sparkles</option>
                          <option value="ShieldCheck">ShieldCheck</option>
                          <option value="Clock">Clock</option>
                        </select>
                        <input {...register(`highlights.${idx}.label` as const)} placeholder="متن ویژگی" className={cn(inp(false), 'flex-[2] text-sm')} />
                        <button type="button" onClick={() => removeHighlight(idx)} className="p-2 rounded-lg text-rose-400 hover:text-rose-600 hover:bg-rose-50 transition-colors">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* ویژگی‌های کلیدی */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-slate-700">ویژگی‌های کلیدی</p>
                  <button type="button" onClick={() => {
                    appendKeyFeature({ label: '', value: '' });
                  }}
                    className="inline-flex items-center gap-1 text-xs text-indigo-600 hover:text-indigo-700 font-semibold bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-lg transition-colors">
                    <Plus className="w-3.5 h-3.5" />افزودن ویژگی
                  </button>
                </div>
                {keyFeatureFields.length === 0 ? (
                  <p className="text-xs text-slate-400">هنوز ویژگی‌ای اضافه نشده. افزودن ویژگی‌ها باعث نمایش در صفحه محصول می‌شود.</p>
                ) : (
                  <div className="space-y-2">
                    {keyFeatureFields.map((field, idx) => (
                      <div key={field.id} className="flex gap-2 items-center">
                        <input {...register(`key_features.${idx}.label` as const)} placeholder="عنوان (مثال: فناوری)" className={cn(inp(false), 'flex-1 text-sm')} />
                        <input {...register(`key_features.${idx}.value` as const)} placeholder="مقدار (مثال: DualZone)" className={cn(inp(false), 'flex-1 text-sm')} />
                        <button type="button" onClick={() => removeKeyFeature(idx)} className="p-2 rounded-lg text-rose-400 hover:text-rose-600 hover:bg-rose-50 transition-colors">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* مشخصات فنی — جدید (ساختاریافته از کاتالوگ) */}
              <SpecValuesEditor
                initialRows={specValues}
                onChange={onSpecValuesChange}
              />

              {/* گارانتی */}
              <div className="space-y-2 pt-4 border-t border-slate-100">
                <FormField label="متن گارانتی" hint="متن دلخواه برای بخش گارانتی محصول — داخل کارت گارانتی می‌ماند">
                  <ProductContentBlocksField
                    value={warrantyBlocksJson}
                    onChange={(next) => setValue('warranty_blocks_json', next, { shouldDirty: true })}
                    simpleValue={warrantyText}
                    onSimpleChange={(next) => setValue('warranty_text', next, { shouldDirty: true })}
                    allow={PRODUCT_WARRANTY_ALLOWLIST}
                    variant="compact"
                    maxBlocks={PRODUCT_WARRANTY_MAX_BLOCKS}
                    maxBytes={PRODUCT_WARRANTY_MAX_BYTES}
                    label="مثال: ۱۸ ماه گارانتی شرکتی..."
                    hint="حداکثر ۶ بلوک و مجموع ۴ کیلوبایت — از چارچوب کارت بیرون نمی‌زند."
                    codeValue={warrantyReactSource}
                    onCodeChange={(next) => setValue('warranty_react_source', next, { shouldDirty: true })}
                    codeCompileStatus={warrantyReactCompileStatus}
                    codeScope={warrantyReactScope}
                    onCodeScopeChange={(next) => setValue('warranty_react_scope', next, { shouldDirty: true })}
                  />
                </FormField>
              </div>

              {/* مزایا و معایب */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold text-slate-700">نقاط قوت</p>
                    <button type="button" onClick={() => {
                      setValue('pros', [...pros, '']);
                    }} className="inline-flex items-center gap-1 text-xs text-emerald-600 hover:text-emerald-700">
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                  {pros.length === 0 ? <p className="text-xs text-slate-400">خالی</p> :
                    pros.map((_p: string, i: number) => (
                      <div key={i} className="flex gap-1">
                        <input {...register(`pros.${i}` as const)} className={cn(inp(false), 'flex-1 text-xs')} />
                        <button type="button" onClick={() => {
                          setValue('pros', pros.filter((_s: string, j: number) => j !== i));
                        }} className="p-1 text-rose-400 hover:text-rose-600">
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                </div>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold text-slate-700">نقاط ضعف</p>
                    <button type="button" onClick={() => {
                      setValue('cons', [...cons, '']);
                    }} className="inline-flex items-center gap-1 text-xs text-rose-600 hover:text-rose-700">
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                  {cons.length === 0 ? <p className="text-xs text-slate-400">خالی</p> :
                    cons.map((_c: string, i: number) => (
                      <div key={i} className="flex gap-1">
                        <input {...register(`cons.${i}` as const)} className={cn(inp(false), 'flex-1 text-xs')} />
                        <button type="button" onClick={() => {
                          setValue('cons', cons.filter((_s: string, j: number) => j !== i));
                        }} className="p-1 text-rose-400 hover:text-rose-600">
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                </div>
              </div>
              </div>

              {/* G61-S4c-B2e-2 — «سؤالات متداول» → تب ۵ */}
              <div className={cn('space-y-3 pt-4 border-t border-slate-100', quick && 'pt-2', compact && compactPanel !== COMPACT_GROUP_SEO && 'hidden')}>
              {/* FAQ */}
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-slate-700">سؤالات متداول</p>
                  <button type="button" onClick={() => {
                    setValue('faq', [...faq, { question: '', answer: '' }]);
                  }} className="inline-flex items-center gap-1 text-xs text-indigo-600">
                    <Plus className="w-3 h-3" />افزودن سؤال
                  </button>
                </div>
                {faq.length === 0 ? <p className="text-xs text-slate-400">FAQ خالی است</p> :
                  faq.map((_f: any, i: number) => (
                    <div key={i} className="p-3 rounded-lg border border-slate-200 space-y-2">
                      <input {...register(`faq.${i}.question` as const)} placeholder="سؤال" className={cn(inp(false), 'w-full text-sm')} />
                      <textarea {...register(`faq.${i}.answer` as const)} placeholder="پاسخ" rows={2} className={cn(inp(false), 'w-full text-sm resize-none')} />
                      <button type="button" onClick={() => {
                        setValue('faq', faq.filter((_q: any, j: number) => j !== i));
                      }} className="text-rose-500 text-xs">حذف</button>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* تب سئو */}
          {(activeTab === 'seo' || compact) && !(quick && productType === 'simple') && (
            <div className={cn('bg-white rounded-2xl p-6 card-shadow space-y-4', compact && 'rounded-xl p-3', quick && 'lg:col-span-12', compact && compactPanel !== COMPACT_GROUP_SEO && 'hidden')}>
              <div className="flex items-center gap-2 mb-4">
                <div className="w-8 h-8 rounded-xl bg-orange-50 flex items-center justify-center">
                  <Tag className="w-4 h-4 text-orange-600" />
                </div>
                <h3 className="text-base font-semibold text-slate-800">سئو و متا تیتر</h3>
              </div>
              <FormField label="عنوان متا" hint="حداکثر ۲۰۰ کاراکتر">
                <input {...register('meta_title')} type="text" placeholder="عنوان برای موتورهای جستجو" className={inp(false)} />
              </FormField>
              <FormField label="توضیحات متا" hint="حداکثر ۵۰۰ کاراکتر">
                <textarea {...register('meta_description')} rows={3} placeholder="توضیحات برای نتایج جستجو" className={cn(inp(false), 'resize-none')} />
              </FormField>
            </div>
          )}

          {/* تب محصولات مرتبط — داخل ستون محتوای اصلی (C5 Phase 2) */}
          {(activeTab === 'related' || compact) && !(quick && productType === 'simple') && (
            <div className={cn(quick && 'lg:col-span-12', compact && compactPanel !== COMPACT_GROUP_SEO ? 'hidden' : '')}>
            <RelatedProductsSection
              mode={relatedMode}
              onModeChange={setRelatedMode}
              selected={relatedSelected}
              onSelectedChange={setRelatedSelected}
              hydratedMeta={relatedMeta}
              excludeProductId={productId}
              disabled={isSubmitting}
            />
            </div>
          )}
        </div>

        {/* ستون کناری — G61-S4c-B2e-4c: در quick فقط کارت «شناسه URL» در تب سئو لازم است؛
            بقیه تبها ستون کاملاً پنهان میشود تا ردیف/جعبهٔ خالی نماند. */}
        <div className={cn('w-full', !compact && 'lg:col-span-4', quick && 'hidden')}>
          <div className={cn('space-y-4 lg:sticky lg:top-[calc(var(--topbar-h)+var(--pagebar-h))] lg:self-start', quick && 'space-y-0')}>
            <div className={cn('bg-white rounded-2xl p-5 card-shadow', compact && compactPanel !== COMPACT_GROUP_MAIN && 'hidden', quick && 'hidden')}>
              <h3 className="text-sm font-semibold text-slate-800 mb-4 pb-3 border-b border-slate-100 flex items-center gap-2">
                <div className="w-6 h-6 rounded-lg bg-slate-50 flex items-center justify-center"><CheckCircle2 className="w-3.5 h-3.5 text-slate-500" /></div>
                وضعیت انتشار
              </h3>
              <FormField label="وضعیت" error={errors.status?.message}>
                <select {...register('status')} className={cn(inp(!!errors.status), 'cursor-pointer')}>
                  <option value="draft">📝 پیش‌نویس</option>
                  <option value="published">✅ منتشر شده</option>
                </select>
              </FormField>
            </div>
            <div className={cn('bg-white rounded-2xl p-5 card-shadow', compact && 'rounded-xl p-3', compact && compactPanel !== COMPACT_GROUP_SEO && 'hidden')}>
              <h3 className="text-sm font-semibold text-slate-800 mb-4 pb-3 border-b border-slate-100">شناسه URL</h3>
              <FormField label="Handle / Slug" required error={errors.handle?.message} hint="فقط حروف کوچک انگلیسی، اعداد و خط تیره">
                <input {...register('handle')} type="text" placeholder="product-handle" className={cn(inp(!!errors.handle), 'font-mono text-left text-xs')} dir="ltr" />
              </FormField>
            </div>
            <div className={cn('bg-white rounded-2xl p-5 card-shadow', compact && compactPanel !== COMPACT_GROUP_MEDIA && 'hidden', quick && 'hidden')}>
              <h3 className="text-sm font-semibold text-slate-800 mb-4 pb-3 border-b border-slate-100">تصویر شاخص</h3>
              <div className="w-full aspect-video bg-slate-50 rounded-xl border border-slate-200 overflow-hidden flex items-center justify-center mb-3">
                {thumbnail ? (
                  <img src={thumbnail} alt="پیش‌نمایش" className="w-full h-full object-cover"
                    onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                ) : (
                  <div className="text-center p-4"><ImageIcon className="w-8 h-8 text-slate-300 mx-auto mb-1" /><p className="text-xs text-slate-400">پیش‌نمایش تصویر</p></div>
                )}
              </div>
              <MediaField
                label="تصویر شاخص"
                specKey="product-thumb"
                value={thumbnail || ''}
                onChange={(u) => setValue('thumbnail', u, { shouldDirty: true })}
                hint="ترجیحاً مربع (حدود ۱۰۰۰×۱۰۰۰) — روی کارت‌ها با نسبت ۴:۵ نمایش داده می‌شود"
              />
            </div>

          </div>
        </div>
      </div>

      {/* G60-C 2b — the page action bar now lives at the TOP (sticky page header);
          the old floating bottom bar was removed so it can never overlap cards and
          the bottom of the screen stays free for the mobile bar. */}

      {/* ─── Quick Add Brand Modal ──────────────────────────────── */}
      {showQuickAddBrand && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm" onClick={() => setShowQuickAddBrand(false)}>
          <div className="bg-white rounded-2xl p-6 shadow-xl w-full max-w-md mx-4" onClick={e => e.stopPropagation()} dir="rtl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                <Store className="w-4 h-4 text-indigo-600" />
                ساخت برند جدید
              </h3>
              <button type="button" onClick={() => setShowQuickAddBrand(false)} className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>

            {quickAddError && (
              <div className="flex items-center gap-2 px-3 py-2 mb-3 bg-rose-50 border border-rose-100 rounded-lg text-xs text-rose-700">
                <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                {quickAddError}
              </div>
            )}

            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-700">نام برند <span className="text-rose-500">*</span></label>
                <input
                  value={quickAddName}
                  onChange={e => setQuickAddName(e.target.value)}
                  placeholder="مثال: Ninja"
                  className={inp(false)}
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-700">لوگو</label>
                <MediaField
                  label="لوگوی برند"
                  specKey="brand-logo"
                  value={quickAddLogoUrl}
                  onChange={setQuickAddLogoUrl}
                  hint="اختیاری — PNG/SVG شفاف نسبت ۲:۱"
                />
              </div>
            </div>

            <div className="flex gap-2 mt-5">
              <button type="button" onClick={handleQuickAddSubmit} disabled={quickAddSaving || !quickAddName.trim()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition-colors disabled:opacity-50">
                {quickAddSaving ? <><Loader2 className="w-4 h-4 animate-spin" />در حال ذخیره...</> : <><Plus className="w-4 h-4" />ساخت برند</>}
              </button>
              <button type="button" onClick={() => setShowQuickAddBrand(false)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-sm font-medium hover:bg-slate-50 transition-colors">
                انصراف
              </button>
            </div>
          </div>
        </div>
      )}
    </form>
    </FormProvider>
  );
}
