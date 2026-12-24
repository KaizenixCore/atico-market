import React, { useEffect, useState } from 'react';
import { Sparkles, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SectionCard } from './SectionCard';
import {
  getContentHomeNewArrivals,
  saveContentHomeNewArrivals,
  publishContentHomeNewArrivals,
  getNewArrivalsPreview,
} from '@/lib/medusa-client';
import { useToast, ToastViewport } from '@/components/ui/Toast';

const inp = (err?: boolean) =>
  cn(
    'w-full px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all',
    err ? 'border-rose-300' : 'border-slate-200 focus:border-indigo-400 focus:ring-indigo-500/20'
  );
const inpLtr = (err?: boolean) => cn(inp(err), 'text-left dir-ltr font-variant-numeric tabular-nums tracking-normal');

interface NewArrivalsDraft {
  title: string
  cta_label: string
  cta_href: string
  max_items: number
  is_enabled: boolean
}

const DEFAULT_DRAFT: NewArrivalsDraft = {
  title: 'تازه‌های آتیکو',
  cta_label: 'مشاهده تازه‌ها',
  cta_href: '/store?sortBy=created_at',
  max_items: 5,
  is_enabled: true,
};

function normalize(d: any): NewArrivalsDraft {
  const s = d?.settings || {};
  const max = Number.isFinite(s.max_items) ? Math.max(1, Math.min(12, s.max_items)) : 5;
  return {
    title: typeof s.title === 'string' && s.title ? s.title : DEFAULT_DRAFT.title,
    cta_label: typeof s.cta_label === 'string' && s.cta_label ? s.cta_label : DEFAULT_DRAFT.cta_label,
    cta_href: typeof s.cta_href === 'string' && s.cta_href ? s.cta_href : DEFAULT_DRAFT.cta_href,
    max_items: max,
    is_enabled: s.is_enabled !== false,
  };
}

function toPayload(d: NewArrivalsDraft): Record<string, any> {
  return {
    settings: {
      title: d.title || DEFAULT_DRAFT.title,
      cta_label: d.cta_label || DEFAULT_DRAFT.cta_label,
      cta_href: d.cta_href || DEFAULT_DRAFT.cta_href,
      max_items: d.max_items,
      is_enabled: d.is_enabled,
    },
  };
}

export function NewArrivalsEditor() {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [status, setStatus] = useState('draft');
  const [baseline, setBaseline] = useState<NewArrivalsDraft | null>(null);
  const [draft, setDraft] = useState<NewArrivalsDraft>(DEFAULT_DRAFT);
  const [preview, setPreview] = useState<{ rank: number; id: string; title: string; thumbnail: string; model: string }[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const { pushToast, toasts } = useToast();

  const dirty = baseline ? JSON.stringify(baseline) !== JSON.stringify(draft) : false;
  const canPublish = true; // settings-only: always publishable (0 products handled gracefully storefront-side)

  const load = async () => {
    setLoading(true);
    try {
      const res = await getContentHomeNewArrivals();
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

  const refreshPreview = async () => {
    setPreviewLoading(true);
    try {
      setPreview(await getNewArrivalsPreview(draft.max_items));
    } catch (e) {
      console.error('new arrivals preview err', e);
      setPreview([]);
    } finally {
      setPreviewLoading(false);
    }
  };
  useEffect(() => {
    if (!open) return;
    void refreshPreview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => void refreshPreview(), 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.max_items, open]);

  const patch = (p: Partial<NewArrivalsDraft>) => setDraft((prev) => ({ ...prev, ...p }));

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveContentHomeNewArrivals(toPayload(draft));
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
      await publishContentHomeNewArrivals(toPayload(draft));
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

  return (
    <SectionCard
      title={
        <span className="inline-flex items-center gap-2">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-[#f47b20]/10 text-[#f47b20]">
            <Sparkles size={14} aria-hidden="true" />
          </span>
          تازه‌های آتیکو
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
      validationText="تکمیل پیش‌نیازها"
      onSave={handleSave}
      onPublish={handlePublish}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">عنوان بخش</label>
          <input className={inp()} value={draft.title} onChange={(e) => patch({ title: e.target.value })} placeholder="تازه‌های آتیکو" />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">متن «مشاهده همه»</label>
          <input className={inp()} value={draft.cta_label} onChange={(e) => patch({ cta_label: e.target.value })} placeholder="مشاهده تازه‌ها" />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-slate-600 mb-1">مقصد «مشاهده همه»</label>
          <input className={inpLtr()} value={draft.cta_href} onChange={(e) => patch({ cta_href: e.target.value })} placeholder="/store?sortBy=created_at" />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">تعداد محصول در نمایش</label>
          <input
            type="number"
            min={1}
            max={12}
            className={inpLtr()}
            value={draft.max_items}
            onChange={(e) => patch({ max_items: Math.max(1, Math.min(12, Number(e.target.value) || 5)) })}
          />
        </div>
        <div>
          <button
            type="button"
            role="switch"
            aria-checked={draft.is_enabled}
            onClick={() => patch({ is_enabled: !draft.is_enabled })}
            className="inline-flex items-center gap-2 text-xs font-medium text-slate-700"
          >
            <span className={cn('relative inline-flex h-5 w-9 rounded-full transition-colors', draft.is_enabled ? 'bg-emerald-500' : 'bg-slate-300')}>
              <span className={cn('absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all', draft.is_enabled ? 'right-[18px]' : 'right-0.5')} />
            </span>
            {draft.is_enabled ? 'بخش نمایش داده می‌شود' : 'بخش مخفی است'}
          </button>
        </div>
      </div>

      {/* Read-only live preview — proves which NEWEST products will render. */}
      <div className="space-y-2 mt-4">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold text-slate-500">پیش‌نمایش: محصولات جدید واقعی (تازه‌ترین بر اساس created_at)</h4>
          {previewLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />}
        </div>
        {preview.length === 0 && !previewLoading ? (
          <p className="text-xs text-slate-400">هیچ محصولی به‌عنوان «تازه» یافت نشد — کاتالوگ خالی است یا هنوز محصولی ثبت نشده.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
            {preview.slice(0, draft.max_items).map((p) => (
              <div key={p.id} className="relative rounded-xl border border-slate-100 bg-white p-2">
                <div className="relative h-14 w-full overflow-hidden rounded-lg bg-slate-50">
                  {p.thumbnail ? (
                    <img src={p.thumbnail} alt={p.title} className="h-full w-full object-contain" loading="lazy" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-slate-300">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2" /></svg>
                    </div>
                  )}
                </div>
                <p className="mt-1.5 line-clamp-2 text-[10px] font-medium leading-4 text-slate-700" title={p.title}>{p.title}</p>
                {p.model && <p className="mt-0.5 text-[9px] text-slate-400">مدل: {p.model}</p>}
              </div>
            ))}
          </div>
        )}
      </div>

      <p className="mt-2 text-[10px] text-slate-400">
        این بخش کاملاً خودکار است — محصولات بر اساس تاریخ ساخت (created_at) نزولی نمایش داده می‌شوند. لینک «مشاهده همه» به فروشگاه با مرتب‌سازی تازه‌ترین‌ها می‌رود.
      </p>

      <ToastViewport toasts={toasts} />
    </SectionCard>
  );
}
