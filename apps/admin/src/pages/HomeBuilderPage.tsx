import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Save,
  Send,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Plus,
  Trash2,
  ChevronDown,
  ChevronUp,
  GripVertical,
  Copy,
  ArrowUp,
  ArrowDown,
  Monitor,
  Smartphone,
  Eye,
  Info,
} from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { MediaField } from '@/components/shared/MediaField';
import { MediaThumb } from '@/components/shared/MediaThumb';
import { useToast, ToastViewport } from '@/components/ui/Toast';
import { CategoryItemsEditor } from './content/CategoryItemsEditor';
import { ShopByRoomEditor } from './content/ShopByRoomEditor';
import { NewArrivalsEditor } from './content/NewArrivalsEditor';
import { BrandsEditor } from './content/BrandsEditor';
import { AmazingOffersEditor } from './content/AmazingOffersEditor';
import { InspiringBannersEditor } from './content/InspiringBannersEditor';
import { BestSellersEditor } from './content/BestSellersEditor';
import { cn } from '@/lib/utils';
import {
  getContentHomeHero,
  saveContentHomeHero,
  publishContentHomeHero,
  getContentHomeCategories,
  saveContentHomeCategories,
  publishContentHomeCategories,
  getCategoriesList,
  type CategoryListOption,
} from '@/lib/medusa-client';

const inp = (err?: boolean) =>
  cn(
    'w-full px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all',
    err ? 'border-rose-300' : 'border-slate-200 focus:border-indigo-400 focus:ring-indigo-500/20'
  );

// F12 — technical/path fields (link href) must be LTR.
const inpLtr = (err?: boolean) =>
  cn(inp(err), 'text-left dir-ltr font-variant-numeric tabular-nums tracking-normal');

interface Link {
  label: string
  href: string
  newTab?: boolean
}

interface HeroSlide {
  id: string
  title: string
  subtitle: string
  cta1: Link
  cta2: Link | null
  image: { url: string; alt: string; mobileUrl?: string }
  overlay?: number
  isActive?: boolean
}
interface HeroData {
  settings: { autoplay: boolean; autoplayDuration: number }
  slides: HeroSlide[]
}

function normalizeHero(d: any): HeroData {
  return {
    settings: { autoplay: d?.settings?.autoplay ?? true, autoplayDuration: d?.settings?.autoplayDuration ?? 5000 },
    slides: Array.isArray(d?.slides)
      ? d.slides.map((s: any) => ({ ...(s || {}), isActive: s?.isActive !== false }))
      : [],
  };
}

interface CategoryItem {
  id: string
  categoryId: string
  name?: string
  handle?: string
  title: string
  subtitle?: string
  image: { url: string; alt: string; mobileUrl?: string }
  overlay?: number
  isActive?: boolean
}
interface CategoriesData {
  items: CategoryItem[]
}
function normalizeCategories(d: any): CategoriesData {
  return {
    items: Array.isArray(d?.items)
      ? d.items.map((s: any) => ({
          id: s?.id || s?.categoryId || `cat-${Math.random().toString(36).slice(2)}`,
          categoryId: s?.categoryId || '',
          title: s?.titleOverride || s?.title || '',
          image: s?.image && typeof s.image === 'object' && s.image.url ? s.image : { url: '', alt: '' },
          isActive: s?.isActive !== false,
        }))
      : [],
  };
}

/** تبدیل حالت داخلی ادمین به شکل ذخیره‌شدهٔ بک‌اند (بدون id و با titleOverride).
 *  گام 8‑fix: کلید «title» بک‌اند ندارد → این نگاشت مانع حذف عنوان هنگام save‌/refresh می‌شود. */
function catDraftToPayload(d: CategoriesData): Record<string, any> {
  return {
    settings: { title: 'دسته‌بندی محصولات', showAllLink: '' },
    items: d.items.map((i) => ({
      categoryId: i.categoryId,
      titleOverride: i.title,
      image: { ...(i.image || {}), url: i.image?.url || '', alt: i.image?.alt || '' },
      isActive: i.isActive !== false,
    })),
  };
}

// Dirty detection: canonical (key-sorted) JSON compare → بدون false-positive ترتیب کلید.
function canonString(o: unknown): string {
  if (o === null || typeof o !== 'object') return JSON.stringify(o);
  if (Array.isArray(o)) return '[' + o.map((x) => canonString(x)).join(',') + ']';
  const keys = Object.keys(o as Record<string, unknown>).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonString((o as Record<string, unknown>)[k])).join(',') + '}';
}

// G12 — لینک تصویر اختیاری: فقط / یا http(s) مجاز است.
function isSafeHref(href?: string): boolean {
  const h = (href || '').trim();
  return h === '' || h.startsWith('/') || /^https?:\/\//i.test(h);
}

// خطاهای بحرانی یک اسلاید فعال (برای بلاک انتشار).
function slideIssues(s: HeroSlide): string[] {
  const issues: string[] = [];
  if (!s.image?.url?.trim()) issues.push('تصویر دسکتاپ ندارد');
  if (!(s.image?.alt || '').trim()) issues.push('alt خالی است');
  const href = s.cta1?.href?.trim() || '';
  if (href && !isSafeHref(href)) issues.push('لینک تصویر نامعتبر است');
  return issues;
}

// ── پیش‌نمایش زندهٔ هر اسلاید (دقیقاً از state همان اسلاید؛ desktop/mobile) ──
interface SlidePreviewProps {
  slide: HeroSlide
  mode: 'desktop' | 'mobile'
  onMode: (m: 'desktop' | 'mobile') => void
}

function SlidePreview({ slide, mode, onMode }: SlidePreviewProps) {
  const useMobile = mode === 'mobile';
  const img = useMobile && slide.image?.mobileUrl ? slide.image.mobileUrl : slide.image?.url;
  const link = slide.cta1?.href?.trim() || '';

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5" role="tablist" aria-label="اندازهٔ پیش‌نمایش">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'desktop'}
            onClick={() => onMode('desktop')}
            className={cn('inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-medium transition-colors', mode === 'desktop' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700')}
          >
            <Monitor size={13} /> دسکتاپ
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'mobile'}
            onClick={() => onMode('mobile')}
            className={cn('inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-medium transition-colors', mode === 'mobile' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700')}
          >
            <Smartphone size={13} /> موبایل
          </button>
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
          <Eye size={12} /> پیش‌نمایش این اسلاید
        </span>
      </div>

      <div
        className={cn('relative w-full overflow-hidden rounded-xl bg-slate-100', useMobile ? 'aspect-[390/260] max-h-96' : 'aspect-[1440/380]')}
      >
        {img ? (
          <img src={img} alt={slide.image?.alt || ''} className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-[10px] text-slate-300">بدون تصویر</div>
        )}
        {link && (
          <span dir="ltr" className="absolute bottom-2 left-2 inline-flex max-w-[70%] items-center gap-1 rounded-md bg-black/55 px-2 py-0.5 text-[10px] font-medium text-white">
            {link}
          </span>
        )}
        {useMobile && !slide.image?.mobileUrl && (
          <div className="absolute top-2 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 px-2 py-1 rounded-md bg-black/55 text-[10px] text-white">
            <Info size={11} /> در موبایل از تصویر دسکتاپ استفاده می‌شود
          </div>
        )}
      </div>
    </div>
  );
}

function newSlideId(): string {
  return `slide-${Date.now()}`;
}

export function HomeBuilderPage() {
  const [draft, setDraft] = useState<HeroData>({ settings: { autoplay: true, autoplayDuration: 5000 }, slides: [] });
  const [baseline, setBaseline] = useState<HeroData | null>(null);
  const [status, setStatus] = useState('draft');
  const [publishAt, setPublishAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const { pushToast, toasts } = useToast();
  const [previewMode, setPreviewMode] = useState<Record<string, 'desktop' | 'mobile'>>({});
  const [openIds, setOpenIds] = useState<string[]>([]);
  const [confirm, setConfirm] = useState<{ type: 'delete' | 'publish'; section: 'hero' | 'categories'; slideId?: string } | null>(null);
  const [focusHref, setFocusHref] = useState(false);
  // گام 7.2 — کلاپس سطح بالای بلوک Hero (فقط UI session؛ default بسته)
  const [heroOpen, setHeroOpen] = useState(false);
  // گام 8 — دسته‌بندی محصولات (S3)
  const [catDraft, setCatDraft] = useState<CategoriesData>({ items: [] });
  const [catBaseline, setCatBaseline] = useState<CategoriesData | null>(null);
  const [catStatus, setCatStatus] = useState('draft');
  const [catSaving, setCatSaving] = useState(false);
  const [catPublishing, setCatPublishing] = useState(false);
  const [catOpen, setCatOpen] = useState(false);
  const [catOptions, setCatOptions] = useState<CategoryListOption[]>([]);
  const catTitleRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const hrefRefs = useRef<Record<string, HTMLInputElement | null>>({});
  // Collapse task — refs for scroll-to-item on validation error.
  const itemScrollRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Collapse task — open + scroll to a specific item (used on validation error).
  const openAndScrollTo = (id: string) => {
    openItem(id);
    setTimeout(() => {
      itemScrollRefs.current[id]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  };

  // G12 — after add, focus the new slide's link input (item is already opened).
  useEffect(() => {
    if (focusHref && openIds.length > 0) {
      const firstId = openIds[openIds.length - 1];
      if (hrefRefs.current[firstId]) {
        hrefRefs.current[firstId]?.focus();
        hrefRefs.current[firstId]?.select();
        setFocusHref(false);
      }
    }
  }, [focusHref, openIds]);

  // Collapse task — helpers (display only). openIds is multi-open; default all closed.
  const toggleOpen = (id: string) =>
    setOpenIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const openItem = (id: string) => setOpenIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  const openAllItems = () =>
    setOpenIds([...draft.slides.map((s) => s.id), ...catDraft.items.map((i) => i.id)]);
  const closeAllItems = () => setOpenIds([]);
  const isOpen = (id: string) => openIds.includes(id);
  // گام 9-1 — باز/بستن کل سطح بالا (Hero + Categories + آینده)
  const openAllSections = () => { setHeroOpen(true); setCatOpen(true); openAllItems(); };
  const closeAllSections = () => { setHeroOpen(false); setCatOpen(false); setOpenIds([]); };
  const sectionStatus = (key: 'hero' | 'categories') => {
    const st = key === 'hero' ? status : catStatus;
    const items = key === 'hero' ? draft.slides : catDraft.items;
    const activeCount = items.filter((it: any) => it.isActive !== false).length;
    const isDirty = key === 'hero' ? dirty : catDirty;
    return { st, total: items.length, active: activeCount, dirty: isDirty };
  };

  const dirty = baseline ? canonString(baseline) !== canonString(draft) : false;

  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getContentHomeHero();
      if (res?.draft) {
        const norm = normalizeHero(res.draft);
        setDraft(norm);
        setBaseline(norm);
        // Collapse task — default all collapsed; only user opens items.
      }
      setStatus(res?.status || 'draft');
    } catch (e: any) {
      pushToast(e?.message || 'خطا در بارگذاری محتوا', 'error');
    } finally {
      setLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { load(); }, [load]);

  const updateSlide = (id: string, patch: Partial<HeroSlide>) => {
    setDraft((prev) => ({
      ...prev,
      slides: prev.slides.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
  };
  const updateImage = (id: string, patch: Partial<HeroSlide['image']>) => {
    setDraft((prev) => ({
      ...prev,
      slides: prev.slides.map((s) => (s.id === id ? { ...s, image: { ...s.image, ...patch } } : s)),
    }));
  };

  const addSlide = () => {
    const id = newSlideId();
    setDraft((prev) => ({
      ...prev,
      slides: [
        ...prev.slides,
        { id, title: '', subtitle: '', cta1: { label: '', href: '', newTab: false }, cta2: null, image: { url: '', alt: '' }, isActive: true },
      ],
    }));
    openItem(id);
    setFocusHref(true);
  };

  const duplicateSlide = (id: string) => {
    const idx = draft.slides.findIndex((s) => s.id === id);
    if (idx < 0) return;
    const copy: HeroSlide = { ...draft.slides[idx], id: newSlideId() };
    setDraft((prev) => {
      const arr = [...prev.slides];
      arr.splice(idx + 1, 0, copy);
      return { ...prev, slides: arr };
    });
    openItem(copy.id);
  };

  const removeSlide = (id: string) => {
    setDraft((prev) => {
      const slides = prev.slides.filter((s) => s.id !== id);
      return { ...prev, slides };
    });
    setOpenIds((prev) => prev.filter((x) => x !== id));
  };

  const moveSlide = (id: string, dir: -1 | 1) => {
    setDraft((prev) => {
      const idx = prev.slides.findIndex((s) => s.id === id);
      if (idx < 0) return prev;
      const target = idx + dir;
      if (target < 0 || target >= prev.slides.length) return prev;
      const arr = [...prev.slides];
      [arr[idx], arr[target]] = [arr[target], arr[idx]];
      return { ...prev, slides: arr };
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveContentHomeHero(draft as unknown as Record<string, any>);
      pushToast('پیش‌نویس ذخیره شد', 'success');
      setStatus('draft');
      setBaseline(draft);
    } catch (e: any) {
      pushToast(e?.message || 'خطا در ذخیرهٔ پیش‌نویس', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    // Collapse task — if any active slide has issues, open + scroll to the first,
    // and report (never attempt publish).
    const firstProblem = activeSlides.find((s) => slideIssues(s).length > 0);
    if (firstProblem) {
      openAndScrollTo(firstProblem.id);
      pushToast(
        `خطا در اسلاید «${firstProblem.image?.alt?.trim() || firstProblem.id}»: ${slideIssues(firstProblem).join('، ')}`,
        'error'
      );
      return;
    }
    setPublishing(true);
    try {
      await publishContentHomeHero(draft as unknown as Record<string, any>);
      pushToast('تغییرات با موفقیت در سایت منتشر شد', 'success');
      setStatus('published');
      setPublishAt(new Date().toLocaleTimeString('fa-IR'));
      setBaseline(draft);
    } catch (e: any) {
      pushToast(e?.message || 'خطا در انتشار', 'error');
    } finally {
      setPublishing(false);
      setConfirm(null);
    }
  };

  const activeSlides = draft.slides.filter((s) => s.isActive !== false);
  const inactiveCount = draft.slides.length - activeSlides.length;
  const criticalIssues: { id: string; issues: string[] }[] = [];
  let warningCount = 0;
  for (const s of activeSlides) {
    const issues = slideIssues(s);
    if (issues.length > 0) { criticalIssues.push({ id: s.id, issues }); warningCount += issues.length; }
  }
  const canPublish = draft.slides.length > 0 && activeSlides.length > 0 && warningCount === 0;

  // ─── Categories (S3) handlers ───────────────────────────────────────
  const catDirty = catBaseline ? canonString(catBaseline) !== canonString(catDraft) : false;

  // Load categories draft + option list once.
  const loadCategories = useCallback(async () => {
    try {
      const [res, opts] = await Promise.all([
        getContentHomeCategories(),
        getCategoriesList(),
      ]);
      setCatOptions(opts);
      if (res?.draft) {
        const norm = normalizeCategories(res.draft);
        setCatDraft(norm);
        setCatBaseline(norm);
      }
      setCatStatus(res?.status || 'draft');
    } catch (e: any) {
      pushToast(e?.message || 'خطا در بارگذاری دسته‌بندی', 'error');
    }
  }, []);
  useEffect(() => { loadCategories(); }, [loadCategories]);

  const updateCatItem = (id: string, patch: Partial<CategoryItem>) => {
    setCatDraft((prev) => ({ ...prev, items: prev.items.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));
  };
  const updateCatImage = (id: string, patch: Partial<CategoryItem['image']>) => {
    setCatDraft((prev) => ({ ...prev, items: prev.items.map((s) => (s.id === id ? { ...s, image: { ...s.image, ...patch } } : s)) }));
  };

  const addCatItem = () => {
    const id = `cat-${Date.now()}`;
    setCatDraft((prev) => ({
      ...prev,
      items: [...prev.items, { id, categoryId: '', title: '', image: { url: '', alt: '' }, isActive: true }],
    }));
    openItem(id);
  };
  const duplicateCatItem = (id: string) => {
    const idx = catDraft.items.findIndex((s) => s.id === id);
    if (idx < 0) return;
    const copy = { ...catDraft.items[idx], id: `cat-${Date.now()}` };
    setCatDraft((prev) => { const arr = [...prev.items]; arr.splice(idx + 1, 0, copy); return { ...prev, items: arr }; });
    openItem(copy.id);
  };
  const removeCatItem = (id: string) => {
    setCatDraft((prev) => ({ ...prev, items: prev.items.filter((s) => s.id !== id) }));
    setOpenIds((prev) => prev.filter((x) => x !== id));
  };
  const moveCatItem = (id: string, dir: -1 | 1) => {
    setCatDraft((prev) => {
      const idx = prev.items.findIndex((s) => s.id === id);
      if (idx < 0) return prev;
      const target = idx + dir;
      if (target < 0 || target >= prev.items.length) return prev;
      const arr = [...prev.items];
      [arr[idx], arr[target]] = [arr[target], arr[idx]];
      return { ...prev, items: arr };
    });
  };

  const handleCatSave = async () => {
    setCatSaving(true);
    try {
      await saveContentHomeCategories(catDraftToPayload(catDraft));
      pushToast('پیش‌نویس دسته‌بندی ذخیره شد', 'success');
      setCatStatus('draft');
      setCatBaseline(catDraft);
    } catch (e: any) {
      pushToast(e?.message || 'خطا در ذخیرهٔ دسته‌بندی', 'error');
    } finally {
      setCatSaving(false);
    }
  };

  // Collapse task — category item validation (for auto-open on error).
  const catItemIssues = (i: CategoryItem): string[] => {
    const issues: string[] = [];
    if (i.isActive === false) return issues;
    if (!i.image?.url?.trim()) issues.push('تصویر دسکتاپ ندارد');
    if (!(i.image?.alt || '').trim()) issues.push('alt خالی است');
    if (!i.categoryId) issues.push('دسته انتخاب نشده است');
    return issues;
  };

  const handleCatPublish = async () => {
    // Collapse task — if any active item has issues, open + scroll to the first.
    const firstProblem = catDraft.items.find((i) => catItemIssues(i).length > 0);
    if (firstProblem) {
      openAndScrollTo(firstProblem.id);
      pushToast(
        `خطا در دسته: ${catItemIssues(firstProblem).join('، ')}`,
        'error'
      );
      return;
    }
    setCatPublishing(true);
    try {
      await publishContentHomeCategories(catDraftToPayload(catDraft));
      pushToast('دسته‌بندی با موفقیت منتشر شد', 'success');
      setCatStatus('published');
      setCatBaseline(catDraft);
    } catch (e: any) {
      pushToast(e?.message || 'خطا در انتشار دسته‌بندی', 'error');
    } finally {
      setCatPublishing(false);
    }
  };

  const catActiveItems = catDraft.items.filter((s) => s.isActive !== false);
  const catCanPublish = catActiveItems.length > 0;

  return (
    <div dir="rtl">
      <PageHeader title="مدیریت محتوای صفحهٔ اصلی" subtitle="بخش‌های صفحهٔ اصلی را جداگانه ویرایش کنید — تغییرات هر بخش تنها پس از «انتشار» روی سایت نمایش داده می‌شود.">
        <div className="flex items-center gap-2">
          {status === 'published' && publishAt ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700">
              <CheckCircle2 size={13} /> منتشرشده در {publishAt}
            </span>
          ) : (
            <span className={cn('px-3 py-1 rounded-full text-xs font-semibold', status === 'published' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700')}>
              {status === 'published' ? 'منتشرشده' : 'پیش‌نویس'}
            </span>
          )}
        </div>
      </PageHeader>

      <ToastViewport toasts={toasts} />

      {loading ? (
        <div className="flex items-center justify-center py-24 text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin ml-2" /> در حال بارگذاری...
        </div>
      ) : (
        <div className="max-w-4xl pb-40">
          {/* گام 9-1 — کنترل سراسری بخش‌ها: باز/بستن همه بالای صفحه */}
          <div className="flex items-center justify-between gap-2 mb-3">
            <p className="text-xs text-slate-400 hidden sm:block">بخش‌ها در بارگذاری اولیه بسته هستند — برای ویرایش باز کنید</p>
            <div className="flex items-center gap-2">
              <button type="button" onClick={openAllSections} className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 text-slate-600 hover:bg-slate-50">بازکردن همه</button>
              <button type="button" onClick={closeAllSections} className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 text-slate-600 hover:bg-slate-50">بستن همه</button>
            </div>
          </div>

          {/* Hero editor root */}
          <div className="bg-white rounded-2xl card-shadow">
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100">
              <button
                type="button"
                onClick={() => setHeroOpen((o) => !o)}
                aria-expanded={heroOpen}
                aria-controls="hero-editor"
                className="flex items-center gap-2 min-w-0 text-left"
              >
                <ChevronDown className={cn('w-4 h-4 text-slate-400 flex-shrink-0 transition-transform duration-200', heroOpen ? '' : '-rotate-90')} />
                <span className="text-sm font-bold text-slate-800">اسلایدر Hero</span>
                <span className="text-xs text-slate-400">{draft.slides.length} اسلاید</span>
                {dirty && <span className="w-2 h-2 rounded-full bg-amber-500 flex-shrink-0" title="تغییر ذخیره‌نشده" />}
                <span className={cn('px-2 py-0.5 rounded-full text-[10px] font-semibold', status === 'published' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500')}>
                  {status === 'published' ? '🟢 منتشرشده' : 'پیش‌نویس'}
                </span>
              </button>
              <button
                type="button"
                onClick={addSlide}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-600 text-xs font-semibold hover:bg-indigo-100"
              >
                <Plus size={14} /> افزودن اسلاید
              </button>
              <div className="flex items-center gap-1 flex-shrink-0">
                <button
                  type="button"
                  onClick={openAllItems}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:text-slate-700 hover:bg-slate-100"
                >
                  بازکردن همه
                </button>
                <button
                  type="button"
                  onClick={closeAllItems}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:text-slate-700 hover:bg-slate-100"
                >
                  بستن همه
                </button>
              </div>
            </div>

            {heroOpen && <div id="hero-editor" className="divide-y divide-slate-100">
              {draft.slides.map((slide, index) => {
                const isOpen = openIds.includes(slide.id);
                const issues = slide.isActive === false ? [] : slideIssues(slide);
                return (
                  <div key={slide.id} ref={(el) => { itemScrollRefs.current[slide.id] = el; }} className="bg-white">
                    {/* Header */}
                    <div className="flex items-center gap-2 px-3 py-2.5">
                      <span className="text-slate-300 flex-shrink-0"><GripVertical size={16} /></span>
                      <span className="w-6 h-6 rounded-md bg-slate-100 text-slate-500 text-xs font-bold flex items-center justify-center flex-shrink-0">{index + 1}</span>

                      <button
                        type="button"
                        onClick={() => toggleOpen(slide.id)}
                        className="flex items-center gap-2 min-w-0 flex-1 text-left"
                        aria-expanded={isOpen}
                      >
                        <div className="w-11 h-8 rounded-md bg-slate-100 flex-shrink-0 overflow-hidden">
                          <MediaThumb url={slide.image?.url} alt={slide.image?.alt} />
                        </div>
                        <span className="text-xs font-semibold text-slate-700 truncate">{slide.image?.alt?.trim() || slide.cta1?.href?.trim() || `اسلاید ${index + 1}`}</span>
                      </button>

                      <span className={cn('px-2 py-0.5 rounded-full text-[10px] font-semibold flex-shrink-0', slide.isActive === false ? 'bg-slate-100 text-slate-400' : 'bg-emerald-100 text-emerald-700')}>
                        {slide.isActive === false ? 'غیرفعال' : 'فعال'}
                      </span>
                      {issues.length > 0 && (
                        <span title={issues.join(', ')} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 text-[10px] font-semibold flex-shrink-0">
                          <AlertCircle size={11} /> {issues.length}
                        </span>
                      )}

                      <div className="flex items-center gap-0.5 flex-shrink-0">
                        <button type="button" onClick={(e) => { e.stopPropagation(); moveSlide(slide.id, -1); }} disabled={index === 0} className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30" title="انتقال به بالا" aria-label="انتقال به بالا">
                          <ArrowUp size={14} />
                        </button>
                        <button type="button" onClick={(e) => { e.stopPropagation(); moveSlide(slide.id, 1); }} disabled={index === draft.slides.length - 1} className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30" title="انتقال به پایین" aria-label="انتقال به پایین">
                          <ArrowDown size={14} />
                        </button>
                        <button type="button" onClick={(e) => { e.stopPropagation(); duplicateSlide(slide.id); }} className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100" title="تکرار اسلاید" aria-label="تکرار اسلاید">
                          <Copy size={14} />
                        </button>
                        <button type="button" onClick={(e) => { e.stopPropagation(); if (draft.slides.length <= 1) { pushToast('حداقل یک اسلاید باید باقی بماند', 'error'); return; } setConfirm({ type: 'delete', section: 'hero', slideId: slide.id }); }} className="p-1.5 rounded-md text-rose-400 hover:text-rose-600 hover:bg-rose-50" title="حذف اسلاید" aria-label="حذف اسلاید">
                          <Trash2 size={14} />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleOpen(slide.id)}
                        className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 flex-shrink-0"
                        aria-label={isOpen ? 'بستن' : 'بازکردن'}
                      >
                        {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                      </button>
                    </div>

                    {isOpen && (
                      <div className="px-5 pb-5 space-y-4">
                        <SlidePreview
                          slide={slide}
                          mode={previewMode[slide.id] || 'desktop'}
                          onMode={(m) => setPreviewMode((prev) => ({ ...prev, [slide.id]: m }))}
                        />

                        {/* ── لینک تصویر — G12: کل تصویر اسلاید کلیک‌پذیر است ── */}
                        <div>
                          <h4 className="text-xs font-bold text-slate-500 mb-2">لینک تصویر</h4>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="sm:col-span-2">
                              <label className="block text-xs font-medium text-slate-600 mb-1">لینک تصویر (href)</label>
                              <input
                                ref={(el) => { hrefRefs.current[slide.id] = el; }}
                                className={inpLtr(!isSafeHref(slide.cta1?.href))}
                                value={slide.cta1?.href || ''}
                                onChange={(e) => updateSlide(slide.id, { cta1: { label: slide.cta1?.label || '', href: e.target.value, newTab: !!slide.cta1?.newTab } })}
                                placeholder="/categories/kitchen"
                                dir="ltr"
                              />
                              <p className="mt-1 text-[11px] text-slate-400">با کلیک روی کل تصویر اسلاید، کاربر به این آدرس منتقل می‌شود.</p>
                            </div>
                            <div className="sm:col-span-2">
                              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                                <input
                                  type="checkbox"
                                  checked={!!slide.cta1?.newTab}
                                  onChange={(e) => updateSlide(slide.id, { cta1: { label: slide.cta1?.label || '', href: slide.cta1?.href || '', newTab: e.target.checked } })}
                                />
                                باز شدن در تب جدید
                              </label>
                            </div>
                          </div>
                        </div>

                        {/* ── رسانه ── */}
                        <div>
                          <h4 className="text-xs font-bold text-slate-500 mb-2">رسانه</h4>
                          <MediaField
                            label="تصویر دسکتاپ"
                            required
                            compact
                            specKey="hero-desktop"
                            value={slide.image?.url || ''}
                            onChange={(url) => updateImage(slide.id, { url })}
                            recommendedSize="دسکتاپ (نسبت واقعی ۱۴۴۰:۳۸۰ ≈ 72:19) · موبایل (نسبت واقعی ۳۹۰:۲۶۰ ≈ 3:2) — از media-specs خوانده می‌شود"
                            altValue={slide.image?.alt || ''}
                            onAltChange={(alt) => updateImage(slide.id, { alt })}
                          />
                          <div className="mt-3">
                            <MobileMediaSection
                              value={slide.image?.mobileUrl || ''}
                              onChange={(mobileUrl) => updateImage(slide.id, { mobileUrl })}
                            />
                          </div>
                        </div>

                        {/* ── تنظیمات ── */}
                        <div>
                          <h4 className="text-xs font-bold text-slate-500 mb-2">تنظیمات</h4>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={slide.isActive !== false}
                            onClick={() => updateSlide(slide.id, { isActive: slide.isActive === false })}
                            className="inline-flex items-center gap-2 text-xs font-medium text-slate-700"
                          >
                            <span className={cn('w-9 h-5 rounded-full relative transition-colors', slide.isActive === false ? 'bg-slate-300' : 'bg-emerald-500')}>
                              <span className={cn('absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all', slide.isActive === false ? 'right-0.5' : 'right-[18px]')} />
                            </span>
                            {slide.isActive === false ? 'اسلاید غیرفعال است' : 'اسلاید فعال است'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            }
            {heroOpen && draft.slides.length === 0 && (
              <div className="p-8 text-center">
                <p className="text-sm text-slate-400 mb-3">هیچ اسلایدی نیست</p>
                <button type="button" onClick={addSlide} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700">
                  <Plus size={15} /> افزودن اسلاید
                </button>
              </div>
            )}

            {/* نوار اختصاصی اسلایدر Hero — فقط همین بخش را منتشر می‌کند */}
            {heroOpen && (
              <div className="flex items-center justify-between gap-2 px-5 py-3 border-t border-slate-100 bg-slate-50/60 rounded-b-2xl">
                <span className={cn('text-xs font-semibold', dirty ? 'text-amber-700' : 'text-slate-400')}>
                  {dirty ? '● تغییرات ذخیره‌نشده' : (status === 'published' ? 'منتشرشده ✓' : 'پیش‌نویس')}
                </span>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={handleSave} disabled={!dirty || saving || publishing} className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-40">
                    {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />} ذخیرهٔ پیش‌نویس
                  </button>
                  <button
                    type="button"
                    onClick={() => canPublish && setConfirm({ type: 'publish', section: 'hero' })}
                    disabled={!canPublish || saving || publishing}
                    title={!canPublish ? 'حداقل یک اسلاید فعالِ بدون خطا لازم است' : 'فقط اسلایدر Hero منتشر می‌شود'}
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#f47b20] text-white text-xs font-bold hover:bg-[#e06a10] disabled:opacity-50"
                  >
                    {publishing ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />} انتشار اسلایدر
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* ── دسته‌بندی محصولات (S3, گام 8) ── */}
          <div className="mt-5 bg-white rounded-2xl card-shadow">
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100">
              <button
                type="button"
                onClick={() => setCatOpen((o) => !o)}
                aria-expanded={catOpen}
                aria-controls="categories-editor"
                className="flex items-center gap-2 min-w-0 text-left"
              >
                <ChevronDown className={cn('w-4 h-4 text-slate-400 flex-shrink-0 transition-transform duration-200', catOpen ? '' : '-rotate-90')} />
                <span className="text-sm font-bold text-slate-800">دسته‌بندی محصولات</span>
                <span className="text-xs text-slate-400">{catDraft.items.length} دسته</span>
                {catDirty && <span className="w-2 h-2 rounded-full bg-amber-500 flex-shrink-0" title="تغییر ذخیره‌نشده" />}
                <span className={cn('px-2 py-0.5 rounded-full text-[10px] font-semibold', catStatus === 'published' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500')}>
                  {catStatus === 'published' ? '🟢 منتشرشده' : 'پیش‌نویس'}
                </span>
              </button>
              <button
                type="button"
                onClick={addCatItem}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-600 text-xs font-semibold hover:bg-indigo-100"
              >
                <Plus size={14} /> افزودن دسته
              </button>
              <div className="flex items-center gap-1 flex-shrink-0">
                <button
                  type="button"
                  onClick={openAllItems}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:text-slate-700 hover:bg-slate-100"
                >
                  بازکردن همه
                </button>
                <button
                  type="button"
                  onClick={closeAllItems}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:text-slate-700 hover:bg-slate-100"
                >
                  بستن همه
                </button>
              </div>
            </div>

            {catOpen && (
              <CategoryItemsEditor
                items={catDraft.items}
                options={catOptions}
                openIds={openIds}
                onToggle={toggleOpen}
                scrollRefs={itemScrollRefs}
                dirty={catDirty}
                status={catStatus}
                saving={catSaving}
                publishing={catPublishing}
                canPublish={catCanPublish}
                onUpdateItem={updateCatItem}
                onUpdateImage={updateCatImage}
                onAdd={addCatItem}
                onDuplicate={duplicateCatItem}
                onRemove={(id) => setConfirm({ type: 'delete', section: 'categories', slideId: id })}
                onMove={moveCatItem}
                onSave={handleCatSave}
                onPublish={handleCatPublish}
              />
            )}

            {catOpen && (
              <div className="flex items-center justify-between gap-2 px-5 py-3 border-t border-slate-100 bg-slate-50/60 rounded-b-2xl">
                <span className={cn('text-xs font-semibold', catDirty ? 'text-amber-700' : 'text-slate-400')}>
                  {catDirty ? '● تغییرات ذخیره‌نشده' : (catStatus === 'published' ? 'منتشرشده ✓' : 'پیش‌نویس')}
                </span>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={handleCatSave} disabled={!catDirty || catSaving || catPublishing} className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-40">
                    {catSaving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />} ذخیرهٔ پیش‌نویس
                  </button>
                  <button type="button" onClick={() => catCanPublish && setConfirm({ type: 'publish', section: 'categories' })} disabled={!catCanPublish || catSaving || catPublishing} title={!catCanPublish ? 'حداقل یک دستهٔ فعال لازم است' : undefined} className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#f47b20] text-white text-xs font-bold hover:bg-[#e06a10] disabled:opacity-50">
                    {catPublishing ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />} انتشار این بخش
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* ── پیشنهادهای شگفت‌انگیز (S4، قالب بخش قابل‌استفادهٔ مجدد) ── */}
          <AmazingOffersEditor />

          {/* ── بنرهای الهام‌بخش (R7) ── */}
          <InspiringBannersEditor />

          {/* ── پرفروش‌ترین‌های آتیکو (BS10، رتبه‌بندی خودکار از فروش) ── */}
          <BestSellersEditor />

          {/* ── خرید بر اساس فضای خانه (F4/CM-2) — مطابق ترتیب واقعی سایت در آخر فهرست ── */}
          <ShopByRoomEditor />

          {/* ── تازه‌های آتیکو (CM3-4) — جدیدترين محصولات بر اساس created_at ── */}
          <NewArrivalsEditor />

          {/* ── برندها (G45) — خودکار (همهٔ فعال، sort_order) یا دستی (انتخاب و ترتیب) ── */}
          <BrandsEditor />
        </div>
      )}

      {/* Publish confirmation modal — section-aware (hero / categories) */}
      {confirm?.type === 'publish' && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="publish-title">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-xl">
            <h3 id="publish-title" className="text-base font-bold text-slate-800 mb-1">{confirm.section === 'categories' ? 'انتشار دسته‌بندی محصولات' : 'انتشار اسلایدر Hero'}</h3>
            <p className="text-xs text-slate-500 mb-3">{confirm.section === 'categories' ? 'با انتشار، دسته‌بندی صفحهٔ اصلی واقعی به‌روزرسانی می‌شود.' : 'با انتشار، اسلایدر صفحهٔ اصلی واقعی به‌روزرسانی می‌شود.'}</p>
            <ul className="space-y-1.5 text-xs text-slate-700 mb-3">
              {confirm.section === 'categories' ? (
                <>
                  <li className="flex items-center gap-2"><CheckCircle2 size={13} className="text-emerald-500" /> {catActiveItems.length} دستهٔ فعال</li>
                  <li className="flex items-center gap-2"><AlertCircle size={13} className="text-slate-400" /> {catDraft.items.length - catActiveItems.length} دستهٔ غیرفعال</li>
                  <li className="flex items-center gap-2 text-emerald-600"><CheckCircle2 size={13} /> انتشار مستقل از اسلایدر Hero</li>
                </>
              ) : (
                <>
                  <li className="flex items-center gap-2"><CheckCircle2 size={13} className="text-emerald-500" /> {activeSlides.length} اسلاید فعال</li>
                  <li className="flex items-center gap-2"><AlertCircle size={13} className="text-slate-400" /> {inactiveCount} اسلاید غیرفعال</li>
                  {warningCount === 0
                    ? <li className="flex items-center gap-2 text-emerald-600"><CheckCircle2 size={13} /> هیچ خطایی یافت نشد</li>
                    : <li className="flex items-center gap-2 text-rose-600"><AlertCircle size={13} /> {warningCount} مشکل ({criticalIssues.map((c) => c.issues.join('؛ ')).join(' · ')})</li>}
                </>
              )}
            </ul>
            <div className="flex gap-2 justify-end">
              <button type="button" onClick={() => setConfirm(null)} className="px-4 py-2 rounded-xl text-sm font-medium text-slate-500 hover:bg-slate-100">انصراف</button>
              <button
                type="button"
                onClick={() => { confirm.section === 'categories' ? void handleCatPublish() : void handlePublish(); }}
                disabled={confirm.section === 'categories' ? (!catCanPublish || catPublishing) : (!canPublish || publishing)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#f47b20] text-white text-sm font-bold hover:bg-[#e06a10] disabled:opacity-50"
              >
                {(confirm.section === 'categories' ? catPublishing : publishing) ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} {confirm.section === 'categories' ? 'انتشار دسته‌بندی' : 'انتشار اسلایدر'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation modal — section-aware */}
      {confirm?.type === 'delete' && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="del-title">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-xl">
            <h3 id="del-title" className="text-base font-bold text-slate-800 mb-1">{confirm.section === 'categories' ? 'حذف دسته' : 'حذف اسلاید'}</h3>
            <p className="text-xs text-slate-500 mb-3">{confirm.section === 'categories' ? 'این دسته از بخش صفحهٔ اصلی حذف می‌شود. این عمل قابل بازگشت نیست.' : 'این اسلاید حذف می‌شود. این عمل قابل بازگشت نیست.'}</p>
            <div className="flex gap-2 justify-end">
              <button type="button" onClick={() => setConfirm(null)} className="px-4 py-2 rounded-xl text-sm font-medium text-slate-500 hover:bg-slate-100">انصراف</button>
              <button type="button" onClick={() => { if (confirm.slideId) { if (confirm.section === 'categories') removeCatItem(confirm.slideId); else removeSlide(confirm.slideId); } setConfirm(null); }} className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 text-white text-sm font-bold hover:bg-rose-700">
                <Trash2 size={14} /> حذف
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// فیلد تصویر موبایل — جمع‌وجور: وقتی خالی است با «افزودن تصویر موبایل» باز می‌شود.
function MobileMediaSection({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  if (value) {
    return (
      <MediaField label="تصویر موبایل (اختیاری)" compact value={value} onChange={onChange} hint="اگر خالی بماند، تصویر دسکتاپ استفاده می‌شود" />
    );
  }
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-700">
        <Plus size={13} /> افزودن تصویر موبایل
      </button>
    );
  }
  return (
    <MediaField label="تصویر موبایل (اختیاری)" compact value="" onChange={onChange} hint="اگر خالی بماند، تصویر دسکتاپ استفاده می‌شود" />
  );
}
