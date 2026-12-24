import React, { useEffect, useState } from 'react';
import { Search, ArrowUp, ArrowDown, X, Plus, Loader2, Store, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SectionCard } from './SectionCard';
import {
  getContentHomeBrands,
  saveContentHomeBrands,
  publishContentHomeBrands,
  getBrands,
  type AdminBrand,
} from '@/lib/medusa-client';
import { useToast, ToastViewport } from '@/components/ui/Toast';
import { MediaField } from '@/components/shared/MediaField';

const inp = (err?: boolean) =>
  cn(
    'w-full px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all',
    err ? 'border-rose-300' : 'border-slate-200 focus:border-indigo-400 focus:ring-indigo-500/20'
  );
const inpLtr = (err?: boolean) => cn(inp(err), 'text-left dir-ltr font-variant-numeric tabular-nums tracking-normal');

interface ManualItemDraft {
  id: string
  name: string
  logo_url: string
  slug: string
  href: string
  is_active: boolean
}

interface BrandsDraft {
  title: string
  mode: 'auto' | 'manual'
  /** Legacy G45 pick — preserved for storage compat but NOT used by the G45.1 UI. */
  brand_ids: string[]
  /** G45.1 — manual mode content, in exact display order. */
  manual_items: ManualItemDraft[]
  max_items: number
  is_enabled: boolean
}

const DEFAULT_DRAFT: BrandsDraft = {
  title: 'برندهایی که به آن‌ها اعتماد داریم',
  mode: 'auto',
  brand_ids: [],
  manual_items: [],
  max_items: 20,
  is_enabled: true,
};

function uid(): string {
  try {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  } catch {
    /* fall through to time-based id */
  }
  return `m-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function normManual(raw: any): ManualItemDraft[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((x: any) => x && typeof x === 'object')
    .map((x: any) => ({
      id: typeof x.id === 'string' && x.id ? x.id : uid(),
      name: typeof x.name === 'string' ? x.name : '',
      logo_url: typeof x.logo_url === 'string' ? x.logo_url : '',
      slug: typeof x.slug === 'string' ? x.slug : '',
      href: typeof x.href === 'string' ? x.href : '',
      is_active: x.is_active !== false,
    }))
}

function normalize(d: any): BrandsDraft {
  const s = d?.settings || {};
  const max = Number.isFinite(s.max_items) ? Math.max(1, Math.min(100, s.max_items)) : 20;
  return {
    title: typeof s.title === 'string' && s.title ? s.title : DEFAULT_DRAFT.title,
    mode: s.mode === 'manual' ? 'manual' : 'auto',
    brand_ids: Array.isArray(s.brand_ids)
      ? s.brand_ids.filter((x: any) => typeof x === 'string' && x.length > 0)
      : [],
    manual_items: normManual(s.manual_items),
    max_items: max,
    is_enabled: s.is_enabled !== false,
  };
}

/** G45.1 — slug: only latin letters, digits and dash (a-z, 0-9, «-»). Empty allowed. */
const SLUG_RE = /^[a-z0-9-]*$/
/** G45.1 — href: internal "/..." (never "//") OR https:// ; anything else is invalid. */
const HREF_RE = /^(\/[^/].*|https:\/\/\S+)$/i

function itemErrors(it: ManualItemDraft): string[] {
  const errs: string[] = []
  if (!it.name.trim()) errs.push('نام اجباری است')
  if (!it.logo_url.trim()) errs.push('لوگو اجباری است')
  const slug = it.slug.trim()
  if (slug && !SLUG_RE.test(slug)) errs.push('اسلاگ فقط a-z، 0-9 و خط تیره')
  const href = it.href.trim()
  if (href && !HREF_RE.test(href)) errs.push('لینک فقط /... داخلی یا https://')
  return errs
}

function toPayload(d: BrandsDraft): Record<string, any> {
  return {
    settings: {
      title: d.title || DEFAULT_DRAFT.title,
      mode: d.mode,
      brand_ids: d.brand_ids,
      manual_items: d.mode === 'manual'
        ? d.manual_items.map((it) => ({
          id: it.id || uid(),
          name: it.name.trim(),
          logo_url: it.logo_url.trim(),
          slug: it.slug.trim() || null,
          href: it.href.trim() || null,
          is_active: it.is_active !== false,
        }))
        : d.manual_items,
      max_items: d.max_items,
      is_enabled: d.is_enabled,
    },
  };
}

/* (BrandChip removed in G45.1 — the manual editor uses inline previews.) */

export function BrandsEditor() {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [status, setStatus] = useState('draft');
  const [baseline, setBaseline] = useState<BrandsDraft | null>(null);
  const [draft, setDraft] = useState<BrandsDraft>(DEFAULT_DRAFT);
  const [catalog, setCatalog] = useState<AdminBrand[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const { pushToast, toasts } = useToast();

  const dirty = baseline ? JSON.stringify(baseline) !== JSON.stringify(draft) : false;
  // G45.1 — manual mode requires every custom item to have a name + logo and a
  // valid slug/href; invalid items block publishing (SectionCard shows the count).
  const manualErrors = draft.manual_items.flatMap((it) => itemErrors(it));
  const canPublish = draft.mode === 'auto' || manualErrors.length === 0;

  const load = async () => {
    setLoading(true);
    try {
      const res = await getContentHomeBrands();
      const next = res?.draft ? normalize(res.draft) : DEFAULT_DRAFT;
      setDraft(next);
      setBaseline(JSON.parse(JSON.stringify(next)));
      setStatus(res?.status || 'draft');
    } catch (e: any) {
      console.error(e);
      pushToast(e?.message || 'خطا در بارگذاری محتوا', 'error');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { void load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  // Real brand catalog (manual mode picker). Active brands only — inactive ones
  // are auto-dropped by the store resolver, so they never appear here.
  const loadCatalog = async () => {
    setCatalogLoading(true);
    try {
      const res = await getBrands({ is_active: true, limit: 1000 });
      setCatalog(res.data || []);
    } catch (e: any) {
      console.error('brands catalog err', e);
      setCatalog([]);
    } finally {
      setCatalogLoading(false);
    }
  };
  useEffect(() => { void loadCatalog(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const patch = (p: Partial<BrandsDraft>) => setDraft((prev) => ({ ...prev, ...p }));

  const available = () => {
    const q = query.trim().toLowerCase();
    return catalog
      .filter((b) => !draft.manual_items.some((it) => it.name.trim() === b.name.trim()))
      .filter((b) => !q || b.name.toLowerCase().includes(q) || (b.slug || '').toLowerCase().includes(q));
  };

  const addManualItem = (it?: Partial<ManualItemDraft>) =>
    patch({
      manual_items: [
        ...draft.manual_items,
        { id: uid(), name: '', logo_url: '', slug: '', href: '', is_active: true, ...(it || {}) },
      ],
    });

  const updateManualItem = (id: string, p: Partial<ManualItemDraft>) =>
    patch({ manual_items: draft.manual_items.map((it) => (it.id === id ? { ...it, ...p } : it)) });

  const removeManualItem = (id: string) =>
    patch({ manual_items: draft.manual_items.filter((it) => it.id !== id) });

  const moveManualItem = (index: number, dir: -1 | 1) => {
    const j = index + dir;
    if (j < 0 || j >= draft.manual_items.length) return;
    const items = [...draft.manual_items];
    const [item] = items.splice(index, 1);
    items.splice(j, 0, item);
    patch({ manual_items: items });
  };

  const copyFromCatalog = (b: AdminBrand) =>
    addManualItem({
      id: uid(),
      name: b.name,
      logo_url: b.logo_url || '',
      slug: b.slug || '',
      href: '',
      is_active: true,
    });

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveContentHomeBrands(toPayload(draft));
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
      await publishContentHomeBrands(toPayload(draft));
      setBaseline(JSON.parse(JSON.stringify(draft)));
      setStatus('published');
      pushToast('تغییرات با موفقیت منتشر شد', 'success');
    } catch (e: any) {
      console.error(e);
      pushToast(e?.message || 'خطا در انتشار', 'error');
    } finally {
      setPublishing(false);
    }
  };

  const avail = available();

return (
    <SectionCard
      title={
        <span className="inline-flex items-center gap-2">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-[#f47b20]/10 text-[#f47b20]">
            <Store size={14} aria-hidden="true" />
          </span>
          برندها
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
      validationText={manualErrors.length > 0 ? `${manualErrors.length} مورد ناقص در آیتم‌های دستی` : undefined}
      onSave={handleSave}
      onPublish={handlePublish}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">عنوان بخش</label>
          <input className={inp()} value={draft.title} onChange={(e) => patch({ title: e.target.value })} placeholder="برندهایی که به آن‌ها اعتماد داریم" />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">حالت نمایش</label>
          <div className="flex rounded-xl border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => patch({ mode: 'auto' })}
              className={cn(
                'flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors',
                draft.mode === 'auto' ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:bg-slate-100'
              )}
            >
              خودکار (همهٔ فعال)
            </button>
            <button
              type="button"
              onClick={() => patch({ mode: 'manual' })}
              className={cn(
                'flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors',
                draft.mode === 'manual' ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:bg-slate-100'
              )}
            >
              دستی (انتخاب و ترتیب)
            </button>
          </div>
          <p className="text-[10px] text-slate-400 mt-1">
            {draft.mode === 'auto'
              ? 'همهٔ برندهای فعال، با sort_order سپس نام — حداکثر ' + draft.max_items + ' برند.'
              : 'آیتم‌های دستی (نام/لوگو/لینک آزاد) به‌همان ترتیب بالا/پایین؛ انتشار فقط با آیتم‌های معتبر.'}
          </p>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">حداکثر تعداد (auto)</label>
          <input
            type="number"
            min={1}
            max={100}
            className={inpLtr()}
            value={draft.max_items}
            onChange={(e) => patch({ max_items: Math.max(1, Math.min(100, Number(e.target.value) || 20)) })}
          />
        </div>
        <div>
          <button
            type="button"
            role="switch"
            aria-checked={draft.is_enabled}
            onClick={() => patch({ is_enabled: !draft.is_enabled })}
            className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 mt-5"
          >
            <span className={cn('relative inline-flex h-5 w-9 rounded-full transition-colors', draft.is_enabled ? 'bg-emerald-500' : 'bg-slate-300')}>
              <span className={cn('absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all', draft.is_enabled ? 'right-[18px]' : 'right-0.5')} />
            </span>
            {draft.is_enabled ? 'بخش نمایش داده می‌شود' : 'بخش مخفی است'}
          </button>
        </div>
      </div>

{/* Manual editor — G45.1 custom items (free name/logo/link), exact order. */}
      {draft.mode === 'manual' && (
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-3">
          {manualErrors.length > 0 && (
            <p className="text-[11px] text-rose-600">⚠ {manualErrors.length} مورد ناقص/نامعتبر در آیتم‌های دستی — انتشار مسدود است.</p>
          )}

          <div className="space-y-2 max-h-[560px] overflow-y-auto">
            {draft.manual_items.length === 0 ? (
              <p className="text-[10px] text-slate-400">هنوز آیتمی نیست — «افزودن برند دستی» یا «کپی از برندهای موجود». بخش خالی در فروشگاه رندر نمی‌شود.</p>
            ) : (
              draft.manual_items.map((it, i) => {
                const errs = itemErrors(it)
                const expanded = openId === it.id
                return (
                  <div key={it.id} className={cn('rounded-xl border bg-white px-3 py-2.5', errs.length ? 'border-rose-300' : 'border-slate-200')}>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-slate-400 w-5 shrink-0">{i + 1}</span>
                      {it.logo_url ? (
                        <img src={it.logo_url} alt="" loading="lazy" className="h-6 w-10 shrink-0 object-contain rounded bg-white" />
                      ) : (
                        <span className="inline-flex h-6 w-10 shrink-0 items-center justify-center rounded bg-slate-100 text-[8px] font-bold text-slate-400">—</span>
                      )}
                      <span className={cn('truncate text-xs flex-1', it.name ? 'text-slate-700' : 'text-slate-300 italic')}>{it.name || 'نامشده'}</span>
                      <button type="button" onClick={() => setOpenId(expanded ? null : it.id)} aria-expanded={expanded} aria-label={expanded ? 'بستن' : 'ویرایش'} className="p-1 rounded-md text-slate-500 hover:bg-slate-100">
                        <ChevronDown className={cn('w-4 h-4 transition-transform', expanded && 'rotate-180')} />
                      </button>
                      <button type="button" onClick={() => moveManualItem(i, -1)} disabled={i === 0} aria-label="به بالا" className="p-1 rounded-md text-slate-500 hover:bg-slate-100 disabled:opacity-30">
                        <ArrowUp size={14} />
                      </button>
                      <button type="button" onClick={() => moveManualItem(i, 1)} disabled={i === draft.manual_items.length - 1} aria-label="به پایین" className="p-1 rounded-md text-slate-500 hover:bg-slate-100 disabled:opacity-30">
                        <ArrowDown size={14} />
                      </button>
                      <button type="button" onClick={() => removeManualItem(it.id)} aria-label={`حذف ${it.name || 'آیتم'}`} className="p-1 rounded-md text-rose-500 hover:bg-rose-50 hover:text-rose-700">
                        <X size={14} />
                      </button>
                    </div>

                    {expanded && (
                      <div className="mt-2.5 space-y-2.5 border-t border-slate-100 pt-2">
                        <div className="flex items-center gap-4 flex-wrap">
                          <div className="h-[120px] w-[240px] shrink-0 rounded-lg border border-slate-200 bg-white inline-flex items-center justify-center">
                            {it.logo_url ? (
                              <img src={it.logo_url} alt="" loading="lazy" className="max-h-[120px] max-w-[240px] object-contain" />
                            ) : (
                              <span className="text-[9px] text-slate-300 text-center px-1">بدون لوگو — قاب ۲۴۰×۱۲۰</span>
                            )}
                          </div>
                          <div className="space-y-1.5 min-w-52">
                            <label className="block text-[10px] font-medium text-slate-500">نام برند {!it.name.trim() ? <span className="text-rose-500">* اجباری</span> : null}</label>
                            <input
                              className={inp(!it.name.trim())}
                              dir="rtl"
                              value={it.name}
                              onChange={(e) => updateManualItem(it.id, { name: e.target.value })}
                              placeholder="مثلاً سامسونگ"
                            />
                            <label className="block text-[10px] font-medium text-slate-500">اسلاگ (اختیاری — لینک خودکار /brands/slug)</label>
                            <input
                              className={cn(inp(), 'text-left dir-ltr tracking-normal')}
                              dir="ltr"
                              value={it.slug}
                              onChange={(e) => updateManualItem(it.id, { slug: e.target.value })}
                              placeholder="samsung"
                            />
                          </div>
                        </div>

                        <MediaField
                          label="لوگوی برند"
                          specKey="brand-logo"
                          value={it.logo_url}
                          onChange={(url) => updateManualItem(it.id, { logo_url: url })}
                          hint="PNG/WebP شفاف 240×120px، حداکثر 200KB"
                          previewFit="contain"
                        />
<div>
                          <label className="block text-[10px] font-medium text-slate-500">لینک دلخواه (اختیاری — /... داخلی یا https://)</label>
                          <input
                            className={cn(inp(), 'text-left dir-ltr tracking-normal')}
                            dir="ltr"
                            value={it.href}
                            onChange={(e) => updateManualItem(it.id, { href: e.target.value })}
                            placeholder="/brands/samsung یا https://…"
                          />
                        </div>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={it.is_active}
                          onClick={() => updateManualItem(it.id, { is_active: !it.is_active })}
                          className="inline-flex items-center gap-2 text-[11px] font-medium text-slate-700"
                        >
                          <span className={cn('relative inline-flex h-4.5 w-8 rounded-full transition-colors', it.is_active ? 'bg-emerald-500' : 'bg-slate-300')}>
                            <span className={cn('absolute top-0.5 h-3.5 w-3.5 rounded-full bg-white transition-all', it.is_active ? 'right-[17px]' : 'right-0.5')} />
                          </span>
                          {it.is_active ? 'نمایش داده می‌شود' : 'مخفی است'}
                        </button>

                        {errs.length > 0 && (
                          <ul className="text-[10px] text-rose-600 list-disc ps-3">
                            {errs.map((e) => <li key={e}>{e}</li>)}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => addManualItem()}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-[11px] font-medium hover:bg-indigo-700 transition-colors"
            >
              <Plus size={13} /> افزودن برند دستی
            </button>

            <div className="flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
              <input className={inp()} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="جستجو…" />
              <select
                className="max-w-52 truncate px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] text-slate-600"
                value=""
                onChange={(e) => {
                  const b = catalog.find((x) => x.id === e.target.value)
                  if (b) copyFromCatalog(b)
                  setQuery('')
                }}
              >
                <option value="">کپی از برندهای موجود…</option>
                {avail
                  .filter((b) => !query.trim() || b.name.toLowerCase().includes(query.trim().toLowerCase()) || (b.slug || '').toLowerCase().includes(query.trim().toLowerCase()))
                  .map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              {catalogLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400 flex-shrink-0" />}
            </div>
          </div>
        </div>
      )}

      <p className="mt-2 text-[10px] text-slate-400">
        {draft.mode === 'auto'
          ? 'برندها در فروشگاه زنده از جدول برندها خوانده می‌شوند (فقط فعال‌ها، مرتب با sort_order سپس نام). لوگو، slug و فعال/غیرفعال از صفحهٔ «برندها» مدیریت می‌شود.'
          : 'در حالت دستی هر آیتم نام/لوگو/اسلاگ/لینک دلخواه دارد؛ ترتیب بالا/پایین دقیقاً همان ترتیب نمایش است (نانقطهٔ مورد ناقص اجازهٔ انتشار نمی‌دهد).'}
      </p>

      <ToastViewport toasts={toasts} />
    </SectionCard>
  );
}