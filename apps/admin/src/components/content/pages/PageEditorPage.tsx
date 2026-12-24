import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import {
  ChevronDown, Loader2, ArrowRight, AlertCircle, Plus, CheckCircle2, FileText, Search, Layout, Settings2, ExternalLink,
} from 'lucide-react';
import { getPageUrl } from '@/lib/storefront';
import { useToast, ToastViewport } from '@/components/ui/Toast';
import { PageStatusBadge } from './PageStatusBadge';
import { Skeleton } from '@/components/shared/LoadingState';
import { ErrorState } from '@/components/shared/ErrorState';
import {
  getContentPage,
  createContentPage,
  updateContentPage,
} from '@/lib/medusa-client';
import { generateSlug } from '@/lib/slug-helper';
import { toPersianDigits } from '@/lib/format';
import { cn } from '@/lib/utils';
import { MediaField } from '@/components/shared/MediaField';
import { PageBlocksEditor } from './PageBlocksEditor';
import type { TsxCompileStatus } from './ReactTsxEditor';
import { parseBlocksText } from './blocks-utils';
import type { AdminPage, AdminPageBlock, PagePayload, PageStatus } from '@/types/pages';

interface PageFormDraft {
  title: string
  slug: string
  status: PageStatus
  showHeader: boolean
  showFooter: boolean
  seo: {
    metaTitle: string
    metaDescription: string
    ogTitle: string
    ogDescription: string
    ogImage: string
    canonicalUrl: string
    noIndex: boolean
    jsonLdSchemaType: string
  }
  blocksText: string
}

const SAMPLE_BLOCKS: AdminPageBlock[] = [
  { id: 'b1', type: 'rich_text', data: { text: 'متن برگه را اینجا بنویسید...' } },
];

function defaultForm(): PageFormDraft {
  return {
    title: '',
    slug: '',
    status: 'draft',
    showHeader: true,
    showFooter: true,
    seo: {
      metaTitle: '',
      metaDescription: '',
      ogTitle: '',
      ogDescription: '',
      ogImage: '',
      canonicalUrl: '',
      noIndex: false,
      jsonLdSchemaType: '',
    },
    blocksText: JSON.stringify(SAMPLE_BLOCKS, null, 2),
  };
}

interface PageEditorPageProps {
  mode: 'create' | 'edit';
}

/**
 * Full-page page editor (routes /content/pages/new and /content/pages/:id/edit).
 * The form logic (load / save draft / publish / autosave / dirty-guard) is the
 * same logic that lived in the old slide-over drawer — only the chrome changed
 * from an overlay to a full-width two-column layout.
 */
export function PageEditorPage({ mode }: PageEditorPageProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const routeId = useParams().id;
  const pageId = mode === 'edit' ? routeId : undefined;

  const { pushToast, toasts } = useToast();
  const [loading, setLoading] = useState(mode === 'edit');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [form, setForm] = useState<PageFormDraft>(defaultForm());
  const [slugTouched, setSlugTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  // Gate 3A / G4 — last server-side compile outcome (400 → error with line/col).
  const [compileStatus, setCompileStatus] = useState<TsxCompileStatus>({ state: 'idle' });
const dirtyRef = useRef(false);
  const savingRef = useRef(false);
  const saveRef = useRef<(publish: boolean) => Promise<void>>(async () => {});
  useEffect(() => { saveRef.current = save; });

  /** Load an existing page (edit mode) — skeleton while in flight. */
  const reload = () => {
    if (mode !== 'edit' || !pageId) return;
    setLoading(true);
    setLoadError(null);
    getContentPage(pageId)
      .then(({ page }) => {
        setForm({
          title: page.title ?? '',
          slug: page.slug ?? '',
          status: page.status || 'draft',
          showHeader: page.show_header ?? true,
          showFooter: page.show_footer ?? true,
          seo: {
            metaTitle: page.seo?.metaTitle ?? '',
            metaDescription: page.seo?.metaDescription ?? '',
            ogTitle: page.seo?.ogTitle ?? '',
            ogDescription: page.seo?.ogDescription ?? '',
            ogImage: page.seo?.ogImage ?? '',
            canonicalUrl: page.seo?.canonicalUrl ?? '',
            noIndex: page.seo?.noIndex ?? false,
            jsonLdSchemaType: page.seo?.jsonLdSchemaType ?? '',
          },
          blocksText: JSON.stringify(page.draft_data ?? [], null, 2),
        });
        setSlugTouched(true);
        setDirty(false);
        setLoading(false);
      })
      .catch((err) => {
        setLoadError(err instanceof Error ? err.message : 'خطا در بارگذاری برگه');
        setLoading(false);
      });
  };

  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, pageId]);

  // Block browser/tab close while there are unsaved changes.
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, []);

  // Autosave draft every 30s while dirty (edit mode only — never publishes).
  useEffect(() => {
    if (mode !== 'edit') return;
    const timer = setInterval(() => {
      if (dirtyRef.current && !savingRef.current) {
        void saveRef.current(false);
      }
    }, 30_000);
    return () => clearInterval(timer);
  }, [mode]);

  const markDirty = () => { dirtyRef.current = true; setDirty(true); };

  const handleTitle = (value: string) => {
    setForm((f) => {
      const next = { ...f, title: value };
      if (!slugTouched) next.slug = generateSlug(value);
      return next;
    });
    markDirty();
  };

  const setSeoField = (key: keyof PageFormDraft['seo'], value: string | boolean) => {
    setForm((f) => ({ ...f, seo: { ...f.seo, [key]: value } }));
    markDirty();
  };

  /** Live validation of the blocks textarea (instant, no round-trip). */
  const blocksError = useMemo(() => {
    try {
      parseBlocksText(form.blocksText);
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : 'قالب بلاک‌ها نامعتبر است';
    }
  }, [form.blocksText]);

  const save = async (publish: boolean) => {
    if (savingRef.current) return;
    const title = form.title.trim();
    if (!title) {
      pushToast('عنوان برگه الزامی است', 'error');
      return;
    }
    let blocks: AdminPageBlock[];
    try {
      blocks = parseBlocksText(form.blocksText);
    } catch (e) {
      pushToast(e instanceof Error ? e.message : 'محتوای برگه نامعتبر است', 'error');
      return;
    }
    const slug = form.slug.trim() || generateSlug(title);
    if (!slug) {
      pushToast('slug الزامی است', 'error');
      return;
    }

    const payload: PagePayload = {
      title,
      slug,
      status: publish ? 'published' : form.status,
      draft: blocks,
      showHeader: form.showHeader,
      showFooter: form.showFooter,
      seo: { ...form.seo },
      publish,
    };

    savingRef.current = true;
    setSaving(true);

    let createdId: string | null = null;

    try {
      const { page } =
        mode === 'create'
          ? await createContentPage(payload)
          : await updateContentPage(pageId as string, payload);

      // Success-only logic — never moved into `finally`.
      setLastSavedAt(new Date().toISOString());
      dirtyRef.current = false;
      setDirty(false);
      // Gate 3A / G4 — a successful save means the server compile succeeded too.
      setCompileStatus({ state: 'ok' });
      pushToast(publish ? 'برگه منتشر شد و در سایت زنده شد' : 'پیش‌نویس ذخیره شد', 'success');
      if (mode === 'create') createdId = page.id;
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'خطا در ذخیره‌کردن برگه', 'error');
      // Gate 3A / G4 — surface the backend compile diagnostics UNDER the TSX
      // editor (the 400 body carries { message, compileError: { line, column } }).
      const ce = (err as any)?.compileError;
      if (ce && typeof ce === 'object') {
        setCompileStatus({
          state: 'error',
          message: err instanceof Error ? err.message : 'خطای کامپایل',
          line: typeof ce.line === 'number' ? ce.line : null,
          column: typeof ce.column === 'number' ? ce.column : null,
        });
      } else {
        setCompileStatus({ state: 'idle' });
      }
    } finally {
      // The ONLY mutations here: release the in-flight flags so the spinner
      // clears on success, on error, and on network failure alike.
      savingRef.current = false;
      setSaving(false);
    }

    // Navigation happens only after state has fully settled (never inside try).
    if (createdId) {
      navigate(`/content/pages/${createdId}/edit${location.search}`, { replace: true });
    }
  };

  /** Leave the editor — preserves the list query so the list keeps its place. */
  const cancel = () => {
    if (savingRef.current) return;
    if (dirtyRef.current && !window.confirm('تغییرات ذخیره‌نشده دارید. خارج شوید؟')) return;
    navigate(`/content/pages${location.search}`);
  };

  return (
    <div className="min-h-screen bg-[#f8f5ef]" dir="rtl" data-testid="page-editor-page">
      <div className="sticky top-0 z-30 bg-white border-b border-slate-200 shadow-sm">
        <div className="px-4 sm:px-6 py-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={cancel}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-xl transition-colors disabled:opacity-50"
              >
                <ArrowRight className="w-4 h-4" />
                انصراف
              </button>
              <div className="min-w-0 border-r border-slate-200 pr-3">
                <h1 className="text-base font-bold text-slate-900 truncate">
                  {mode === 'create' ? 'ایجاد برگه جدید' : 'ویرایش برگه'}
                </h1>
                <p className="text-xs text-slate-400 font-mono dir-ltr text-left truncate">
                  /{form.slug || '...'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs text-slate-400 hidden md:block">
                {saving
                  ? 'در حال ذخیره...'
                  : dirty
                    ? 'تغییرات ذخیره‌نشده'
                    : lastSavedAt
                      ? `ذخیره شد — ${new Date(lastSavedAt).toLocaleTimeString('fa-IR')}`
                      : ''}
              </span>
              <PageStatusBadge status={form.status} />
              {mode === 'edit' && form.status === 'published' && form.slug && (
                <button
                  onClick={() => window.open(getPageUrl(form.slug), '_blank', 'noopener,noreferrer')}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:border-indigo-300 hover:text-indigo-700 rounded-xl transition-colors"
                  title={`مشاهده در سایت — /${form.slug}`}
                >
                  <ExternalLink className="w-4 h-4" />
                  مشاهده صفحه
                </button>
              )}
              <button
                onClick={() => save(false)}
                disabled={saving || loading || !!loadError}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors disabled:opacity-50"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                ذخیره پیش‌نویس
              </button>
              <button
                onClick={() => save(true)}
                disabled={saving || loading || !!loadError || !!blocksError}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors disabled:opacity-50"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                انتشار
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ─── Body: two columns on lg+ (content right/wide, settings left/narrow) ─── */}
      <div className="px-4 sm:px-6 py-6">
        <div className="mx-auto max-w-6xl grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-6 items-start">
          {/* Main column — محتوا */}
          <div className="min-w-0"><CollapsibleCard id="content" title="محتوا" icon={<FileText className="w-4 h-4" />} defaultOpen>
              {loading ? (
                <div className="space-y-4 py-1">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-10 w-full rounded-xl" />
                  <Skeleton className="h-4 w-24 mt-4" />
                  <Skeleton className="h-10 w-full rounded-xl" />
                  <Skeleton className="h-4 w-32 mt-4" />
                  <Skeleton className="h-48 w-full rounded-xl" />
                </div>
              ) : loadError ? (
                <ErrorState message={loadError} onRetry={reload} className="py-4" />
              ) : (
                <div className="space-y-5">
                  <Field label="عنوان برگه" htmlFor="page-title">
                    <input
                      id="page-title"
                      value={form.title}
                      onChange={(e) => handleTitle(e.target.value)}
                      placeholder="مثلاً: قوانین و مقررات"
                      className={inputCls(false)}
                    />
                  </Field>

                  <Field
                    label="Slug (نشانی اینترنتی)"
                    hint="از روی عنوان به‌صورت خودکار ساخته می‌شود؛ می‌توانید دستی تغییرش دهید."
                    htmlFor="page-slug"
                  >
                    <input
                      id="page-slug"
                      value={form.slug}
                      onChange={(e) => {
                        setForm((f) => ({ ...f, slug: e.target.value }));
                        setSlugTouched(true);
                        markDirty();
                      }}
                      placeholder="about-us"
                      dir="ltr"
                      className={cn(inputCls(false), 'font-mono text-left placeholder:text-right')}
                    />
                  </Field>

                  {blocksError && (
                    <div className="flex items-center gap-1.5 text-xs text-rose-600">
                      <AlertCircle className="w-3.5 h-3.5" />
                      {blocksError}
                    </div>
                  )}

                  <PageBlocksEditor
                    blocksText={form.blocksText}
                    loading={loading}
                    compileStatus={compileStatus}
                    onChange={(next) => { setForm((f) => ({ ...f, blocksText: next })); markDirty(); setCompileStatus({ state: 'idle' }); }}
                  />
                </div>
              )}
            </CollapsibleCard></div>
          {/* Sidebar — SEO / چیدمان / تنظیمات */}
          <div className="min-w-0 space-y-6"><CollapsibleCard id="seo" title="SEO" icon={<Search className="w-4 h-4" />} defaultOpen>
              <div className="space-y-4">
                <SeoField
                  label="متا تایتل"
                  value={form.seo.metaTitle}
                  max={60}
                  onChange={(v) => setSeoField('metaTitle', v)}
                />
                <SeoField
                  label="متا دسکریپشن"
                  value={form.seo.metaDescription}
                  max={160}
                  textarea
                  onChange={(v) => setSeoField('metaDescription', v)}
                />
                <SeoField label="OG عنوان" value={form.seo.ogTitle} onChange={(v) => setSeoField('ogTitle', v)} />
                <SeoField label="OG توضیحات" value={form.seo.ogDescription} onChange={(v) => setSeoField('ogDescription', v)} />
                <MediaField
                  label="OG تصویر (featured)"
                  value={form.seo.ogImage}
                  onChange={(url) => setSeoField('ogImage', url)}
                  specKey="og-image"
                />
                <Field label="Canonical URL" hint="خالی = آدرس خود برگه" htmlFor="seo-canonical">
                  <input
                    id="seo-canonical"
                    dir="ltr"
                    value={form.seo.canonicalUrl}
                    onChange={(e) => setSeoField('canonicalUrl', e.target.value)}
                    className={cn(inputCls(false), 'font-mono text-left')}
                  />
                </Field>
                <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3">
                  <div>
                    <p className="text-sm font-medium text-slate-700">Noindex</p>
                    <p className="text-xs text-slate-400 mt-0.5">از ایندکس در موتورهای جستجو جلوگیری شود</p>
                  </div>
                  <Toggle checked={form.seo.noIndex} onChange={(v) => setSeoField('noIndex', v)} />
                </div>
                <Field label="نوع اسکیمای JSON-LD" hint="مثلاً WebPage یا Article" htmlFor="seo-jsonld">
                  <input
                    id="seo-jsonld"
                    dir="ltr"
                    value={form.seo.jsonLdSchemaType}
                    onChange={(e) => setSeoField('jsonLdSchemaType', e.target.value)}
                    className={cn(inputCls(false), 'font-mono text-left')}
                  />
                </Field>
              </div>
            </CollapsibleCard>

            <CollapsibleCard id="layout" title="چیدمان" icon={<Layout className="w-4 h-4" />} defaultOpen>
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3">
                  <div>
                    <p className="text-sm font-medium text-slate-700">نمایش سرصفحه (Header)</p>
                    <p className="text-xs text-slate-400 mt-0.5">هدر فروشگاه دور محتوای این برگه رندر شود؟</p>
                  </div>
                  <Toggle checked={form.showHeader} onChange={(v) => { setForm((f) => ({ ...f, showHeader: v })); markDirty(); }} />
                </div>
                <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3">
                  <div>
                    <p className="text-sm font-medium text-slate-700">نمایش پاورقی (Footer)</p>
                    <p className="text-xs text-slate-400 mt-0.5">فوتر فروشگاه دور محتوای این برگه رندر شود؟</p>
                  </div>
                  <Toggle checked={form.showFooter} onChange={(v) => { setForm((f) => ({ ...f, showFooter: v })); markDirty(); }} />
                </div>
              </div>
            </CollapsibleCard>

            <CollapsibleCard id="settings" title="تنظیمات" icon={<Settings2 className="w-4 h-4" />} defaultOpen>
              <Field
                label="وضعیت"
                hint="انتشار واقعی از طریق دکمهٔ «انتشار» انجام می‌شود"
                htmlFor="page-status"
              >
                <select
                  id="page-status"
                  value={form.status}
                  onChange={(e) => {
                    setForm((f) => ({ ...f, status: e.target.value as PageStatus }));
                    markDirty();
                  }}
                  className={cn(inputCls(false), 'cursor-pointer')}
                >
                  <option value="draft">پیش‌نویس</option>
                  <option value="published">منتشر شده</option>
                  <option value="unpublished">غیرفعال (آرشیو)</option>
                </select>
              </Field>
            </CollapsibleCard></div>
        </div>
      </div>

      <ToastViewport toasts={toasts} />
    </div>
  );
}
const inputCls = (err?: boolean) =>
  cn(
    'w-full px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all',
    err
      ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-500/20'
      : 'border-slate-200 focus:border-indigo-400 focus:ring-indigo-500/20'
  );

function Field({
  label,
  hint,
  htmlFor,
  children,
}: {
  label: string;
  hint?: string;
  htmlFor?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="text-sm font-medium text-slate-700">
        {label}
        {hint && <span className="text-xs font-normal text-slate-400"> ({hint})</span>}
      </label>
      <div className="mt-2">{children}</div>
    </div>
  );
}

function SeoField({
  label,
  value,
  max,
  textarea,
  onChange,
}: {
  label: string;
  value: string;
  max?: number;
  textarea?: boolean;
  onChange: (v: string) => void;
}) {
  const over = max ? value.length > max : false;
  return (
    <Field label={label} hint={max ? `${toPersianDigits(value.length)}/${toPersianDigits(max)} کاراکتر` : undefined}>
      {textarea ? (
        <textarea
          rows={3}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={cn(inputCls(over), 'resize-none')}
        />
      ) : (
        <input value={value} onChange={(e) => onChange(e.target.value)} className={inputCls(over)} />
      )}
    </Field>
  );
}

function Toggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative w-11 h-6 rounded-full transition-colors duration-200 flex-shrink-0',
        checked ? 'bg-emerald-500' : 'bg-slate-300'
      )}
    >
      <span
        className={cn(
          'absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-all duration-200',
          checked ? 'left-0.5' : 'right-0.5'
        )}
      />
    </button>
  );
}

/** Collapsible settings card — RTL-safe chevron (fold = points left). */
function CollapsibleCard({
  id,
  title,
  icon,
  defaultOpen = true,
  children,
}: {
  id: string;
  title: string;
  icon: React.ReactNode;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section
      className="bg-white rounded-2xl border border-slate-100 overflow-hidden"
      data-collapsible={id}
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-3 px-5 py-4 hover:bg-slate-50/60 transition-colors"
      >
        <span className="flex items-center gap-2 text-sm font-bold text-slate-800">
          <span className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
            {icon}
          </span>
          {title}
        </span>
        <ChevronDown
          className={cn('w-4 h-4 text-slate-400 transition-transform duration-200', open ? '' : '-rotate-90')}
        />
      </button>
      {open && <div className="px-5 pb-5">{children}</div>}
    </section>
  );
}
