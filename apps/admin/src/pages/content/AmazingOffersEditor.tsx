import React, { useEffect, useState } from 'react';
import { Flame, Search, Minus, Plus, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { JalaliDateTimeInput } from '@/components/shared/JalaliDateTimeInput';
import { MediaField } from '@/components/shared/MediaField';
import { useToast, ToastViewport } from '@/components/ui/Toast';
import { SectionCard } from './SectionCard';
import {
  getContentHomeAmazingOffers,
  saveContentHomeAmazingOffers,
  publishContentHomeAmazingOffers,
  searchProductsForPicker,
  getAmazingOffersPreview,
  type ProductOption,
  type AmazingOffersPreviewProduct,
} from '@/lib/medusa-client';

const inp = (err?: boolean) =>
  cn(
    'w-full px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all',
    err ? 'border-rose-300' : 'border-slate-200 focus:border-indigo-400 focus:ring-indigo-500/20'
  );

export interface AmazingOffersPromoDraft {
  eyebrow: string
  heading_1: string
  heading_2: string
  subtitle: string
  image_url: string
  cta_label: string
  cta_href: string
}

export interface AmazingOffersDraft {
  settings: {
    title: string
    subtitle: string
    sale_ends_at: string
    selection_mode: 'auto' | 'manual'
    manual_product_ids: string[]
    max_items: number
    is_enabled: boolean
    promo: AmazingOffersPromoDraft
  }
}

const DEFAULT_PROMO: AmazingOffersPromoDraft = {
  eyebrow: 'فرصت محدود',
  heading_1: 'پیشنهادهای',
  heading_2: 'شگفت‌انگیز',
  subtitle: 'تخفیف‌های ویژه را از دست ندهید',
  image_url: '',
  cta_label: 'مشاهده همه پیشنهادها',
  cta_href: '/store?on_sale=true',
};

const DEFAULT_DRAFT: AmazingOffersDraft = {
  settings: {
    title: 'پیشنهادهای شگفت‌انگیز',
    subtitle: '',
    sale_ends_at: '',
    selection_mode: 'auto',
    manual_product_ids: [],
    max_items: 5,
    is_enabled: true,
    promo: { ...DEFAULT_PROMO },
  },
};

export function AmazingOffersEditor() {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [status, setStatus] = useState('draft');
  const [baseline, setBaseline] = useState<AmazingOffersDraft | null>(null);
  const [draft, setDraft] = useState<AmazingOffersDraft>(DEFAULT_DRAFT);
  const [manualProducts, setManualProducts] = useState<ProductOption[]>([]);
  const [productQuery, setProductQuery] = useState('');
  const [productResults, setProductResults] = useState<ProductOption[]>([]);
  const [preview, setPreview] = useState<AmazingOffersPreviewProduct[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const { pushToast, toasts } = useToast();

  const refreshPreview = async () => {
    setPreviewLoading(true);
    try {
      setPreview(await getAmazingOffersPreview());
    } catch (e) {
      console.error('preview err', e);
      setPreview([]);
    } finally {
      setPreviewLoading(false);
    }
  };

  const load = async () => {
    setLoading(true);
    try {
      const res = await getContentHomeAmazingOffers();
      const settings = res?.draft?.settings || draft.settings;
      const promo = settings.promo || {};
      const next: AmazingOffersDraft = {
        settings: {
          title: settings.title || 'پیشنهادهای شگفت‌انگیز',
          subtitle: settings.subtitle || '',
          sale_ends_at: settings.sale_ends_at || '',
          selection_mode: settings.selection_mode === 'manual' ? 'manual' : 'auto',
          manual_product_ids: Array.isArray(settings.manual_product_ids) ? settings.manual_product_ids : [],
          max_items: typeof settings.max_items === 'number' ? settings.max_items : 5,
          is_enabled: settings.is_enabled !== false,
          promo: {
            eyebrow: typeof promo.eyebrow === 'string' ? promo.eyebrow : DEFAULT_PROMO.eyebrow,
            heading_1: typeof promo.heading_1 === 'string' ? promo.heading_1 : DEFAULT_PROMO.heading_1,
            heading_2: typeof promo.heading_2 === 'string' ? promo.heading_2 : DEFAULT_PROMO.heading_2,
            subtitle: typeof promo.subtitle === 'string' ? promo.subtitle : DEFAULT_PROMO.subtitle,
            image_url: typeof promo.image_url === 'string' ? promo.image_url : DEFAULT_PROMO.image_url,
            cta_label: typeof promo.cta_label === 'string' ? promo.cta_label : DEFAULT_PROMO.cta_label,
            cta_href: typeof promo.cta_href === 'string' ? promo.cta_href : DEFAULT_PROMO.cta_href,
          },
        },
      };
      setDraft(next);
      setBaseline(JSON.parse(JSON.stringify(next)));
      setStatus(res?.status || 'draft');
      if (next.settings.manual_product_ids.length > 0) {
        const found = await searchProductsForPicker();
        setManualProducts(found.filter((p) => next.settings.manual_product_ids.includes(p.id)));
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  // Open → load live preview + auto-populate manual results.
  useEffect(() => {
    if (!open) return;
    void refreshPreview();
    if (draft.settings.selection_mode === 'manual' && productResults.length === 0) {
      void doSearch();
    }
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [open]);

  // Refresh preview when selection policy changes (debounced).
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => void refreshPreview(), 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.settings.selection_mode, draft.settings.manual_product_ids, draft.settings.max_items, draft.settings.sale_ends_at]);

  const dirty = baseline ? JSON.stringify(baseline) !== JSON.stringify(draft) : false;
  const canPublish =
    draft.settings.is_enabled &&
    (draft.settings.selection_mode === 'auto' || draft.settings.manual_product_ids.length > 0) &&
    !!draft.settings.sale_ends_at;

  const validationText = !draft.settings.is_enabled
    ? 'بخش غیرفعال است'
    : draft.settings.selection_mode === 'manual' && draft.settings.manual_product_ids.length === 0
      ? 'حداقل یک محصول دستی انتخاب کنید'
      : !draft.settings.sale_ends_at
        ? 'پایان پیشنهاد را تعیین کنید'
        : 'تکمیل پیش‌نیازها';

  const update = (patch: Partial<AmazingOffersDraft['settings']>) =>
    setDraft((p) => ({ ...p, settings: { ...p.settings, ...patch } }));

  const updatePromo = (patch: Partial<AmazingOffersPromoDraft>) =>
    setDraft((p) => ({ ...p, settings: { ...p.settings, promo: { ...p.settings.promo, ...patch } } }));

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveContentHomeAmazingOffers(draft);
      setBaseline(JSON.parse(JSON.stringify(draft)));
      setStatus('draft');
      pushToast('پیش‌نویس ذخیره شد', 'success');
    } catch (e: any) {
      console.error(e);
      pushToast(e?.message || 'خطا در ذخیرهٔ پیش‌نویس', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    setPublishing(true);
    try {
      await publishContentHomeAmazingOffers(draft);
      setBaseline(JSON.parse(JSON.stringify(draft)));
      setStatus('published');
      pushToast('با موفقیت منتشر شد', 'success');
    } catch (e: any) {
      console.error(e);
      pushToast(e?.message || 'خطا در انتشار', 'error');
    } finally {
      setPublishing(false);
    }
  };

  const doSearch = async () => {
    const results = await searchProductsForPicker(productQuery || undefined);
    setProductResults(results);
  };

  const toggleManualProduct = (id: string) => {
    const existing = draft.settings.manual_product_ids.includes(id);
    update({
      manual_product_ids: existing
        ? draft.settings.manual_product_ids.filter((x) => x !== id)
        : [...draft.settings.manual_product_ids, id],
    });
    const meta = manualProducts.find((p) => p.id === id) || productResults.find((p) => p.id === id);
    if (meta && !manualProducts.some((p) => p.id === id)) setManualProducts((p) => [...p, meta]);
  };

  const stepperBtn =
    'inline-flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700 transition-colors hover:bg-slate-200 hover:text-slate-900 disabled:opacity-40 disabled:cursor-not-allowed active:scale-95';

  return (
    <SectionCard
      title={
        <span className="inline-flex items-center gap-2">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-[#f47b20]/10 text-[#f47b20]">
            <Flame size={14} aria-hidden="true" />
          </span>
          پیشنهادهای شگفت‌انگیز
        </span>
      }
      open={open}
      onToggle={() => setOpen((o) => !o)}
      dirty={dirty}
      status={status}
      saving={saving}
      publishing={publishing}
      canPublish={canPublish}
      busy={loading}
      validationText={validationText}
      onSave={handleSave}
      onPublish={handlePublish}
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* ── محتوا ── */}
        <div className="md:col-span-2">
          <h4 className="mb-2 text-xs font-bold text-slate-500">محتوا</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">عنوان</label>
              <input className={inp()} value={draft.settings.title} onChange={(e) => update({ title: e.target.value })} placeholder="پیشنهادهای شگفت‌انگیز" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">زیرعنوان</label>
              <input className={inp()} value={draft.settings.subtitle} onChange={(e) => update({ subtitle: e.target.value })} placeholder="زیرعنوان (اختیاری)" />
            </div>
          </div>
        </div>

        {/* ── پنل تبلیغاتی (Item 3) ── */}
        <div className="md:col-span-2">
          <h4 className="mb-2 text-xs font-bold text-slate-500">پنل تبلیغاتی</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">سربرگ کوچک (eyebrow)</label>
              <input className={inp()} value={draft.settings.promo.eyebrow} onChange={(e) => updatePromo({ eyebrow: e.target.value })} placeholder="فرصت محدود" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">تیتر خط اول (سفید)</label>
              <input className={inp()} value={draft.settings.promo.heading_1} onChange={(e) => updatePromo({ heading_1: e.target.value })} placeholder="پیشنهادهای" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">تیتر خط دوم (نارنجی)</label>
              <input className={inp()} value={draft.settings.promo.heading_2} onChange={(e) => updatePromo({ heading_2: e.target.value })} placeholder="شگفت‌انگیز" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">متن فرعی</label>
              <input className={inp()} value={draft.settings.promo.subtitle || draft.settings.subtitle} onChange={(e) => updatePromo({ subtitle: e.target.value })} placeholder="تخفیف‌های ویژه را از دست ندهید" />
            </div>
            <div className="sm:col-span-2">
              <MediaField
                label="تصویر پنل تبلیغاتی"
                value={draft.settings.promo.image_url}
                onChange={(url) => updatePromo({ image_url: url })}
                compact
                specKey="amazing-offers-promo"
                hint="در صورت خالی بودن، تصویر اولین محصول پیشنهادی استفاده می‌شود"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">متن دکمه (CTA)</label>
              <input className={inp()} value={draft.settings.promo.cta_label} onChange={(e) => updatePromo({ cta_label: e.target.value })} placeholder="مشاهده همه پیشنهادها" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">لینک دکمه (CTA)</label>
              <input className={cn(inp(), 'text-left dir-ltr')} value={draft.settings.promo.cta_href} onChange={(e) => updatePromo({ cta_href: e.target.value })} placeholder="/store?on_sale=true" dir="ltr" />
            </div>
          </div>
        </div>

        {/* ── پایان پیشنهاد (شمارش معکوس) ── */}
        <div>
          <h4 className="mb-2 text-xs font-bold text-slate-500">پایان پیشنهاد (شمارش معکوس)</h4>
          <JalaliDateTimeInput
            value={draft.settings.sale_ends_at || undefined}
            onChange={(iso) => update({ sale_ends_at: iso || '' })}
            minDate={new Date(Date.now() - 86400000).toISOString().split('T')[0]}
          />
        </div>

        {/* ── حداکثر محصول (stepper) ── */}
        <div>
          <h4 className="mb-2 text-xs font-bold text-slate-500">حداکثر محصول</h4>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => update({ max_items: Math.max(1, draft.settings.max_items - 1) })}
              disabled={draft.settings.max_items <= 1}
              className={stepperBtn}
              aria-label="کاهش تعداد"
            >
              <Minus size={16} />
            </button>
            <div className="flex h-11 w-16 items-center justify-center rounded-xl border border-slate-200 bg-white text-center font-black text-slate-800 tabular-nums">
              {String(draft.settings.max_items).replace(/[0-9]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[+d])}
            </div>
            <button
              type="button"
              onClick={() => update({ max_items: Math.min(12, draft.settings.max_items + 1) })}
              disabled={draft.settings.max_items >= 12}
              className={stepperBtn}
              aria-label="افزایش تعداد"
            >
              <Plus size={16} />
            </button>
            <span className="text-xs text-slate-400">(حداکثر ۱۲)</span>
          </div>
        </div>

        {/* ── انتخاب محصول (سگمنت‌شده) ── */}
        <div>
          <h4 className="mb-2 text-xs font-bold text-slate-500">نحوهٔ انتخاب محصول</h4>
          <div className="inline-flex items-center rounded-xl bg-slate-100 p-1" role="tablist" aria-label="نحوهٔ انتخاب محصول">
            <button
              type="button"
              role="tab"
              aria-selected={draft.settings.selection_mode === 'auto'}
              onClick={() => update({ selection_mode: 'auto' })}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all',
                draft.settings.selection_mode === 'auto'
                  ? 'bg-white text-slate-800 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              )}
            >
              خودکار (دارای تخفیف فعال)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={draft.settings.selection_mode === 'manual'}
              onClick={() => update({ selection_mode: 'manual' })}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all',
                draft.settings.selection_mode === 'manual'
                  ? 'bg-white text-slate-800 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              )}
            >
              دستی
            </button>
          </div>
        </div>

        {/* ── نمایش در صفحهٔ اصلی (سوئیچ) ── */}
        <div>
          <h4 className="mb-2 text-xs font-bold text-slate-500">نمایش</h4>
          <button
            type="button"
            role="switch"
            aria-checked={draft.settings.is_enabled}
            onClick={() => update({ is_enabled: !draft.settings.is_enabled })}
            className="inline-flex items-center gap-2 text-xs font-medium text-slate-700"
          >
            <span className={cn('relative inline-flex h-5 w-9 rounded-full transition-colors', draft.settings.is_enabled ? 'bg-emerald-500' : 'bg-slate-300')}>
              <span className={cn('absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all', draft.settings.is_enabled ? 'right-[18px]' : 'right-0.5')} />
            </span>
            {draft.settings.is_enabled ? 'بخش در صفحهٔ اصلی نمایش داده می‌شود' : 'بخش مخفی است'}
          </button>
        </div>

        {/* ── انتخاب دستی محصولات ── */}
        {draft.settings.selection_mode === 'manual' && (
          <div className="md:col-span-2 space-y-2">
            <label className="block text-xs font-medium text-slate-600">محصولات منتخب (دستی)</label>
            <div className="flex gap-2">
              <input
                className={cn(inp(), 'flex-1')}
                value={productQuery}
                onChange={(e) => setProductQuery(e.target.value)}
                placeholder="جستجوی محصول..."
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void doSearch(); } }}
              />
              <button type="button" onClick={() => void doSearch()} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200">
                <Search size={14} /> جستجو
              </button>
            </div>
            {productResults.length > 0 && (
              <div className="max-h-40 overflow-y-auto border border-slate-100 rounded-xl divide-y divide-slate-50">
                {productResults.map((p) => (
                  <button key={p.id} type="button" onClick={() => toggleManualProduct(p.id)} className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-slate-50">
                    <input type="checkbox" readOnly checked={draft.settings.manual_product_ids.includes(p.id)} className="accent-indigo-600" />
                    <span className="text-xs text-slate-700 flex-1 truncate">{p.title}</span>
                    <span className="text-[10px] text-slate-400 truncate max-w-[120px]">{p.handle}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {draft.settings.manual_product_ids.map((id) => {
                const meta = manualProducts.find((p) => p.id === id);
                return (
                  <span key={id} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-[11px] font-semibold">
                    {meta?.title || id}
                    <button type="button" onClick={() => toggleManualProduct(id)} className="text-indigo-400 hover:text-rose-500 text-xs" aria-label="حذف">×</button>
                  </span>
                );
              })}
            </div>
          </div>
        )}

        {/* ── پیش‌نمایش زنده (۵ محصول واقعی که نمایش داده می‌شوند) ── */}
        <div className="md:col-span-2">
          <div className="mb-2 flex items-center justify-between">
            <h4 className="text-xs font-bold text-slate-500">پیش‌نمایش: محصولاتی که این بخش نمایش می‌دهد</h4>
            {previewLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />}
          </div>
          {preview.length === 0 ? (
            <p className="text-xs text-slate-400">هیچ محصولی با انتخاب فعلی منطبق نیست (مد خودکار: محصول تخفیف‌دارِ داخل پنجرهٔ زمانی).</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
              {preview.slice(0, 5).map((p) => (
                <div key={p.id} className="relative rounded-xl border border-slate-100 bg-white p-2">
                  <div className="relative h-14 w-full overflow-hidden rounded-lg bg-slate-50">
                    {p.thumbnail ? (
                      <img src={p.thumbnail} alt={p.title} className="h-full w-full object-contain" loading="lazy" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-slate-300">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></svg>
                      </div>
                    )}
                    {p.discount > 0 && (
                      <span className="absolute top-1 right-1 rounded bg-gradient-to-br from-[#f47b20] to-[#d96812] px-1 py-0.5 text-[9px] font-bold text-white">
                        {String(p.discount).replace(/[0-9]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[+d])}٪
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-[10px] font-medium leading-4 text-slate-700" title={p.title}>{p.title}</p>
                  {p.model && <p className="mt-0.5 text-[9px] text-slate-400">مدل: {p.model}</p>}
                </div>
              ))}
            </div>
          )}
          {preview.length > 0 && (
            <p className="mt-2 text-[10px] text-slate-400">
              این تصاویر خروجی واقعیِ حالت خودکار/دستی هستند؛ اگر پیش‌نمایش خالی یا تکراری بود، بخش «دادهٔ نمایشی» را بررسی کنید.
            </p>
          )}
        </div>
      </div>

      {/* Toast — shared module (R6 D2) */}
      <ToastViewport toasts={toasts} />
    </SectionCard>
  );
}
