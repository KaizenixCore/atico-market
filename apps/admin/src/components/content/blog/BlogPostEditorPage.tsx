import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import {
  ChevronDown, Loader2, ArrowRight, FileText, Search, Settings2, ExternalLink, AlertCircle,
} from 'lucide-react';
import { getBlogPreviewUrl } from '@/lib/storefront';
import { useToast, ToastViewport } from '@/components/ui/Toast';
import { BlogPostStatusBadge } from './BlogPostStatusBadge';
import { Skeleton } from '@/components/shared/LoadingState';
import { ErrorState } from '@/components/shared/ErrorState';
import { MediaField } from '@/components/shared/MediaField';
import { PageBlocksEditor } from '@/components/content/pages/PageBlocksEditor';
import { parseBlocksText } from '@/components/content/pages/blocks-utils';
import type { TsxCompileStatus } from '@/components/content/pages/ReactTsxEditor';
import {
  getBlogPost,
  createBlogPost,
  updateBlogPost,
  getBlogCategories,
} from '@/lib/medusa-client';
import { generateSlug } from '@/lib/slug-helper';
import { toPersianDigits } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { AdminBlogCategory, BlogPostPayload, BlogPostStatus } from '@/types/blog';
import type { AdminPageBlock } from '@/types/pages';

/**
 * G48 — full-page blog post editor.
 *
 * Deliberately the SAME authoring experience as the Pages editor
 * (PageEditorPage): identical two-column chrome, identical block editor
 * (`PageBlocksEditor` + the same client-side block validation), identical
 * draft-vs-publish semantics (the publish button is the only thing that copies
 * the draft to the live site) and identical MediaField upload pipeline.
 * Blog-specific parts: cover (1200×630 spec), category, tags, featured flag,
 * scheduled publication and an SEO box with a Google result preview.
 */
interface BlogFormDraft {
  title: string
  slug: string
  excerpt: string
  coverImage: string
  coverAlt: string
  categoryId: string
  tagsText: string
  authorName: string
  isFeatured: boolean
  publishAt: string
  status: BlogPostStatus
  seoTitle: string
  seoDescription: string
  ogImage: string
  blocksText: string
}

const SAMPLE_BLOCKS: AdminPageBlock[] = [
  { id: 'b1', type: 'rich_text', data: { text: 'متن مقاله را اینجا بنویسید...' } },
];

function defaultForm(): BlogFormDraft {
  return {
    title: '',
    slug: '',
    excerpt: '',
    coverImage: '',
    coverAlt: '',
    categoryId: '',
    tagsText: '',
    authorName: '',
    isFeatured: false,
    publishAt: '',
    status: 'draft',
    seoTitle: '',
    seoDescription: '',
    ogImage: '',
    blocksText: JSON.stringify(SAMPLE_BLOCKS, null, 2),
  };
}

/** Comma-separated tags (Persian or Latin comma) → trimmed, deduped list. */
function parseTags(value: string): string[] {
  const out: string[] = [];
  for (const raw of value.split(/[,،]/)) {
    const tag = raw.trim();
    if (!tag || out.includes(tag)) continue;
    out.push(tag);
  }
  return out;
}

/** datetime-local value ("2026-09-28T10:30") → ISO string; null when empty. */
function toIsoOrNull(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** ISO string → datetime-local value. */
function toLocalInputValue(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

interface BlogPostEditorPageProps {
  mode: 'create' | 'edit'
}

export function BlogPostEditorPage({ mode }: BlogPostEditorPageProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const routeId = useParams().id;
  const postId = mode === 'edit' ? routeId : undefined;

  const { pushToast, toasts } = useToast();
  const [loading, setLoading] = useState(mode === 'edit');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [form, setForm] = useState<BlogFormDraft>(defaultForm());
  const [slugTouched, setSlugTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [readingTime, setReadingTime] = useState<number | null>(null);
  const [categories, setCategories] = useState<AdminBlogCategory[]>([]);
  const [compileStatus, setCompileStatus] = useState<TsxCompileStatus>({ state: 'idle' });
  const dirtyRef = useRef(false);
  const savingRef = useRef(false);
  const saveRef = useRef<(publish: boolean) => Promise<void>>(async () => {});
  useEffect(() => { saveRef.current = save; });

  /** Load the post (edit mode) + the category list (both modes). */
  const reload = () => {
    if (mode !== 'edit' || !postId) return;
    setLoading(true);
    setLoadError(null);
    getBlogPost(postId)
      .then(({ post }) => {
        setForm({
          title: post.title ?? '',
          slug: post.slug ?? '',
          excerpt: post.excerpt ?? '',
          coverImage: post.cover_image ?? '',
          coverAlt: post.cover_alt ?? '',
          categoryId: post.category_id ?? '',
          tagsText: (post.tags || []).join('، '),
          authorName: post.author_name ?? '',
          isFeatured: post.is_featured ?? false,
          publishAt: toLocalInputValue(post.status === 'published' ? post.published_at : null),
          status: post.status || 'draft',
          seoTitle: post.seo_title ?? '',
          seoDescription: post.seo_description ?? '',
          ogImage: post.og_image ?? '',
          blocksText: JSON.stringify(post.content ?? [], null, 2),
        });
        setReadingTime(typeof post.reading_time === 'number' ? post.reading_time : null);
        setSlugTouched(true);
        setDirty(false);
        setLoading(false);
      })
      .catch((err) => {
        setLoadError(err instanceof Error ? err.message : 'خطا در بارگذاری پست');
        setLoading(false);
      });
  };

  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, postId]);

  useEffect(() => {
    getBlogCategories()
      .then((res) => setCategories(res.categories || []))
      .catch(() => setCategories([]));
  }, []);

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

  /** Live validation of the blocks JSON (instant, no round-trip). */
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
      pushToast('عنوان پست الزامی است', 'error');
      return;
    }
    let blocks: AdminPageBlock[];
    try {
      blocks = parseBlocksText(form.blocksText);
    } catch (e) {
      pushToast(e instanceof Error ? e.message : 'محتوای پست نامعتبر است', 'error');
      return;
    }
    const slug = form.slug.trim() || generateSlug(title);
    if (!slug) {
      pushToast('slug الزامی است', 'error');
      return;
    }

    const payload: BlogPostPayload = {
      title,
      slug,
      excerpt: form.excerpt.trim() || null,
      content: blocks,
      coverImage: form.coverImage || null,
      coverAlt: form.coverAlt.trim() || null,
      categoryId: form.categoryId || null,
      tags: parseTags(form.tagsText),
      authorName: form.authorName.trim() || null,
      isFeatured: form.isFeatured,
      seoTitle: form.seoTitle.trim() || null,
      seoDescription: form.seoDescription.trim() || null,
      ogImage: form.ogImage || null,
      status: publish ? 'published' : form.status,
      publish,
      // Scheduling only makes sense together with a publish.
      publishAt: publish ? toIsoOrNull(form.publishAt) : null,
    };

    savingRef.current = true;
    setSaving(true);

    let createdId: string | null = null;

    try {
      const { post } =
        mode === 'create'
          ? await createBlogPost(payload)
          : await updateBlogPost(postId as string, payload);

      setLastSavedAt(new Date().toISOString());
      dirtyRef.current = false;
      setDirty(false);
      setCompileStatus({ state: 'ok' });
      if (typeof post.reading_time === 'number') setReadingTime(post.reading_time);
      pushToast(publish ? 'پست منتشر شد و در سایت زنده شد' : 'پیش‌نویس ذخیره شد', 'success');
      if (mode === 'create') createdId = post.id;
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'خطا در ذخیره‌کردن پست', 'error');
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
      savingRef.current = false;
      setSaving(false);
    }

    if (createdId) {
      navigate(`/content/blog/${createdId}/edit${location.search}`, { replace: true });
    }
  };

  /** Leave the editor — preserves the list query so the list keeps its place. */
  const cancel = () => {
    if (savingRef.current) return;
    if (dirtyRef.current && !window.confirm('تغییرات ذخیره‌نشده دارید. خارج شوید؟')) return;
    navigate(`/content/blog${location.search}`);
  };

  const previewUrl = form.slug ? getBlogPreviewUrl(postId || '', form.slug) : '';

  return (
    <div className="min-h-screen bg-[#f8f5ef]" dir="rtl" data-testid="blog-post-editor-page">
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
                  {mode === 'create' ? 'ایجاد پست جدید' : 'ویرایش پست'}
                </h1>
                <p className="text-xs text-slate-400 font-mono dir-ltr text-left truncate">
                  blog/{form.slug || '...'}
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
              <BlogPostStatusBadge status={form.status} />
              {mode === 'edit' && form.slug && postId && (
                <button
                  onClick={() =>
                    window.open(
                      getBlogPreviewUrl(postId, form.slug),
                      '_blank',
                      'noopener,noreferrer'
                    )
                  }
                  data-testid="blog-preview-button"
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:border-indigo-300 hover:text-indigo-700 rounded-xl transition-colors"
                  title={`پیش‌نمایش (پیش‌نویس یا منتشرشده) — /blog/${form.slug}`}
                >
                  <ExternalLink className="w-4 h-4" />
                  پیش‌نمایش
                </button>
              )}
              <button
                onClick={() => save(false)}
                data-testid="blog-save-draft"
                disabled={saving || loading || !!loadError}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors disabled:opacity-50"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                ذخیره پیش‌نویس
              </button>
              <button
                onClick={() => save(true)}
                data-testid="blog-publish"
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
<div className="px-4 sm:px-6 py-6">
        <div className="mx-auto max-w-6xl grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-6 items-start">
          {/* Main column — محتوا */}
          <div className="min-w-0">
            <CollapsibleCard id="content" title="محتوا" icon={<FileText className="w-4 h-4" />} defaultOpen>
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
                  <Field label="عنوان پست" htmlFor="blog-title">
                    <input
                      id="blog-title"
                      value={form.title}
                      onChange={(e) => handleTitle(e.target.value)}
                      placeholder="مثلاً: راهنمای انتخاب یخچال مناسب برای خانواده"
                      className={inputCls(false)}
                    />
                  </Field>

                  <Field
                    label="Slug (نشانی اینترنتی)"
                    hint="از روی عنوان به‌صورت خودکار ساخته می‌شود؛ می‌توانید دستی تغییرش دهید."
                    htmlFor="blog-slug"
                  >
                    <input
                      id="blog-slug"
                      value={form.slug}
                      onChange={(e) => {
                        setForm((f) => ({ ...f, slug: e.target.value }));
                        setSlugTouched(true);
                        markDirty();
                      }}
                      placeholder="buying-guide-fridge"
                      dir="ltr"
                      className={cn(inputCls(false), 'font-mono text-left placeholder:text-right')}
                    />
                  </Field>

                  <Field
                    label="خلاصه (excerpt)"
                    hint="در کارت‌های آرشیو و متای پیش‌فرض استفاده می‌شود"
                    htmlFor="blog-excerpt"
                  >
                    <textarea
                      id="blog-excerpt"
                      rows={3}
                      value={form.excerpt}
                      onChange={(e) => {
                        setForm((f) => ({ ...f, excerpt: e.target.value }));
                        markDirty();
                      }}
                      className={cn(inputCls(false), 'resize-none')}
                    />
                  </Field>

                  <MediaField
                    label="تصویر کاور"
                    value={form.coverImage}
                    onChange={(url) => {
                      setForm((f) => ({ ...f, coverImage: url }));
                      markDirty();
                    }}
                    specKey="blog-cover"
                    previewFit="cover"
                    altValue={form.coverAlt}
                    onAltChange={(v) => {
                      setForm((f) => ({ ...f, coverAlt: v }));
                      markDirty();
                    }}
                  />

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
                    onChange={(next) => {
                      setForm((f) => ({ ...f, blocksText: next }));
                      markDirty();
                      setCompileStatus({ state: 'idle' });
                    }}
                  />
                </div>
              )}
            </CollapsibleCard>
          </div>
{/* Sidebar — انتشار / SEO */}
          <div className="min-w-0 space-y-6">
            <CollapsibleCard id="publish" title="انتشار" icon={<Settings2 className="w-4 h-4" />} defaultOpen>
              <div className="space-y-4">
                {readingTime !== null && (
                  <div className="rounded-xl bg-slate-50 border border-slate-100 px-4 py-3 flex items-center gap-2">
                    <span className="text-xs text-slate-600">زمان مطالعه (محاسبهٔ خودکار):</span>
                    <span className="text-xs font-bold text-slate-800">{toPersianDigits(readingTime)} دقیقه</span>
                  </div>
                )}

                <Field label="وضعیت" hint="انتشار واقعی از طریق دکمهٔ «انتشار» انجام می‌شود" htmlFor="blog-status">
                  <select
                    id="blog-status"
                    value={form.status}
                    onChange={(e) => {
                      setForm((f) => ({ ...f, status: e.target.value as BlogPostStatus }));
                      markDirty();
                    }}
                    className={cn(inputCls(false), 'cursor-pointer')}
                  >
                    <option value="draft">پیش‌نویس</option>
                    <option value="published">منتشر شده</option>
                    <option value="unpublished">غیرفعال (آرشیو)</option>
                  </select>
                </Field>

                <Field label="دسته" htmlFor="blog-category">
                  <select
                    id="blog-category"
                    value={form.categoryId}
                    onChange={(e) => {
                      setForm((f) => ({ ...f, categoryId: e.target.value }));
                      markDirty();
                    }}
                    className={cn(inputCls(false), 'cursor-pointer')}
                  >
                    <option value="">بدون دسته</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.title}</option>
                    ))}
                  </select>
                </Field>

                <Field label="تگ‌ها" hint="با ویرگول یا «،» جدا کنید" htmlFor="blog-tags">
                  <input
                    id="blog-tags"
                    value={form.tagsText}
                    onChange={(e) => {
                      setForm((f) => ({ ...f, tagsText: e.target.value }));
                      markDirty();
                    }}
                    placeholder="راهنمای خرید، لوازم خانگی"
                    className={inputCls(false)}
                  />
                </Field>

                <Field label="نام نویسنده" htmlFor="blog-author">
                  <input
                    id="blog-author"
                    value={form.authorName}
                    onChange={(e) => {
                      setForm((f) => ({ ...f, authorName: e.target.value }));
                      markDirty();
                    }}
                    placeholder="تیم آتیکو"
                    className={inputCls(false)}
                  />
                </Field>

                <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3">
                  <div>
                    <p className="text-sm font-medium text-slate-700">پست ویژه</p>
                    <p className="text-xs text-slate-400 mt-0.5">در هیرو آرشیو و کارت‌های صفحهٔ اصلی اولویت می‌گیرد</p>
                  </div>
                  <Toggle checked={form.isFeatured} onChange={(v) => {
                    setForm((f) => ({ ...f, isFeatured: v }));
                    markDirty();
                  }} />
                </div>

                <Field
                  label="زمان‌بندی انتشار"
                  hint="خالی = در لحظهٔ انتشار، همین حالا زنده می‌شود"
                  htmlFor="blog-publish-at"
                >
                  <input
                    id="blog-publish-at"
                    type="datetime-local"
                    value={form.publishAt}
                    onChange={(e) => {
                      setForm((f) => ({ ...f, publishAt: e.target.value }));
                      markDirty();
                    }}
                    className={cn(inputCls(false), 'cursor-pointer')}
                  />
                </Field>
              </div>
            </CollapsibleCard>
<CollapsibleCard id="seo" title="SEO" icon={<Search className="w-4 h-4" />} defaultOpen>
              <div className="space-y-4">
                <SeoField
                  label="متا تایتل"
                  value={form.seoTitle}
                  max={60}
                  onChange={(v) => {
                    setForm((f) => ({ ...f, seoTitle: v }));
                    markDirty();
                  }}
                />
                <SeoField
                  label="متا دسکریپشن"
                  value={form.seoDescription}
                  max={160}
                  textarea
                  onChange={(v) => {
                    setForm((f) => ({ ...f, seoDescription: v }));
                    markDirty();
                  }}
                />
                <MediaField
                  label="OG تصویر (featured)"
                  value={form.ogImage}
                  onChange={(url) => {
                    setForm((f) => ({ ...f, ogImage: url }));
                    markDirty();
                  }}
                  specKey="og-image"
                />

                <div className="border-t border-slate-100 pt-2">
                  <p className="text-xs font-bold text-slate-600 mb-2">پیش‌نمایش گوگل</p>
                  <GooglePreview
                    title={(form.seoTitle.trim() || form.title) || 'عنوان پست'}
                    url={`aticomarket.com/ir/blog/${form.slug || '...'}`}
                    description={(form.seoDescription.trim() || form.excerpt.trim()) || 'خلاصهٔ این مقاله...'}
                  />
                </div>
              </div>
            </CollapsibleCard>
          </div>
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

/**
 * G48 — Google SERP preview for the SEO box. Live from the form state, so the
 * editor sees exactly what a search result would look like.
 */
function GooglePreview({
  title,
  url,
  description,
}: {
  title: string;
  url: string;
  description: string;
}) {
  const shownTitle = title.trim() || 'عنوان';
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <div className="flex items-center gap-2">
        <span className="w-6 h-6 rounded-full bg-indigo-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
          آ
        </span>
        <div className="min-w-0">
          <p className="text-xs text-slate-700 truncate">آتیکو مارکت</p>
          <p className="text-[11px] text-emerald-700 dir-ltr truncate">{url}</p>
        </div>
      </div>
      <p className="text-indigo-700 text-base leading-snug truncate mt-1.5">{shownTitle}</p>
      <p className="text-xs text-slate-500 line-clamp-2 mt-0.5">{description}</p>
    </div>
  );
}
