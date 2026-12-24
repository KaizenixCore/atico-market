import { Metadata } from "next"
import Image from "next/image"
import { notFound } from "next/navigation"
import { Calendar, ChevronLeft, Clock, Home, Newspaper, User } from "lucide-react"

import { buildAlternates } from "@lib/seo"
import { verifyPreviewToken } from "@lib/blog-preview"
import {
  getBlogCategories,
  getBlogPostBySlug,
  getDraftBlogPostForPreview,
  type BlogPost,
} from "@lib/data/blog"
import ContentBlocks from "@modules/pages/components/ContentBlocks"
import type { CmsPageBlock } from "@lib/data/pages"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import { BlogPostCard } from "@modules/blog/components/blog-card"
import {
  ArticleShare,
  ReadingProgress,
  TocAnchorSync,
} from "@modules/blog/components/article-tools"
import { extractToc } from "@modules/blog/lib/toc"
import { formatJalaliDateOnly } from "@lib/date-utils"
import { toPersianDigits } from "@lib/util/fa-num"

type Props = {
  params: Promise<{ countryCode: string; slug: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

const first = (v: string | string[] | undefined): string =>
  Array.isArray(v) ? v[0] || "" : v || ""

type LoadedArticle = {
  post: BlogPost | null
  related: BlogPost[]
  preview: boolean
}

/**
 * Resolve the article for both surfaces:
 *   - public: only published posts (the store API 404s drafts);
 *   - preview: `?preview=1&id=&exp=&sig=` with a valid short-lived HMAC token
 *     renders the CURRENT draft through the admin-API proxy. Invalid/expired
 *     token → null → the page calls notFound().
 */
async function loadArticle(slug: string, searchParams: Record<string, string | string[] | undefined>): Promise<LoadedArticle> {
  const preview = first(searchParams.preview) === "1"

  if (preview) {
    const id = first(searchParams.id)
    const exp = first(searchParams.exp)
    const sig = first(searchParams.sig)
    if (!id || !verifyPreviewToken(id, exp, sig)) {
      return { post: null, related: [], preview: true }
    }
    const draft = await getDraftBlogPostForPreview(id)
    return { post: draft, related: [], preview: true }
  }

  const detail = await getBlogPostBySlug(slug)
  return { post: detail?.post ?? null, related: detail?.related ?? [], preview: false }
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { countryCode, slug } = await params
  const sp = await searchParams
  const { post, preview } = await loadArticle(slug, sp)

  if (!post) {
    return {
      title: "مقاله یافت نشد | آتیکو مارکت",
      robots: { index: false, follow: false },
    }
  }

  const title = (post.seo_title || post.title || "").trim() || post.title
  const fullTitle = /آتیکو\s*مارکت/.test(title) ? title : `${title} | آتیکو مارکت`
  const description = (post.seo_description || post.excerpt || `مقالهٔ ${post.title} در وبلاگ آتیکو مارکت`).slice(0, 300)
  const ogImage = post.og_image || post.cover_image || undefined

  const { canonical, languages } = await buildAlternates(countryCode, `/blog/${post.slug}`)

  return {
    title: fullTitle,
    description,
    // Preview (draft) links are never indexable.
    robots: preview ? { index: false, follow: false } : undefined,
    alternates: preview ? undefined : { canonical, languages },
    openGraph: {
      title: fullTitle,
      description,
      type: "article",
      url: canonical,
      locale: "fa_IR",
      siteName: "آتیکو مارکت",
      publishedTime: post.published_at || undefined,
      authors: post.author_name ? [post.author_name] : undefined,
      tags: post.tags.length > 0 ? post.tags : undefined,
      images: ogImage ? [{ url: ogImage, width: 1200, height: 630, alt: post.cover_alt || post.title }] : undefined,
    },
    twitter: {
      card: ogImage ? "summary_large_image" : "summary",
      title: fullTitle,
      description,
      ...(ogImage ? { images: [ogImage] } : {}),
    },
  }
}

export default async function BlogPostPage(props: Props) {
  const { countryCode, slug } = await props.params
  const sp = await props.searchParams

  const { post, related, preview } = await loadArticle(slug, sp)
  if (!post) notFound()

  const categories = await getBlogCategories()
  const categoryTitle = post.category_id
    ? categories.find((c) => c.id === post.category_id)?.title || null
    : null

  const toc = extractToc(post.content)
  const date = post.published_at ? formatJalaliDateOnly(post.published_at) : null
  const { canonical } = await buildAlternates(countryCode, `/blog/${post.slug}`)

  // JSON-LD: Article + BreadcrumbList (both built from validated DB fields only).
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        headline: post.title,
        description: post.seo_description || post.excerpt || undefined,
        image: post.og_image || post.cover_image || undefined,
        datePublished: post.published_at || undefined,
        dateModified: post.published_at || undefined,
        inLanguage: "fa-IR",
        author: { "@type": post.author_name ? "Person" : "Organization", name: post.author_name || "آتیکو مارکت" },
        publisher: {
          "@type": "Organization",
          name: "آتیکو مارکت",
          url: canonical.replace(/\/blog\/.*$/, ""),
        },
        mainEntityOfPage: { "@type": "WebPage", "@id": canonical },
        ...(post.tags.length > 0 ? { keywords: post.tags.join(", ") } : {}),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "خانه", item: canonical.replace(/\/blog\/.*$/, "") },
          { "@type": "ListItem", position: 2, name: "وبلاگ", item: `${canonical.replace(/\/blog\/.*$/, "")}/blog` },
          { "@type": "ListItem", position: 3, name: post.title, item: canonical },
        ],
      },
    ],
  }

  return (
    <article className="py-4 sm:py-6 content-container" dir="rtl">
      <ReadingProgress />
      <TocAnchorSync />

      {preview && (
        <div
          className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800"
          data-testid="preview-banner"
        >
          حالت پیش‌نمایش پیش‌نویس — این صفحه ایندکس نمی‌شود و برای بازدیدکنندگان عادی در دسترس نیست.
        </div>
      )}

      {/* Breadcrumb */}
      <nav aria-label="مسیر شما" className="flex items-center gap-1 text-xs text-slate-400 mb-3">
        <LocalizedClientLink href="/" className="flex items-center gap-1 hover:text-[#f47b20]">
          <Home className="h-3.5 w-3.5" />
          خانه
        </LocalizedClientLink>
        <span>/</span>
        <LocalizedClientLink href="/blog" className="hover:text-[#f47b20] flex items-center gap-1">
          <Newspaper className="h-3.5 w-3.5" />
          وبلاگ
        </LocalizedClientLink>
        {categoryTitle && (
          <>
            <span>/</span>
            <span className="text-slate-600">{categoryTitle}</span>
          </>
        )}
      </nav>

      <header className="max-w-3xl">
        {categoryTitle && (
          <span className="inline-flex rounded-full bg-[#1a2744]/8 px-2.5 py-0.5 text-[11px] font-medium text-[#1a2744]">
            {categoryTitle}
          </span>
        )}
        <h1 className="mt-2 text-2xl font-extrabold leading-snug text-[#1a2744] sm:text-3xl">
          {post.title}
        </h1>
        {post.excerpt && <p className="mt-2 text-sm leading-6 text-slate-500">{post.excerpt}</p>}

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-400">
          {post.author_name && (
            <span className="flex items-center gap-1">
              <User className="h-3.5 w-3.5" />
              {post.author_name}
            </span>
          )}
          {date && (
            <span className="flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" />
              {date}
            </span>
          )}
          {post.reading_time > 0 && (
            <span className="flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" />
              {toPersianDigits(post.reading_time)} دقیقه مطالعه
            </span>
          )}
        </div>

        {!preview && <div className="mt-4"><ArticleShare title={post.title} /></div>}
      </header>

      {post.cover_image && (
        <div className="relative mt-5 aspect-video w-full max-w-3xl overflow-hidden rounded-2xl bg-[#f2f5f9]">
          <Image
            src={post.cover_image}
            alt={post.cover_alt || post.title}
            fill
            className="object-cover"
            sizes="(max-width: 768px) 100vw, 768px"
            priority
          />
        </div>
      )}

      {/* Mobile TOC — native accordion above the body */}
      {toc.length > 0 && (
        <details className="mt-5 max-w-3xl rounded-2xl border border-slate-100 bg-white lg:hidden">
          <summary className="cursor-pointer px-4 py-3 text-sm font-bold text-slate-800">
            فهرست مطالب
          </summary>
          <ol className="space-y-1.5 px-4 pb-4 text-sm">
            {toc.map((item) => (
              <li key={item.id} className={item.level === 3 ? "pr-4" : ""}>
                <a href={`#${item.id}`} className="text-slate-600 hover:text-[#f47b20]">
                  {item.text}
                </a>
              </li>
            ))}
          </ol>
        </details>
      )}

      {/* Body + aside — the aside column renders ONLY when there is a TOC;
          without headings the content is centered at max-w-3xl (G48-4). */}
      <div
        className={
          toc.length > 0
            ? "mt-6 grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_260px]"
            : "mt-6 block"
        }
      >
        <div className={toc.length > 0 ? "min-w-0 max-w-3xl" : "min-w-0 max-w-3xl mx-auto"}>
          {/* Same whitelisted block renderer as CMS pages — structured data only. */}
          <div id="blog-article-body" className="blog-article-body">
            <ContentBlocks
              blocks={post.content as unknown as CmsPageBlock[]}
              variant="page"
              countryCode={countryCode}
            />
          </div>

          {post.tags.length > 0 && (
            <div className="mt-6 flex flex-wrap items-center gap-2" data-testid="article-tags">
              <span className="text-xs text-slate-400">برچسب‌ها:</span>
              {post.tags.map((tag) => (
                <span key={tag} className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] text-slate-600">
                  {tag}
                </span>
              ))}
            </div>
          )}

          {/* G48-4 — without a TOC the store CTA sits below the tags (full-width,
              aligned with the content) instead of in a sidebar. */}
          {toc.length === 0 && <StoreCtaLink className="mt-6" />}
        </div>

        {/* Desktop aside: rendered ONLY when a TOC exists (G48-4) */}
        {toc.length > 0 && (
          <aside className="hidden lg:block sticky top-[calc(var(--header-h)+16px)] space-y-4" data-testid="article-toc-aside">
            <nav
              aria-label="فهرست مطالب"
              className="rounded-2xl border border-slate-100 bg-white p-4"
              data-testid="article-toc-desktop"
            >
              <p className="mb-2 text-xs font-bold text-slate-800">فهرست مطالب</p>
              <ol className="space-y-1.5 text-[12px]">
                {toc.map((item) => (
                  <li key={item.id} className={item.level === 3 ? "pr-3" : ""}>
                    <a href={`#${item.id}`} className="text-slate-500 hover:text-[#f47b20] leading-5">
                      {item.text}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>

            <StoreCtaLink />
          </aside>
        )}
      </div>

      {/* Related posts */}
      {related.length > 0 && (
        <section className="mt-10" data-testid="related-posts">
          <h2 className="mb-4 text-lg font-bold text-[#1a2744]">مقالات مرتبط</h2>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {related.map((item) => (
              <BlogPostCard
                key={item.id}
                post={item}
                categoryName={
                  item.category_id
                    ? categories.find((c) => c.id === item.category_id)?.title || null
                    : null
                }
              />
            ))}
          </div>
        </section>
      )}

      <script
        type="application/ld+json"
        // Serialized from validated DB fields only — never raw admin HTML.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
    </article>
  )
}
/**
 * G48-4 — the «خرید مطمئن» store CTA, shared by the two placements:
 * in the sticky sidebar when a TOC exists, or full-width below the tags
 * (and before the related posts) when there is no TOC.
 */
function StoreCtaLink({ className = "" }: { className?: string }) {
  return (
    <LocalizedClientLink
      href="/store"
      className={`block rounded-2xl bg-[#1a2744] p-4 text-white hover:bg-[#23335a] transition-colors motion-reduce:transition-none ${className}`}
      data-testid="store-cta-link"
    >
      <p className="text-sm font-bold">خرید مطمئن از آتیکو مارکت</p>
      <p className="mt-1 text-[11px] text-white/70">
        لوازم خانگی و برقی اصل، با ارسال سریع و ضمانت اصالت.
      </p>
      <span className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-[#f47b20]">
        ورود به فروشگاه
        <ChevronLeft className="h-3.5 w-3.5" />
      </span>
    </LocalizedClientLink>
  )
}
