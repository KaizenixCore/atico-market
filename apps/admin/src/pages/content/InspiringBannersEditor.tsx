import React, { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical, Plus, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { MediaField } from '@/components/shared/MediaField';
import { useToast, ToastViewport } from '@/components/ui/Toast';
import { SectionCard } from './SectionCard';
import {
  getContentHomeInspiringBanners,
  saveContentHomeInspiringBanners,
  publishContentHomeInspiringBanners,
} from '@/lib/medusa-client';

const inp = (err?: boolean) =>
  cn(
    'w-full px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all',
    err ? 'border-rose-300' : 'border-slate-200 focus:border-indigo-400 focus:ring-indigo-500/20'
  );
// F12 — href/technical fields stay LTR.
const inpLtr = (err?: boolean) => cn(inp(err), 'text-left dir-ltr font-variant-numeric tabular-nums tracking-normal');

type Scrim = 'auto' | 'dark' | 'light';
type TextAlign = 'start' | 'center';

export interface BannerItemDraft {
  id: string
  title: string
  subtitle: string
  cta: { label: string; href: string; newTab: boolean }
  image: { url: string; alt: string }
  scrim: Scrim
  text_align: TextAlign
  ctaVariant: 'primary' | 'navy'
  isActive: boolean
  sort_order: number
}

export interface InspiringBannersDraft {
  settings: { title: string; subtitle: string; layout: '2-up' | '3-up' }
  items: BannerItemDraft[]
}

const DEFAULT_SETTINGS = { title: 'بنرهای الهام‌بخش', subtitle: '', layout: '2-up' as const };

// G13 — the two base banners always exist and cannot be removed; the editor may
// add ONE extra so the 3-up desktop grid has three banners (backend guard: 1..3).
const BASE_BANNER_IDS: readonly string[] = ['banner-kitchen', 'banner-smart-home'];
const MAX_BANNERS = 3;

// Fallback content per fixed id (current live rows) — used only if a stored
// draft/published row is missing an entry, so the two rows always render.
const FIXED_BANNER_FALLBACKS: Record<string, Partial<BannerItemDraft>> = {
  'banner-kitchen': {
    title: 'آشپزخانه‌ای برای لحظه‌های ماندگار',
    subtitle: 'محصولات پخت‌وپز با کیفیت بالا',
    cta: { label: 'مشاهده و خرید', href: '/categories/kitchen', newTab: false },
    image: { url: '', alt: 'آشپزخانه مدرن با لوازم آتیکو' },
    ctaVariant: 'primary',
  },
  'banner-smart-home': {
    title: 'فناوری، آرامش و زیبایی در خانه',
    subtitle: 'انتخابی هوشمند برای زندگی بهتر',
    cta: { label: 'مشاهده و خرید', href: '/categories/smart-home', newTab: false },
    image: { url: '', alt: 'خانهٔ هوشمند' },
    ctaVariant: 'navy',
  },
};

function normalizeDraft(d: any): InspiringBannersDraft {
  const settings = {
    title: d?.settings?.title || DEFAULT_SETTINGS.title,
    subtitle: d?.settings?.subtitle || '',
    layout: d?.settings?.layout === '3-up' ? ('3-up' as const) : ('2-up' as const),
  };
  const storedItems: any[] = Array.isArray(d?.items) ? d.items : [];
  const byKey = new Map<string, any>();
  storedItems.forEach((it) => {
    if (it && typeof it.id === 'string') byKey.set(it.id, it);
  });

  const mapItem = (
    id: string,
    it: any,
    fb: Partial<BannerItemDraft>,
    fallbackOrder: number
  ): BannerItemDraft => ({
    id,
    title: it.title ?? fb.title ?? '',
    subtitle: it.subtitle ?? fb.subtitle ?? '',
    cta: {
      label: it.cta?.label ?? fb.cta?.label ?? '',
      href: it.cta?.href ?? fb.cta?.href ?? '',
      newTab: !!(it.cta?.newTab ?? fb.cta?.newTab),
    },
    image: {
      url: it.image?.url ?? fb.image?.url ?? '',
      alt: it.image?.alt ?? fb.image?.alt ?? '',
    },
    scrim: it.scrim === 'dark' || it.scrim === 'light' ? it.scrim : 'auto',
    text_align: it.text_align === 'center' ? 'center' : 'start',
    ctaVariant: it.ctaVariant === 'navy' ? ('navy' as const) : ('primary' as const),
    isActive: it.isActive !== false,
    sort_order: typeof it.sort_order === 'number' ? it.sort_order : fallbackOrder,
  });

  // G13 — base banners first (their stored row always wins, fallbacks fill any
  // gap), then any stored extra banners. Nothing stored is dropped silently, so
  // a 3rd banner added in the admin survives the load/save round-trip.
  const items: BannerItemDraft[] = BASE_BANNER_IDS.map((id, i) =>
    mapItem(id, byKey.get(id) || {}, FIXED_BANNER_FALLBACKS[id] || {}, i)
  );
  const extras = storedItems
    .filter((it) => it && typeof it.id === 'string' && !BASE_BANNER_IDS.includes(it.id))
    .sort((a, b) => (a?.sort_order ?? 0) - (b?.sort_order ?? 0))
    .slice(0, MAX_BANNERS - BASE_BANNER_IDS.length);
  extras.forEach((it, i) => items.push(mapItem(it.id, it, {}, BASE_BANNER_IDS.length + i)));

  return { settings, items };
}

function toPayload(d: InspiringBannersDraft): Record<string, any> {
  return {
    settings: {
      title: d.settings.title,
      subtitle: d.settings.subtitle,
      layout: d.settings.layout,
    },
    items: d.items.map((it) => ({
      id: it.id,
      title: it.title,
      subtitle: it.subtitle,
      cta: { label: it.cta.label, href: it.cta.href, newTab: it.cta.newTab },
      image: { url: it.image.url, alt: it.image.alt },
      scrim: it.scrim,
      text_align: it.text_align,
      ctaVariant: it.ctaVariant,
      isActive: it.isActive,
      sort_order: it.sort_order,
    })),
  };
}

function itemIssues(it: BannerItemDraft): string[] {
  const issues: string[] = [];
  if (!it.image?.url?.trim()) issues.push('تصویر ندارد');
  if (!(it.image?.alt || '').trim()) issues.push('alt خالی است');
  const href = it.cta?.href?.trim() || '';
  if (!href) issues.push('مقصد (href) ندارد');
  else if (!(href.startsWith('/') || /^https?:\/\//i.test(href))) issues.push('مقصد (href) نامعتبر است');
  return issues;
}

function PreviewBanner({ it }: { it: BannerItemDraft }) {
  return (
    <div dir="rtl" className="relative w-full max-w-full overflow-hidden rounded-xl bg-slate-100 aspect-[16/10] lg:aspect-[16/9]">
      {it.image.url ? (
        <img src={it.image.url} alt={it.image.alt || ''} className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-100 text-slate-300 text-[10px]">بدون تصویر</div>
      )}
      <span dir="ltr" className="absolute bottom-2 left-2 inline-flex max-w-[70%] items-center gap-1 rounded-md bg-black/55 px-2 py-0.5 text-[10px] font-medium text-white">
        {it.cta.href ? it.cta.href : 'بدون لینک'}
      </span>
    </div>
  );
}
const DEFAULT_DRAFT: InspiringBannersDraft = { settings: { ...DEFAULT_SETTINGS }, items: [] };

export function InspiringBannersEditor() {
  const { pushToast, toasts } = useToast();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [status, setStatus] = useState('draft');
  const [baseline, setBaseline] = useState<InspiringBannersDraft | null>(null);
  const [draft, setDraft] = useState<InspiringBannersDraft>(DEFAULT_DRAFT);
  const [openIds, setOpenIds] = useState<string[]>([]);

  const dirty = baseline ? JSON.stringify(baseline) !== JSON.stringify(draft) : false;
  const activeItems = draft.items.filter((i) => i.isActive !== false);
  const canPublish = activeItems.length > 0;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getContentHomeInspiringBanners();
      const norm = normalizeDraft(res?.draft || null);
      setDraft(norm);
      setBaseline(norm);
      setStatus(res?.status || 'draft');
    } catch (e: any) {
      pushToast(e?.message || 'خطا در بارگذاری بنرهای الهام‌بخش', 'error');
    } finally {
      setLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { load(); }, [load]);

  const updateItem = (id: string, patch: Partial<BannerItemDraft>) =>
    setDraft((prev) => ({ ...prev, items: prev.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) }));

  const updateImage = (id: string, patch: Partial<BannerItemDraft['image']>) =>
    setDraft((prev) => ({
      ...prev,
      items: prev.items.map((i) => (i.id === id ? { ...i, image: { ...i.image, ...patch } } : i)),
    }));

  const moveItem = (id: string, dir: -1 | 1) => {
    setDraft((prev) => {
      const idx = prev.items.findIndex((i) => i.id === id);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= prev.items.length) return prev;
      const next = [...prev.items];
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, items: next };
    });
  };

  /** G13 — add the optional banner (3-up layout); capped at MAX_BANNERS. */
  const addBanner = () => {
    if (draft.items.length >= MAX_BANNERS) return;
    const id = `banner-${Date.now()}`;
    const next: BannerItemDraft = {
      id,
      title: '',
      subtitle: '',
      cta: { label: '', href: '', newTab: false },
      image: { url: '', alt: '' },
      scrim: 'auto',
      text_align: 'start',
      ctaVariant: 'primary',
      isActive: true,
      sort_order: draft.items.length,
    };
    setDraft((prev) =>
      prev.items.length >= MAX_BANNERS ? prev : { ...prev, items: [...prev.items, next] }
    );
    setOpenIds((open) => (open.includes(id) ? open : [...open, id]));
  };

  /** G13 — remove an ADDED banner only; the two base banners are permanent. */
  const removeBanner = (id: string) => {
    if (BASE_BANNER_IDS.includes(id)) return;
    setDraft((prev) => ({ ...prev, items: prev.items.filter((i) => i.id !== id) }));
    setOpenIds((prev) => prev.filter((x) => x !== id));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      // G14 — the server response is the source of truth: adopting exactly what
      // was persisted clears the «تغییرات ذخیره‌نشده» badge truthfully. It used to
      // stay dirty forever because the write path silently dropped the new
      // banner, so the saved draft never matched the local one.
      const res = await saveContentHomeInspiringBanners(toPayload(draft));
      const saved = normalizeDraft(res?.draft || toPayload(draft));
      setDraft(saved);
      setBaseline(saved);
      setStatus(res?.status || 'draft');
      pushToast('پیش‌نویس ذخیره شد', 'success');
    } catch (e: any) {
      // Never a silent no-op: the server message names the banner + field.
      pushToast(e?.message || 'خطا در ذخیرهٔ پیش‌نویس', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    const firstProblem = draft.items.find((i) => i.isActive !== false && itemIssues(i).length > 0);
    if (firstProblem) {
      setOpenIds((prev) => (prev.includes(firstProblem.id) ? prev : [...prev, firstProblem.id]));
      pushToast(`خطا در بنر: ${itemIssues(firstProblem).join('، ')}`, 'error');
      return;
    }
    setPublishing(true);
    try {
      await publishContentHomeInspiringBanners(toPayload(draft));
      setBaseline(normalizeDraft(toPayload(draft)));
      setStatus('published');
      pushToast('با موفقیت منتشر شد', 'success');
    } catch (e: any) {
      pushToast(e?.message || 'خطا در انتشار', 'error');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <SectionCard
      title={<span className="flex items-center gap-2"><Plus className="w-4 h-4 text-[#f47b20]" /> بنرهای الهام‌بخش</span>}
      open={open}
      onToggle={() => setOpen((o) => !o)}
      dirty={dirty}
      status={status}
      saving={saving}
      publishing={publishing}
      canPublish={canPublish}
      busy={loading}
      validationText={canPublish ? undefined : 'حداقل یک بنر فعال لازم است'}
      publishHint={canPublish ? undefined : 'برای انتشار حداقل یک بنر فعال با تصویر و alt کامل لازم است'}
      onSave={handleSave}
      onPublish={handlePublish}
    >
      {/* تنظیمات بخش — فقط چیدمان؛ عنوان/زیرعنوان حذف شد (استورفرانت بالای بنرها هدر ندارد) */}
      <div className="sm:max-w-xs">
        <label className="block text-xs font-medium text-slate-600 mb-1">چیدمان</label>
        <select className={inp()} value={draft.settings.layout} onChange={(e) => setDraft((prev) => ({ ...prev, settings: { ...prev.settings, layout: e.target.value as '2-up' | '3-up' } }))}>
          <option value="2-up">۲ ستونه (2-up)</option>
          <option value="3-up">۳ ستونه (3-up)</option>
        </select>
        <p className="mt-1.5 text-[11px] text-slate-400">۳ ستونه در دسکتاپ (≥۱۰۲۴px) اعمال میشود — تبلت ۲ ستونه و موبایل کاروسل خودکار است و به حداقل ۳ بنر فعال نیاز دارد. باکس کارت‌ها ثابت ۱۶:۱۰ است (دسکتاپ ۱۶:۹) و فاصلهٔ کارت‌ها ۱۶ پیکسل.</p>
      </div>

      {/* G13 — آیتم‌ها: دو بنر پایه + حداکثر یک بنر اضافه (۱ تا ۳) */}
      <div className="divide-y divide-slate-100 rounded-xl border border-slate-100">
        {draft.items.map((it, index) => {
          const isOpen = openIds.includes(it.id);
          const issues = it.isActive !== false ? itemIssues(it) : [];
          return (
            <div key={it.id} className="px-3 py-3">
{/* سربرگ کارت */}
              <div className="flex items-center gap-2">
                <span className="text-slate-300"><GripVertical size={16} /></span>
                <button type="button" onClick={() => setOpenIds((prev) => (prev.includes(it.id) ? prev.filter((x) => x !== it.id) : [...prev, it.id]))} className="min-w-0 flex-1 text-start">
                  <span className={cn('text-sm font-semibold', it.isActive === false ? 'text-slate-400 line-through' : 'text-slate-800')}>
                    {it.image?.alt?.trim() || `بنر ${index + 1}`}
                  </span>
                  {issues.length > 0 && it.isActive !== false && (
                    <span className="mr-2 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                      {issues.length} مشکل
                    </span>
                  )}
                </button>
                <button type="button" role="switch" aria-checked={it.isActive !== false} title={it.isActive === false ? 'غیرفعال' : 'فعال'} onClick={() => updateItem(it.id, { isActive: it.isActive === false })} className={cn('w-9 h-5 rounded-full relative transition-colors', it.isActive === false ? 'bg-slate-300' : 'bg-emerald-500')}>
                  <span className={cn('absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all', it.isActive === false ? 'right-0.5' : 'right-[18px]')} />
                </button>
                <button type="button" onClick={() => moveItem(it.id, -1)} disabled={index === 0} className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-50 disabled:opacity-30" aria-label="بالا"><ArrowUp size={14} /></button>
                <button type="button" onClick={() => moveItem(it.id, 1)} disabled={index === draft.items.length - 1} className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-50 disabled:opacity-30" aria-label="پایین"><ArrowDown size={14} /></button>
                {!BASE_BANNER_IDS.includes(it.id) && (
                  <button type="button" onClick={() => removeBanner(it.id)} className="p-1.5 rounded-md text-rose-400 hover:text-rose-600 hover:bg-rose-50" aria-label="حذف بنر"><Trash2 size={14} /></button>
                )}
              </div>

              {isOpen && (
                <div className="mt-3 grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">مقصد / لینک تصویر (href)</label>
                      <input className={inpLtr(!it.cta?.href?.trim())} value={it.cta.href} onChange={(e) => updateItem(it.id, { cta: { ...it.cta, href: e.target.value } })} placeholder="/categories/kitchen" dir="ltr" />
                      <label className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                        <input type="checkbox" checked={it.cta.newTab} onChange={(e) => updateItem(it.id, { cta: { ...it.cta, newTab: e.target.checked } })} />
                        باز شدن در تب جدید
                      </label>
                      <p className="mt-1.5 text-[11px] text-slate-400">کل تصویر بنر کلیک‌پذیر است — بدون دکمه روی تصویر.</p>
                    </div>
<MediaField
                      label="تصویر بنر"
                      required
                      altRequired
                      compact
                      specKey="banner-featured"
                      value={it.image.url}
                      onChange={(url) => updateImage(it.id, { url })}
                      altValue={it.image.alt}
                      onAltChange={(alt) => updateImage(it.id, { alt })}
                      recommendedSize="ابعاد پیشنهادی ۱٬۶۰۰×۱٬۰۰۰ (نسبت ۱۶:۱۰ لنداسکیپ)"
                    />
                    {issues.length > 0 && it.isActive !== false && (
                      <p role="alert" className="text-[11px] text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2">
                        برای انتشار: {issues.join('، ')}
                      </p>
                    )}
                  </div>

                  {/* پیش‌نمایش زنده */}
                  <div>
                    <label className="block text-xs font-medium text-slate-500 mb-1.5">پیش‌نمایش (مطابق استورفرانت)</label>
                    <PreviewBanner it={it} />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* G13 — افزودن بنر (حداکثر ۳ بنر؛ بنر سوم برای چیدمان ۳ ستونه) */}
      <div>
        <button
          type="button"
          onClick={addBanner}
          disabled={draft.items.length >= MAX_BANNERS}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-indigo-300 px-3 py-2.5 text-xs font-semibold text-indigo-600 transition-colors hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Plus size={14} /> افزودن بنر ({draft.items.length} از {MAX_BANNERS})
        </button>
        <p className="mt-1.5 text-[11px] text-slate-400">باکس کارت‌ها ثابت ۱۶:۱۰ است (در دسکتاپ ≥۱۰۲۴px به‌صورت ۱۶:۹ رندر می‌شود؛ حاشیهٔ امن ۸٪ این تفاوت را پوشش می‌دهد) — خروجی استاندارد تصویر ۱۶۰۰×۱۰۰۰.</p>
      </div>

      <ToastViewport toasts={toasts} />
    </SectionCard>
  );
}