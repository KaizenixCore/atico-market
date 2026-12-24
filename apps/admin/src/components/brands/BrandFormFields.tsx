/**
 * G61-S4c-B2e-8b — SHARED brand form (create/edit fields).
 *
 * Extracted verbatim from BrandsPage's inline BrandFormModal so the /brands
 * modal (pixel-identical rendering) and the quick modal's compact
 * «ساخت برند جدید» dialog use ONE form — no forked copy. `compact=false`
 * reproduces the page's exact classes; `compact=true` switches to quick chrome.
 */
import { cn } from '@/lib/utils';
import { MediaField } from '@/components/shared/MediaField';
import { AlertCircle, CheckCircle2, Power } from 'lucide-react';

export function brandSlugValid(s: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s);
}

export interface BrandFormValues {
  name: string;
  description: string;
  logoUrl: string;
  slug: string;
  sortOrder: number;
  isActive: boolean;
}

export const EMPTY_BRAND_VALUES: BrandFormValues = {
  name: '',
  description: '',
  logoUrl: '',
  slug: '',
  sortOrder: 0,
  isActive: true,
};

export interface BrandFormFieldsProps {
  values: BrandFormValues;
  set: <K extends keyof BrandFormValues>(k: K, v: BrandFormValues[K]) => void;
  error: string | null;
  /** quick dialog chrome (h-8 / text-[13px]); false = EXACT /brands modal markup. */
  compact?: boolean;
}

export function BrandFormFields({ values, set, error, compact = false }: BrandFormFieldsProps) {
  const inp = compact
    ? 'w-full h-8 px-2.5 text-[13px] border rounded-lg bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all border-slate-200 focus:border-indigo-400 focus:ring-indigo-500/20'
    : 'w-full px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all border-slate-200 focus:border-indigo-400 focus:ring-indigo-500/20';
  const label = compact
    ? 'mb-1 block truncate text-[11px] font-medium text-slate-500'
    : 'block text-sm font-medium text-slate-700';
  const hint = compact ? 'text-[10px] text-slate-400 mt-0.5' : 'text-xs text-slate-400 mt-1';

  return (
    <>
      {error && (
        <div className="flex items-center gap-2 px-3 py-2 mt-3 bg-rose-50 border border-rose-100 rounded-lg text-xs text-rose-700">
          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
          {error}
        </div>
      )}

      <div className={compact ? 'space-y-2.5' : 'space-y-3.5 mt-4'}>
        {compact ? (
          <div className="grid grid-cols-1 gap-x-3 gap-y-2.5 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className={label}>نام برند <span className="text-rose-500">*</span></label>
              <input value={values.name} onChange={(e) => set('name', e.target.value)} placeholder="مثال: Ninja" className={inp} />
            </div>
            <div className="space-y-1.5">
              <label className={label}>slug صفحهٔ اختصاصی</label>
              <div className="flex items-center gap-1.5">
                <span dir="ltr" className="text-[10px] text-slate-400 flex-shrink-0">/brands/</span>
                <input dir="ltr" value={values.slug} onChange={(e) => set('slug', e.target.value)} placeholder="ninja" className={inp} />
              </div>
              {values.slug.trim() && brandSlugValid(values.slug.trim()) && (
                <p className="text-[10px] text-emerald-600 font-medium mt-0.5">فروشگاه: /brands/{values.slug.trim()}</p>
              )}
            </div>
          </div>
        ) : (
          <>
            <div className="space-y-1.5">
              <label className={label}>نام برند <span className="text-rose-500">*</span></label>
              <input value={values.name} onChange={(e) => set('name', e.target.value)} placeholder="مثال: Ninja" className={inp} />
            </div>
            <div className="space-y-1.5">
              <label className={label}>slug صفحهٔ اختصاصی</label>
              <div className="flex items-center gap-2">
                <span dir="ltr" className="text-xs text-slate-400 flex-shrink-0">/brands/</span>
                <input dir="ltr" value={values.slug} onChange={(e) => set('slug', e.target.value)} placeholder="ninja (اختیاری)" className={inp} />
              </div>
              {values.slug.trim() && brandSlugValid(values.slug.trim()) && (
                <p className="text-xs text-emerald-600 font-medium mt-1">فروشگاه: /brands/{values.slug.trim()}</p>
              )}
            </div>
          </>
        )}

      <div className="space-y-1.5">
          <label className={label}>توضیحات</label>
          <input value={values.description} onChange={(e) => set('description', e.target.value)} placeholder="توضیح کوتاه (اختیاری)" className={inp} />
        </div>

        <div className="space-y-1.5">
          <label className={label}>لوگو</label>
          <MediaField label="لوگوی برند" specKey="brand-logo" value={values.logoUrl} onChange={(v) => set('logoUrl', v)} hint={compact ? '' : 'اختیاری — PNG یا WebP با پس‌زمینهٔ شفاف، 240×120px، حداکثر 200KB'} />
        </div>

        {compact ? (
          <div className="grid grid-cols-1 gap-x-3 gap-y-2.5 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className={label}>ترتیب نمایش</label>
              <input type="number" min={0} className={inp} value={values.sortOrder} onChange={(e) => set('sortOrder', Number(e.target.value))} />
            </div>
            <div className="flex items-center justify-between gap-3">
              <p className="text-[12px] font-medium text-slate-600">وضعیت برند</p>
              <button type="button" onClick={() => set('isActive', !values.isActive)} aria-pressed={values.isActive}
                className={cn('inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-xl transition-colors border',
                  values.isActive ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-slate-100 border-slate-200 text-slate-500')}>
                {values.isActive ? (<><CheckCircle2 className="w-3.5 h-3.5" />فعال</>) : (<><Power className="w-3.5 h-3.5" />غیرفعال</>)}
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="space-y-1.5">
              <label className={label}>ترتیب نمایش</label>
              <input
                type="number"
                min={0}
                className={inp}
                value={values.sortOrder}
                onChange={(e) => set('sortOrder', Number(e.target.value))}
              />
              <p className="text-xs text-slate-400 mt-1">مقدار کمتر = نمایش زودتر در سکشن «برندها»ی صفحهٔ اصلی (حالت خودکار).</p>
            </div>
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-slate-700">وضعیت برند</p>
                <p className="text-xs text-slate-400 mt-0.5">غیرفعال‌ها از فروشگاه، فهرست برندها و صفحهٔ برند پنهان می‌شوند.</p>
              </div>
              <button type="button" onClick={() => set('isActive', !values.isActive)} aria-pressed={values.isActive}
                className={cn('inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl transition-colors border',
                  values.isActive ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-slate-100 border-slate-200 text-slate-500')}>
                {values.isActive ? (<><CheckCircle2 className="w-3.5 h-3.5" />فعال</>) : (<><Power className="w-3.5 h-3.5" />غیرفعال</>)}
              </button>
            </div>
          </>
        )}
      </div>
    </>
  );
}