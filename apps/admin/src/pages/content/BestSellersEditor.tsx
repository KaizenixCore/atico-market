import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Loader2, Plus, Search, ShoppingBag, Star, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useToast, ToastViewport } from '@/components/ui/Toast';
import { SectionCard } from './SectionCard';
import {
  getContentHomeBestSellers,
  saveContentHomeBestSellers,
  publishContentHomeBestSellers,
  getBestSellersPreview,
  getCategoriesList,
  searchProductsForPicker,
  getProductById,
  type ProductOption,
  type CategoryListOption,
} from '@/lib/medusa-client';

const inp = (err?: boolean) =>
  cn(
    'w-full px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all',
    err ? 'border-rose-300' : 'border-slate-200 focus:border-indigo-400 focus:ring-indigo-500/20'
  );
const inpLtr = (err?: boolean) => cn(inp(err), 'text-left dir-ltr font-variant-numeric tabular-nums tracking-normal');

export interface BestSellersManualTabDraft {
  id: string
  name: string
  category_id: string | null
  product_ids: string[]
}

export interface BestSellersDraftSettings {
  title: string
  subtitle: string
  cta_label: string
  cta_href: string
  max_items: number
  ranking_window_days: '7' | '30' | '90'
  category_ids: string[]
  /** auto = sales ranking (default); manual = admin-picked tabs. */
  mode: 'auto' | 'manual'
  manual_tabs: BestSellersManualTabDraft[]
  is_enabled: boolean
}

const DEFAULT_SETTINGS: BestSellersDraftSettings = {
  title: 'پرفروش‌ترین‌های آتیکو',
  subtitle: '',
  cta_label: 'مشاهده همه',
  cta_href: '/store?sortBy=best_sellers',
  max_items: 5,
  ranking_window_days: '30',
  category_ids: [],
  mode: 'auto',
  manual_tabs: [],
  is_enabled: true,
};

function normalizeSettings(d: any): BestSellersDraftSettings {
  const s = d?.settings || {};
  const max = Number(s.max_items);
  const manualTabs = Array.isArray(s.manual_tabs)
    ? (s.manual_tabs as any[])
        .filter((t) => t && typeof t === 'object')
        .map((t) => ({
          id: typeof t.id === 'string' ? t.id : `tab-${Math.random().toString(36).slice(2, 8)}`,
          name: typeof t.name === 'string' ? t.name : '',
          category_id: typeof t.category_id === 'string' ? t.category_id : null,
          product_ids: Array.isArray(t.product_ids)
            ? t.product_ids.filter((x: unknown): x is string => typeof x === 'string')
            : [],
        }))
    : [];
  return {
    title: typeof s.title === 'string' && s.title ? s.title : DEFAULT_SETTINGS.title,
    subtitle: typeof s.subtitle === 'string' ? s.subtitle : '',
    cta_label: typeof s.cta_label === 'string' && s.cta_label ? s.cta_label : DEFAULT_SETTINGS.cta_label,
    cta_href: typeof s.cta_href === 'string' && s.cta_href ? s.cta_href : DEFAULT_SETTINGS.cta_href,
    max_items: Number.isFinite(max) && max > 0 ? Math.min(12, Math.floor(max)) : DEFAULT_SETTINGS.max_items,
    ranking_window_days: s.ranking_window_days === '7' || s.ranking_window_days === '90' ? s.ranking_window_days : '30',
    category_ids: Array.isArray(s.category_ids) ? s.category_ids.filter((x: any) => typeof x === 'string') : [],
    mode: s.mode === 'manual' ? 'manual' : 'auto',
    manual_tabs: manualTabs,
    is_enabled: s.is_enabled !== false,
  };
}

function toPayload(s: BestSellersDraftSettings) {
  return { settings: { ...s } };
}

interface PreviewItem {
  rank: number
  id: string
  title: string
  thumbnail: string
  model?: string
}

export function BestSellersEditor() {
  const { pushToast, toasts } = useToast();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [status, setStatus] = useState('draft');
  const [baseline, setBaseline] = useState<BestSellersDraftSettings | null>(null);
  const [draft, setDraft] = useState<BestSellersDraftSettings>(DEFAULT_SETTINGS);
  const [topCategories, setTopCategories] = useState<CategoryListOption[]>([]);
  const [preview, setPreview] = useState<PreviewItem[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  // BS11 manual mode: product title/thumbnail cache + per-tab search picker state.
  const [productLabels, setProductLabels] = useState<Record<string, { title: string; thumbnail: string | null }>>({});
  const [pickerQ, setPickerQ] = useState<Record<string, string>>({});
  const [pickerResults, setPickerResults] = useState<Record<string, ProductOption[]>>({});
  const [pickerOpen, setPickerOpen] = useState<Record<string, boolean>>({});
  const pickerTimer = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const dirty = baseline ? JSON.stringify(baseline) !== JSON.stringify(draft) : false;

  const loadCategories = useCallback(async () => {
    try {
      const all = await getCategoriesList();
      setTopCategories(all.filter((c) => !c.parent_category_id));
    } catch {
      setTopCategories([]);
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getContentHomeBestSellers();
      const norm = normalizeSettings(res?.draft || res?.published);
      setDraft(norm);
      setBaseline(norm);
      setStatus(res?.status || 'draft');
    } catch (e: any) {
      pushToast(e?.message || 'خطا در بارگذاری پرفروش‌ترین‌ها', 'error');
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { load(); loadCategories(); }, [load, loadCategories]);

  const refreshPreview = useCallback(async (settings: BestSellersDraftSettings) => {
    setPreviewLoading(true);
    try {
      const res = await getBestSellersPreview({
        window: settings.ranking_window_days,
        limit: settings.max_items,
      });
      setPreview(res?.ranking || []);
    } catch {
      setPreview([]);
    } finally {
      setPreviewLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) void refreshPreview(draft);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const patch = (p: Partial<BestSellersDraftSettings>) => setDraft((prev) => ({ ...prev, ...p }));

  const moveCategory = (id: string, dir: -1 | 1) => {
    setDraft((prev) => {
      const idx = prev.category_ids.indexOf(id);
      if (idx < 0) return prev;
      const target = idx + dir;
      if (target < 0 || target >= prev.category_ids.length) return prev;
      const next = [...prev.category_ids];
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, category_ids: next };
    });
  };

  // ── BS11 manual mode helpers ─────────────────────────────────────────────
  const patchManualTab = (tabId: string, p: Partial<BestSellersManualTabDraft>) =>
    patch({ manual_tabs: draft.manual_tabs.map((t) => (t.id === tabId ? { ...t, ...p } : t)) });

  const addManualTab = () =>
    patch({
      manual_tabs: [
        ...draft.manual_tabs,
        { id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, name: '', category_id: null, product_ids: [] },
      ],
    });

  const removeManualTab = (tabId: string) =>
    patch({ manual_tabs: draft.manual_tabs.filter((t) => t.id !== tabId) });

  const moveManualTab = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= draft.manual_tabs.length) return;
    const next = [...draft.manual_tabs];
    [next[idx], next[target]] = [next[target], next[idx]];
    patch({ manual_tabs: next });
  };

  const moveManualProduct = (tabId: string, idx: number, dir: -1 | 1) => {
    const tab = draft.manual_tabs.find((t) => t.id === tabId);
    if (!tab) return;
    const target = idx + dir;
    if (target < 0 || target >= tab.product_ids.length) return;
    const next = [...tab.product_ids];
    [next[idx], next[target]] = [next[target], next[idx]];
    patchManualTab(tabId, { product_ids: next });
  };

  const addManualProduct = (tabId: string, product: ProductOption) => {
    const tab = draft.manual_tabs.find((t) => t.id === tabId);
    if (!tab) return;
    if (tab.product_ids.includes(product.id)) return;
    if (tab.product_ids.length >= draft.max_items) {
      pushToast('سقف نرم این تب پر شده است (تعداد محصول هر تب). برای افزودن، یکی را حذف یا سقف را بالا ببرید.', 'error');
      return;
    }
    patchManualTab(tabId, { product_ids: [...tab.product_ids, product.id] });
    setProductLabels((prev) => ({ ...prev, [product.id]: { title: product.title, thumbnail: product.thumbnail } }));
  };

  const removeManualProduct = (tabId: string, pid: string) => {
    const tab = draft.manual_tabs.find((t) => t.id === tabId);
    if (!tab) return;
    patchManualTab(tabId, { product_ids: tab.product_ids.filter((x) => x !== pid) });
  };

  /** Resolve real titles/thumbnails for saved manual product ids (lazy, cached). */
  const missingProductIds = draft.manual_tabs.flatMap((t) => t.product_ids).filter((id) => !productLabels[id]);
  useEffect(() => {
    if (draft.mode !== 'manual' || missingProductIds.length === 0) return;
    let cancelled = false;
    Promise.all(
      missingProductIds.map(async (id) => {
        try {
          const p = await getProductById(id);
          return [id, { title: p?.title || id, thumbnail: p?.thumbnail || null }] as const;
        } catch {
          return [id, { title: id, thumbnail: null }] as const;
        }
      })
    ).then((entries) => {
      if (cancelled) return;
      setProductLabels((prev) => {
        const next = { ...prev };
        entries.forEach(([id, label]) => { next[id] = label; });
        return next;
      });
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missingProductIds.join(',')]);

  /** Debounced product search for a tab's picker. */
  const onPickerQuery = (tabId: string, q: string) => {
    setPickerQ((prev) => ({ ...prev, [tabId]: q }));
    setPickerOpen((prev) => ({ ...prev, [tabId]: true }));
    if (pickerTimer.current[tabId]) clearTimeout(pickerTimer.current[tabId]);
    pickerTimer.current[tabId] = setTimeout(async () => {
      try {
        const res = await searchProductsForPicker(q || undefined);
        setPickerResults((prev) => ({ ...prev, [tabId]: res }));
      } catch {
        setPickerResults((prev) => ({ ...prev, [tabId]: [] }));
      }
    }, 350);
  };

const handleSave = async () => {
    setSaving(true);
    try {
      await saveContentHomeBestSellers(toPayload(draft));
      setBaseline({ ...draft });
      setStatus('draft');
      pushToast('پیش‌نویس ذخیره شد', 'success');
    } catch (e: any) {
      pushToast(e?.message || 'خطا در ذخیرهٔ پیش‌نویس', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    setPublishing(true);
    try {
      await publishContentHomeBestSellers(toPayload(draft));
      setBaseline({ ...draft });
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
      title={<span className="flex items-center gap-2"><ShoppingBag className="w-4 h-4 text-[#f47b20]" /> پرفروش‌ترین‌های آتیکو</span>}
      open={open}
      onToggle={() => setOpen((o) => !o)}
      dirty={dirty}
      status={status}
      saving={saving}
      publishing={publishing}
      canPublish
      busy={loading}
      onSave={handleSave}
      onPublish={handlePublish}
      footerHint={
        draft.mode === 'manual'
          ? 'حالت دستی: هر تب و ترتیب محصولاتش را ادمین تعیین میکند (رتبهبندی فروش در این حالت اعمال نمیشود).'
          : 'حالت خودکار: رتبهبندی بر اساس فروش واقعی؛ تبهای بدون محصولِ دارای فروش نمایش داده نمیشوند.'
      }
    >
      {/* BS11 mode switch — auto (sales-ranked) | manual (admin-picked) */}
      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-slate-100 bg-slate-50/50 p-2">
        <span className="px-2 text-xs font-bold text-slate-500">نحوهٔ انتخاب محصولات:</span>
        <button
          type="button"
          onClick={() => patch({ mode: 'auto' })}
          className={cn(
            'px-4 py-1.5 rounded-full text-xs font-semibold transition-colors',
            draft.mode === 'auto' ? 'bg-[#f47b20] text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
          )}
        >
          خودکار (بر اساس فروش)
        </button>
        <button
          type="button"
          onClick={() => patch({ mode: 'manual' })}
          className={cn(
            'px-4 py-1.5 rounded-full text-xs font-semibold transition-colors',
            draft.mode === 'manual' ? 'bg-[#1a2744] text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
          )}
        >
          دستی (انتخاب ادمین)
        </button>
      </div>
<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">عنوان بخش</label>
          <input className={inp()} value={draft.title} onChange={(e) => patch({ title: e.target.value })} placeholder="پرفروش‌ترین‌های آتیکو" />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">زیرعنوان (اختیاری)</label>
          <input className={inp()} value={draft.subtitle} onChange={(e) => patch({ subtitle: e.target.value })} placeholder="—" />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">متن «مشاهده همه»</label>
          <input className={inp()} value={draft.cta_label} onChange={(e) => patch({ cta_label: e.target.value })} placeholder="مشاهده همه" />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">مقصد «مشاهده همه»</label>
          <input className={inpLtr()} value={draft.cta_href} onChange={(e) => patch({ cta_href: e.target.value })} placeholder="/store" />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">تعداد محصول هر تب</label>
          <input
            type="number"
            min={1}
            max={12}
            className={inpLtr()}
            value={draft.max_items}
            onChange={(e) => patch({ max_items: Math.max(1, Math.min(12, Number(e.target.value) || 5)) })}
          />
        </div>
        {draft.mode === 'auto' && (
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">پنجرهٔ رتبه‌بندی (فروش)</label>
            <select className={inp()} value={draft.ranking_window_days} onChange={(e) => patch({ ranking_window_days: e.target.value as '7' | '30' | '90' })}>
              <option value="7">۷ روز اخیر</option>
              <option value="30">۳۰ روز اخیر</option>
              <option value="90">۹۰ روز اخیر</option>
            </select>
          </div>
        )}
        {draft.mode === 'auto' && (
          <div className="sm:col-span-2 lg:col-span-4">
            <label className="block text-xs font-medium text-slate-600 mb-1">تب‌های دسته‌بندی (فقط دسته‌های سطح بالا؛ ترتیب با فلش‌ها)</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {topCategories.map((cat) => {
                const checked = draft.category_ids.includes(cat.id);
                return (
                  <label key={cat.id} className="flex items-center gap-2 rounded-xl border border-slate-100 bg-slate-50/50 px-3 py-2">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        patch({
                          category_ids: e.target.checked
                            ? [...draft.category_ids, cat.id]
                            : draft.category_ids.filter((x) => x !== cat.id),
                        })
                      }
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span className="text-sm font-medium text-slate-700 flex-1">{cat.name}</span>
                    <span className="text-[10px] text-slate-400 dir-ltr">{cat.handle}</span>
                    {checked && (
                      <span className="flex items-center gap-0.5">
                        <button type="button" onClick={() => moveCategory(cat.id, -1)} className="p-1 rounded hover:bg-slate-200 text-slate-500" aria-label="بالا"><ArrowUp size={13} /></button>
                        <button type="button" onClick={() => moveCategory(cat.id, 1)} className="p-1 rounded hover:bg-slate-200 text-slate-500" aria-label="پایین"><ArrowDown size={13} /></button>
                      </span>
                    )}
                  </label>
                );
              })}
              {topCategories.length === 0 && (
                <p className="text-xs text-slate-400 col-span-full">هیچ دستهٔ سطح بالایی یافت نشد.</p>
              )}
            </div>
            <p className="mt-1.5 text-[11px] text-slate-400">
              اینجا لیستِ داوطلبانِ تب است، نه تبهای نهایی: هر دسته فقط وقتی به‌صورت تب نمایش داده می‌شود که
              واقعاً محصولِ دارای رتبه (و موجود و منتشرشده) در آن باشد. دسته‌های خالی/بدون محصول در فروشگاه پنهان می‌شوند
              و تب «همه» همیشه اول است.
            </p>
          </div>
        )}
      </div>

      {draft.mode === 'auto' ? (
        <>
      {/* Read-only live preview — proves the auto-ranking (no edits). */}
      <div className="rounded-2xl border border-slate-100 bg-slate-50/50 p-4">
        <div className="mb-2 flex items-center justify-between">
          <h4 className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500">
            <Star size={13} className="text-[#f47b20]" /> پیش‌نمایش زندهٔ رتبه‌بندی فعلی (همه)
          </h4>
          {previewLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />}
        </div>
        {preview.length === 0 && !previewLoading ? (
          <p className="text-xs text-slate-400">محصولی برای نمایش نیست (هنوز فروشی ثبت نشده؟).</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
            {preview.slice(0, draft.max_items).map((p) => (
              <div key={p.id} className="relative rounded-xl border border-slate-100 bg-white p-2">
                <span className="absolute top-1 right-1 z-10 grid h-5 w-5 place-items-center rounded-full bg-[#f47b20] text-[10px] font-bold text-white">
                  {p.rank}
                </span>
                <div className="relative h-14 w-full overflow-hidden rounded-lg bg-slate-50">
                  {p.thumbnail ? (
                    <img src={p.thumbnail} alt={p.title} className="h-full w-full object-contain" loading="lazy" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-slate-300">—</div>
                  )}
                </div>
                <p className="mt-1.5 line-clamp-2 text-[10px] font-medium leading-4 text-slate-700" title={p.title}>{p.title}</p>
                {p.model && <p className="mt-0.5 text-[9px] text-slate-400">مدل: {p.model}</p>}
              </div>
            ))}
          </div>
        )}
      </div>
        </>
      ) : (
        <>
          <div className="rounded-2xl border border-slate-100 bg-slate-50/50 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h4 className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500">
                <ShoppingBag size={13} className="text-[#1a2744]" /> تب‌ها و محصولات دستی
              </h4>
              <button
                type="button"
                onClick={addManualTab}
                className="inline-flex items-center gap-1 rounded-lg bg-[#1a2744] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#f47b20] transition-colors"
              >
                <Plus size={13} /> افزودن تب
              </button>
            </div>
            <p className="mb-3 text-[11px] text-slate-400">
              سقف نرم هر تب = {draft.max_items} محصول (فیلد «تعداد محصول هر تب»). در فروشگاه تب «همه»
              ترکیبِ همهٔ تب‌ها به همین ترتیب است (بدون تکرار).
            </p>

            {draft.manual_tabs.length === 0 && (
              <p className="rounded-xl border border-dashed border-slate-200 bg-white p-4 text-center text-xs text-slate-400">
                هنوز تبی نساخته‌اید. «افزودن تب» را بزنید و برای هر تب نام + محصولاتش را انتخاب کنید.
              </p>
            )}

            <div className="space-y-3">
              {draft.manual_tabs.map((tab, tabIdx) => {
                const results = pickerResults[tab.id] || [];
                const added = new Set(tab.product_ids);
                return (
                  <div key={tab.id} className="rounded-2xl border border-slate-100 bg-white p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="grid h-6 w-6 place-items-center rounded-full bg-slate-100 text-[10px] font-bold text-slate-500">
                        {tabIdx + 1}
                      </span>
                      <input
                        className={cn(inp(), '!py-1.5 max-w-[220px]')}
                        value={tab.name}
                        onChange={(e) => patchManualTab(tab.id, { name: e.target.value })}
                        placeholder="نام تب (مثلاً لوازم آشپزخانه)"
                      />
                      <select
                        className={cn(inp(), '!py-1.5 max-w-[200px]')}
                        value={tab.category_id || ''}
                        onChange={(e) => patchManualTab(tab.id, { category_id: e.target.value || null })}
                      >
                        <option value="">بدون دسته</option>
                        {topCategories.map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                      <span className="flex-1" />
                      <button
                        type="button"
                        onClick={() => moveManualTab(tabIdx, -1)}
                        disabled={tabIdx === 0}
                        className="grid h-7 w-7 place-items-center rounded hover:bg-slate-100 text-slate-500 disabled:opacity-30"
                        aria-label="جابه‌جایی تب به بالا"
                      >
                        <ArrowUp size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveManualTab(tabIdx, 1)}
                        disabled={tabIdx === draft.manual_tabs.length - 1}
                        className="grid h-7 w-7 place-items-center rounded hover:bg-slate-100 text-slate-500 disabled:opacity-30"
                        aria-label="جابه‌جایی تب به پایین"
                      >
                        <ArrowDown size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeManualTab(tab.id)}
                        className="grid h-7 w-7 place-items-center rounded hover:bg-rose-50 text-rose-400"
                        aria-label="حذف تب"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>

                    <div className="mt-2 space-y-1.5">
                      {tab.product_ids.map((pid, pidx) => {
                        const label = productLabels[pid];
                        return (
                          <div key={pid} className="flex items-center gap-2 rounded-lg bg-slate-50 px-2 py-1.5">
                            <span className="w-4 text-center text-[10px] text-slate-400">{pidx + 1}</span>
                            {label?.thumbnail ? (
                              <img src={label.thumbnail} alt="" className="h-7 w-7 rounded object-contain bg-white" />
                            ) : (
                              <div className="grid h-7 w-7 place-items-center rounded bg-white text-[9px] text-slate-300">—</div>
                            )}
                            <span className="flex-1 truncate text-xs text-slate-700">{label?.title || pid}</span>
                            <button
                              type="button"
                              onClick={() => moveManualProduct(tab.id, pidx, -1)}
                              disabled={pidx === 0}
                              className="grid h-6 w-6 place-items-center rounded hover:bg-white text-slate-500 disabled:opacity-30"
                              aria-label="بالا بردن محصول"
                            >
                              <ArrowUp size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveManualProduct(tab.id, pidx, 1)}
                              disabled={pidx === tab.product_ids.length - 1}
                              className="grid h-6 w-6 place-items-center rounded hover:bg-white text-slate-500 disabled:opacity-30"
                              aria-label="پایین بردن محصول"
                            >
                              <ArrowDown size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeManualProduct(tab.id, pid)}
                              className="grid h-6 w-6 place-items-center rounded hover:bg-rose-50 text-rose-400"
                              aria-label="حذف محصول"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        );
                      })}
                      {tab.product_ids.length === 0 && (
                        <p className="text-[11px] text-slate-400">محصولی انتخاب نشده.</p>
                      )}
                    </div>

                    <div className="mt-2">
                      <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 focus-within:border-indigo-400">
                        <Search size={13} className="text-slate-400" />
                        <input
                          className="w-full text-xs text-slate-700 outline-none placeholder:text-slate-400"
                          placeholder="جستجوی محصول برای افزودن…"
                          value={pickerQ[tab.id] || ''}
                          onChange={(e) => onPickerQuery(tab.id, e.target.value)}
                          onFocus={() => setPickerOpen((p) => ({ ...p, [tab.id]: true }))}
                        />
                      </div>
                      {pickerOpen[tab.id] && (
                        <div className="mt-1 max-h-40 overflow-auto rounded-lg border border-slate-100 bg-white shadow-sm">
                          {results.filter((r) => !added.has(r.id)).length === 0 && (
                            <p className="p-2 text-[11px] text-slate-400">چیزی یافت نشد — چند حرف از نام محصول را بنویسید.</p>
                          )}
                          {results
                            .filter((r) => !added.has(r.id))
                            .map((r) => (
                              <button
                                key={r.id}
                                type="button"
                                onClick={() => {
                                  addManualProduct(tab.id, r);
                                  setPickerOpen((p) => ({ ...p, [tab.id]: false }));
                                  setPickerQ((p) => ({ ...p, [tab.id]: '' }));
                                }}
                                className="flex w-full items-center gap-2 px-2 py-1.5 text-right hover:bg-slate-50"
                              >
                                {r.thumbnail ? (
                                  <img src={r.thumbnail} alt="" className="h-6 w-6 rounded object-contain" />
                                ) : (
                                  <div className="grid h-6 w-6 place-items-center rounded bg-slate-100 text-[9px] text-slate-300">—</div>
                                )}
                                <span className="flex-1 truncate text-xs text-slate-700">{r.title}</span>
                                <Plus size={12} className="text-emerald-500" />
                              </button>
                            ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Read-only manual preview */}
            <div className="mt-3 rounded-xl border border-slate-100 bg-white p-3">
              <h5 className="mb-2 text-[11px] font-bold text-slate-500">پیش‌نمایش (حالت دستی)</h5>
              {draft.manual_tabs.filter((t) => t.product_ids.length > 0).length === 0 ? (
                <p className="text-[11px] text-slate-400">با افزودن تب و محصول، پیش‌نمایش اینجا ساخته می‌شود.</p>
              ) : (
                <ul className="space-y-1">
                  <li className="flex items-center justify-between text-xs text-slate-600">
                    <span className="font-semibold text-[#f47b20]">همه</span>
                    <span className="text-slate-400">
                      {(() => {
                        const seen = new Set<string>();
                        let n = 0;
                        for (const t of draft.manual_tabs) {
                          for (const id of t.product_ids) {
                            if (!seen.has(id) && n < draft.max_items) { seen.add(id); n += 1; }
                          }
                        }
                        return `${n} محصول`;
                      })()}
                    </span>
                  </li>
                  {draft.manual_tabs.map((t) => (
                    <li key={t.id} className="flex items-center justify-between text-xs text-slate-600">
                      <span className="truncate">{t.name || 'تب بدون نام'}</span>
                      <span className="text-slate-400">{t.product_ids.slice(0, draft.max_items).length} محصول</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}

      <ToastViewport toasts={toasts} />
    </SectionCard>
  );
}