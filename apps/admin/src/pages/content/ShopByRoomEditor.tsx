import React, { useEffect, useRef, useState } from 'react';
import {
  GripVertical,
  ArrowUp,
  ArrowDown,
  Copy,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Home,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { MediaField } from '@/components/shared/MediaField';
import { MediaThumb } from '@/components/shared/MediaThumb';
import { useToast, ToastViewport } from '@/components/ui/Toast';
import { SectionCard } from './SectionCard';
import {
  getContentHomeShopByRoom,
  saveContentHomeShopByRoom,
  publishContentHomeShopByRoom,
} from '@/lib/medusa-client';

const inp = (err?: boolean) =>
  cn(
    'w-full px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all',
    err ? 'border-rose-300' : 'border-slate-200 focus:border-indigo-400 focus:ring-indigo-500/20'
  );

// F12 — technical/path fields (link href) must be LTR.
const inpLtr = (err?: boolean) => cn(inp(err), 'text-left dir-ltr font-variant-numeric tabular-nums tracking-normal');

/**
 * F4/CM-2 — editor for the "خرید بر اساس فضای خانه" (Shop By Room) homepage
 * section. The 5 ROWS are editable (image / icon-key / label / link). Icon
 * keys remain the FIXED strings kitchen|living|bedroom|laundry|smarthome (R5)
 * — the select only offers those 5; an unknown/future id is preserved as-is
 * (defensive), never forced. Publishing with 0 active cards is blocked
 * server-side; the editor also mirrors the categories guard (at least one
 * active card) so the homepage grid can never go blank (R2).
 */
const ICON_KEYS: { key: string; emoji: string; label: string }[] = [
  { key: 'kitchen', emoji: '🍳', label: 'آشپزخانه' },
  { key: 'living', emoji: '🛋', label: 'پذیرایی' },
  { key: 'bedroom', emoji: '🛏', label: 'اتاق خواب' },
  { key: 'laundry', emoji: '🫧', label: 'شست‌وشو' },
  { key: 'smarthome', emoji: '🏠', label: 'خانه هوشمند' },
];
const KEY_LABELS = new Map(ICON_KEYS.map((k) => [k.key, k.label]));

interface RoomItem {
  id: string
  name: string
  icon: string
  image: { url: string; alt: string }
  href: string
  isActive?: boolean
}
interface RoomDraft {
  settings: { title: string }
  items: RoomItem[]
}

const DEFAULT_TITLE = 'خرید بر اساس فضای خانه';
const DEFAULT_URLS = [
  '/images/pexels/25-pexels-photo-7028113.jpeg',
  '/images/pexels/20-pexels-photo-6487954.jpeg',
  '/images/pexels/32-pexels-photo-8082562.jpeg',
  '/images/pexels/08-pexels-photo-34397245.jpeg',
  '/images/pexels/09-pexels-photo-34558045.jpeg',
];
const DEFAULT_HREFS = [
  '/categories/kitchen',
  '/categories/living-room',
  '/categories/bedroom',
  '/categories/laundry',
  '/categories/smart-home',
];
// The exact 5 rows shipped in atico-home-data.ts / defaultShopByRoomBlock (R1).
const DEFAULT_ITEMS: RoomItem[] = ICON_KEYS.map((k, i) => ({
  id: k.key,
  name: k.label,
  icon: k.emoji,
  image: { url: DEFAULT_URLS[i], alt: k.label },
  href: DEFAULT_HREFS[i],
  isActive: true,
}));

const DEFAULT_DRAFT: RoomDraft = {
  settings: { title: DEFAULT_TITLE },
  items: DEFAULT_ITEMS.map((x) => ({ ...x, image: { ...x.image } })),
};

function normalize(block: any): RoomDraft {
  return {
    settings: {
      title: typeof block?.settings?.title === 'string' && block.settings.title ? block.settings.title : DEFAULT_TITLE,
    },
    items: Array.isArray(block?.items)
      ? block.items.map((i: any) => ({
          id: typeof i?.id === 'string' && i.id ? i.id : 'kitchen',
          name: typeof i?.name === 'string' ? i.name : '',
          icon: typeof i?.icon === 'string' ? i.icon : '',
          image:
            i?.image && typeof i.image === 'object' && typeof i.image.url === 'string'
              ? { url: i.image.url, alt: typeof i.image.alt === 'string' ? i.image.alt : '' }
              : { url: '', alt: '' },
          href: typeof i?.href === 'string' ? i.href : '',
          isActive: i?.isActive !== false,
        }))
      : [],
  };
}

/** Editor → backend payload (same shape resolveShopByRoom()/zod expect). */
function toPayload(d: RoomDraft): Record<string, any> {
  return {
    settings: { title: d.settings.title || DEFAULT_TITLE },
    items: d.items.map((i) => ({
      id: i.id,
      name: i.name,
      icon: i.icon,
      image: { ...(i.image || {}), url: i.image?.url || '', alt: i.image?.alt || '' },
      href: i.href,
      isActive: i.isActive !== false,
    })),
  };
}

function newId(): string {
  return `room-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function itemIssues(i: RoomItem): string[] {
  const issues: string[] = [];
  if (i.isActive === false) return issues;
  if (!i.image?.url?.trim()) issues.push('تصویر کارت ندارد');
  if (!i.href?.trim()) issues.push('آدرس مقصد خالی است');
  return issues;
}

export function ShopByRoomEditor() {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [status, setStatus] = useState('draft');
  const [baseline, setBaseline] = useState<RoomDraft | null>(null);
  const [draft, setDraft] = useState<RoomDraft>(DEFAULT_DRAFT);
  const [openIds, setOpenIds] = useState<string[]>([]);
  const scrollRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const { pushToast, toasts } = useToast();

  const dirty = baseline ? JSON.stringify(baseline) !== JSON.stringify(draft) : false;
  const activeItems = draft.items.filter((i) => i.isActive !== false);
  const canPublish = activeItems.length > 0;

  const load = async () => {
    setLoading(true);
    try {
      const res = await getContentHomeShopByRoom();
      const next = res?.draft
        ? normalize(res.draft)
        : { ...DEFAULT_DRAFT, items: DEFAULT_DRAFT.items.map((x) => ({ ...x, image: { ...x.image } })) };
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

  const openItem = (id: string) => setOpenIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  const toggleOpen = (id: string) => setOpenIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const openAndScrollTo = (id: string) => {
    openItem(id);
    setTimeout(() => scrollRefs.current[id]?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
  };

  const updateItem = (id: string, patch: Partial<RoomItem>) =>
    setDraft((prev) => ({ ...prev, items: prev.items.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));
  const updateImage = (id: string, patch: Partial<RoomItem['image']>) =>
    setDraft((prev) => ({ ...prev, items: prev.items.map((s) => (s.id === id ? { ...s, image: { ...s.image, ...patch } } : s)) }));
  // CM3-3.5 — the section heading is admin-editable (mirrors best-sellers).
  const updateSettings = (patch: Partial<RoomDraft['settings']>) =>
    setDraft((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));

  const duplicateItem = (id: string) => {
    // CM3-3.5 — hard cap: this section NEVER exceeds 5 predefined slots.
    if (draft.items.length >= 5) {
      pushToast('این بخش حداکثر ۵ فضا می‌پذیرد.', 'error');
      return;
    }
    const idx = draft.items.findIndex((s) => s.id === id);
    if (idx < 0) return;
    const copy = { ...draft.items[idx], id: newId() };
    setDraft((prev) => {
      const arr = [...prev.items];
      arr.splice(idx + 1, 0, copy);
      return { ...prev, items: arr };
    });
    openItem(copy.id);
  };
  const moveItem = (id: string, dir: -1 | 1) => {
    setDraft((prev) => {
      const idx = prev.items.findIndex((s) => s.id === id);
      if (idx < 0) return prev;
      const target = idx + dir;
      if (target < 0 || target >= prev.items.length) return prev;
      const arr = [...prev.items];
      [arr[idx], arr[target]] = [arr[target], arr[idx]];
      return { ...prev, items: arr };
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveContentHomeShopByRoom(toPayload(draft));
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
    // Mirror hero/categories: fail fast with open+scroll on the first problem.
    const firstProblem = draft.items.find((i) => itemIssues(i).length > 0);
    if (firstProblem) {
      openAndScrollTo(firstProblem.id);
      pushToast(`خطا در «${firstProblem.name || firstProblem.id}»: ${itemIssues(firstProblem).join('، ')}`, 'error');
      return;
    }
    setPublishing(true);
    try {
      await publishContentHomeShopByRoom(toPayload(draft));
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
            <Home size={14} aria-hidden="true" />
          </span>
          خرید بر اساس فضای خانه
          <span className="text-xs text-slate-400">{draft.items.length} فضا</span>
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
      validationText={activeItems.length === 0 ? 'حداقل یک فضا فعال لازم است' : 'تکمیل پیش‌نیازها'}
      onSave={handleSave}
      onPublish={handlePublish}
    >
      <div>
        <label className="block text-xs font-medium text-slate-600 mb-1">عنوان بخش</label>
        <input
          className={inp()}
          value={draft.settings.title}
          onChange={(e) => updateSettings({ title: e.target.value })}
          placeholder="خرید بر اساس فضای خانه"
        />
      </div>
      <p className="text-xs text-slate-400">
        کارت‌های «فضاهای خانه» — حداکثر ۵ فضا (مطابق گرید ثابت سایت). آیکن از میان ۵ کلید ثابت (R5) انتخاب می‌شود؛ ایموجی برای کلیدهای ناشناختهٔ آینده نگه‌داری می‌شود.
      </p>

      <div className="divide-y divide-slate-100 mt-3">
        {draft.items.map((item, index) => {
          const isOpen = openIds.includes(item.id);
          const issues = item.isActive === false ? [] : itemIssues(item);
          return (
            <div key={item.id} ref={(el) => { scrollRefs.current[item.id] = el; }} className="bg-white">
              {/* Header */}
              <div className="flex items-center gap-2 px-3 py-2.5">
                <span className="text-slate-300 flex-shrink-0"><GripVertical size={16} /></span>
                <button
                  type="button"
                  onClick={() => toggleOpen(item.id)}
                  className="flex items-center gap-2 min-w-0 flex-1 text-left"
                  aria-expanded={isOpen}
                >
                  <div className="w-11 h-8 rounded-md bg-slate-100 flex-shrink-0 overflow-hidden">
                    <MediaThumb url={item.image?.url} alt={item.image?.alt} />
                  </div>
                  <span className="text-xs font-semibold text-slate-700 truncate">
                    {item.name || KEY_LABELS.get(item.id) || item.id || 'فضای بدون نام'}
                  </span>
                </button>

                {/* CM3-4a — active/inactive is the ONLY state control for an item
                    (no delete). Clicking toggles without expanding/collapsing. */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={item.isActive !== false}
                  onClick={(e) => { e.stopPropagation(); updateItem(item.id, { isActive: item.isActive === false }); }}
                  title={item.isActive === false ? 'غیرفعال — روی این کلید بزنید تا فعال شود' : 'فعال'}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-2 py-1 rounded-full text-[10px] font-semibold flex-shrink-0 transition-colors hover:opacity-80',
                    item.isActive === false ? 'bg-slate-100 text-slate-500' : 'bg-emerald-100 text-emerald-700'
                  )}
                >
                  <span className={cn('w-4 h-4 rounded-full relative transition-colors flex-shrink-0', item.isActive === false ? 'bg-slate-400' : 'bg-emerald-500')}>
                    <span className={cn('absolute top-0.5 w-3 h-3 rounded-full bg-white transition-all', item.isActive === false ? 'left-0.5' : 'left-[6px]')} />
                  </span>
                  {item.isActive === false ? 'غیرفعال' : 'فعال'}
                </button>
                {issues.length > 0 && (
                  <span title={issues.join(', ')} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 text-[10px] font-semibold flex-shrink-0">
                    <AlertCircle size={11} /> {issues.length}
                  </span>
                )}

                <div className="flex items-center gap-0.5 flex-shrink-0">
                  <button type="button" onClick={(e) => { e.stopPropagation(); moveItem(item.id, -1); }} disabled={index === 0} className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30" title="انتقال به بالا" aria-label="انتقال به بالا">
                    <ArrowUp size={14} />
                  </button>
                  <button type="button" onClick={(e) => { e.stopPropagation(); moveItem(item.id, 1); }} disabled={index === draft.items.length - 1} className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30" title="انتقال به پایین" aria-label="انتقال به پایین">
                    <ArrowDown size={14} />
                  </button>
                  <button type="button" onClick={(e) => { e.stopPropagation(); duplicateItem(item.id); }} className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100" title="تکرار کارت" aria-label="تکرار کارت">
                    <Copy size={14} />
                  </button>
                </div>
              </div>

              {/* Body */}
              {isOpen && (
                <div className="px-4 py-3 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">آیکن (کلید ثابت)</label>
                      <select
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white text-slate-800 focus:outline-none focus:ring-2 focus:border-indigo-400 focus:ring-indigo-500/20"
                        value={item.id}
                        onChange={(e) => {
                          const key = e.target.value;
                          const meta = ICON_KEYS.find((k) => k.key === key);
                          updateItem(item.id, { id: key, icon: meta ? meta.emoji : item.icon });
                        }}
                      >
                        {!KEY_LABELS.has(item.id) && <option value={item.id}>{item.id || '(بدون کلید)'}</option>}
                        {ICON_KEYS.map((k) => (
                          <option key={k.key} value={k.key}>{k.emoji} {k.label} ({k.key})</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">نام نمایشی (فارسی)</label>
                      <input className={inp()} value={item.name} onChange={(e) => updateItem(item.id, { name: e.target.value })} placeholder="آشپزخانه" />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-600 mb-1">لینک مقصد</label>
                      <input className={inpLtr(!item.href?.trim())} value={item.href} onChange={(e) => updateItem(item.id, { href: e.target.value })} placeholder="/categories/kitchen" dir="ltr" />
                    </div>
                  </div>

                  <MediaField
                    label="تصویر کارت فضا"
                    required
                    compact
                    value={item.image?.url || ''}
                    onChange={(url) => updateImage(item.id, { url })}
                    altValue={item.image?.alt || ''}
                    onAltChange={(alt) => updateImage(item.id, { alt })}
                    recommendedSize="نسبت کارت دسکتاپ ۵ ستون (≈ 1:1.6)؛ موبایل ۳ ستون بالا و ۲ ستون پایین — از تصاویر pexels موجود استفاده کنید"
                  />

                  <button
                    type="button"
                    role="switch"
                    aria-checked={item.isActive !== false}
                    onClick={() => updateItem(item.id, { isActive: item.isActive === false })}
                    className="inline-flex items-center gap-2 text-xs font-medium text-slate-700"
                  >
                    <span className={cn('w-9 h-5 rounded-full relative transition-colors', item.isActive === false ? 'bg-slate-300' : 'bg-emerald-500')}>
                      <span className={cn('absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all', item.isActive === false ? 'right-0.5' : 'right-[18px]')} />
                    </span>
                    {item.isActive === false ? 'غیرفعال' : 'فعال'}
                  </button>
                </div>
              )}
            </div>
          );
        })}
        {draft.items.length === 0 && (
          <div className="p-8 text-center">
            <p className="text-sm text-slate-400 mb-3">هیچ فضایی تعریف نشده — این بخش حداکثر ۵ فضا می‌پذیرد و افزودن دستی نداریم؛ با پاک‌کردن فیلتر یا بازگشت به حالت پیش‌فرض، ۵ فضا باز می‌گردند.</p>
          </div>
        )}
      </div>

      {/* اعتبارسنجی کوتاه */}
      <div className="flex items-center gap-2 pt-2 text-xs">
        {canPublish ? (
          <span className="inline-flex items-center gap-1 text-emerald-600"><CheckCircle2 size={13} /> {activeItems.length} کارت فعال</span>
        ) : (
          <span className="inline-flex items-center gap-1 text-amber-600"><AlertCircle size={13} /> حداقل یک فضا فعال لازم است</span>
        )}
      </div>

      {/* Toast — shared module */}
      <ToastViewport toasts={toasts} />
    </SectionCard>
  );
}