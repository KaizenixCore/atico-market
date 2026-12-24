import Link from "next/link"
import { ChevronLeft, ChevronRight, Home, Newspaper } from "lucide-react"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import { BlogPostCard } from "@modules/blog/components/blog-card"
import { BlogFilters } from "@modules/blog/components/blog-filters"
import { formatJalaliDateOnly } from "@lib/date-utils"
import { toPersianDigits } from "@lib/util/fa-num"
import { resolveMediaUrl } from "@lib/public-urls"
import type { BlogCategory, BlogPostListItem, BlogPostsPage } from "@lib/data/blog"

export type BlogArchiveArgs = {
  categories: BlogCategory[]
  data: BlogPostsPage
  activeCategory: string
  q: string
  sort: "newest" | "oldest"
  page: number
  /** Category display name when deep-linked from /blog/category/:slug. */
  categoryTitle: string | null
  /** Absolute canonical base (for the rel=prev/next links). */
  absoluteBase: string
}

/** Build an archive URL from a patch over the current filter state. */
function archiveHref(
  patch: Partial<{ category: string | null; q: string | null; sort: string | null; page: string | null }>,
  base: string
): string {
  const sp = new URLSearchParams()
  const set = (k: string, v: string | null | undefined) => {
    if (v) sp.set(k, v)
  }
  set("category", patch.category)
  set("q", patch.q)
  set("sort", patch.sort)
  set("page", patch.page)
  const qs = sp.toString()
  return `${base}${qs ? `?${qs}` : ""}`
}

/**
 * G48 — shared archive view (rendered by /[countryCode]/blog and the
 * /blog/category/[slug] alias). All filters live in the URL; chips/sort/pager
 * are real <a> links (shareable, indexable, no JS), search is a 400ms-debounced
 * client widget. Hero = the featured post on the unfiltered first page.
 */
export function BlogArchiveView({
  categories,
  data,
  activeCategory,
  q,
  sort,
  page,
  categoryTitle,
  absoluteBase,
}: BlogArchiveArgs) {
  const base = "/blog"
  const hasFilters = Boolean(activeCategory || q)

  let items = data.items
  let hero: BlogPostListItem | null = null
  if (!hasFilters && page === 1 && sort === "newest") {
    const idx = items.findIndex((p) => p.is_featured)
    if (idx >= 0) {
      hero = items[idx]
      items = [...items.slice(0, idx), ...items.slice(idx + 1)]
    }
  }

  const categoryName = (id: string | null) =>
    id ? (categories.find((c) => c.id === id)?.title || null) : null

  const pages = Math.max(1, data.pages)

  return (
    <div className="py-4 sm:py-6 content-container" dir="rtl">
      {/* rel=prev/next — React 19 hoists these <link> tags into <head>. */}
      {pages > 1 &&
        (() => {
          const pageQuery = (p: number) =>
            archiveHref(
              {
                category: activeCategory || null,
                q: q || null,
                sort: sort !== "newest" ? sort : null,
                page: p === 1 ? null : String(p),
              },
              ""
            ).replace(/^\?/, "")
          return (
            <>
              {page > 1 && <link rel="prev" href={`${absoluteBase}?${pageQuery(page - 1)}`} />}
              {page < pages && <link rel="next" href={`${absoluteBase}?${pageQuery(page + 1)}`} />}
            </>
          )
        })()}
      {/* Breadcrumb */}
      <nav aria-label="مسیر شما" className="flex items-center gap-1 text-xs text-slate-400 mb-3">
        <LocalizedClientLink href="/" className="flex items-center gap-1 hover:text-[#f47b20]">
          <Home className="h-3.5 w-3.5" />
          خانه
        </LocalizedClientLink>
        <span>/</span>
        <span className="flex items-center gap-1 text-slate-600">
          <Newspaper className="h-3.5 w-3.5" />
          وبلاگ
        </span>
        {categoryTitle && (
          <>
            <span>/</span>
            <span className="text-slate-600">{categoryTitle}</span>
          </>
        )}
      </nav>

      <header className="mb-4">
        <h1 className="text-2xl font-extrabold text-[#1a2744]">
          {categoryTitle ? `وبلاگ — ${categoryTitle}` : "مجله و راهنمای خرید آتیکو"}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {toPersianDigits(data.count)} مقاله
          {hasFilters && " · نتیجهٔ فیلترهای شما"}
        </p>
      </header>

      {/* Sticky filter bar — category chips (horizontal-scroll on mobile) + search + sort */}
      <div className="sticky top-[var(--header-h)] z-40 bg-white/95 border-b border-slate-100 shadow-sm">
        <div className="px-4 py-2.5 flex flex-wrap items-center gap-2">
          <Link
            href={archiveHref({ category: null }, base)}
            aria-current={!activeCategory ? "page" : undefined}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              !activeCategory
                ? "bg-[#1a2744] text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            همه
          </Link>
          <div className="hidden md:block h-6 w-px bg-slate-200" />
          <div className="relative flex-1 overflow-x-auto no-scrollbar">
            <div className="flex items-center gap-2">
              {categories
                .filter((c) => c.post_count > 0)
                .map((c) => (
                  <Link
                    key={c.slug}
                    href={archiveHref({ category: c.slug, page: null }, base)}
                    aria-current={activeCategory === c.slug ? "page" : undefined}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                      activeCategory === c.slug
                        ? "bg-[#1a2744] text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {c.title}
                  </Link>
                ))}
            </div>
          </div>
        </div>
        <div className="px-4 pt-2 pb-2.5">
          <BlogFilters
            initialQ={q}
            initialSort={sort}
            count={data.count}
          />
        </div>
      </div>

      {/* Hero — featured post on the unfiltered first page */}
      {hero && (
        <LocalizedClientLink
          href={`/blog/${hero.slug}`}
          className="group mt-5 block overflow-hidden rounded-2xl bg-[#1a2744] text-white shadow-md hover:shadow-lg transition-shadow motion-reduce:transition-none"
        >
          <div className="flex flex-col sm:flex-row items-stretch">
            {hero.cover_image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={resolveMediaUrl(hero.cover_image)}
                alt={hero.cover_alt || hero.title}
                className="h-52 w-full object-cover sm:h-64 sm:w-[46%]"
                loading="eager"
              />
            ) : null}
            <div className="min-w-0 flex-1 p-5">
              {categoryName(hero.category_id) && (
                <span className="inline-flex rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-medium">
                  {categoryName(hero.category_id)}
                </span>
              )}
              <h2 className="mt-2 text-lg font-extrabold leading-snug group-hover:text-[#f47b20] transition-colors motion-reduce:transition-none line-clamp-3">
                {hero.title}
              </h2>
              {hero.excerpt && (
                <p className="mt-1.5 text-xs leading-5 text-white/75 line-clamp-2">{hero.excerpt}</p>
              )}
              {hero.published_at && (
                <p className="mt-2 text-[10px] text-white/60">
                  {formatJalaliDateOnly(hero.published_at)}
                  {hero.reading_time > 0 && ` · ${toPersianDigits(hero.reading_time)} دقیقه مطالعه`}
                </p>
              )}
            </div>
          </div>
        </LocalizedClientLink>
      )}

      {items.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-slate-100 bg-white p-10 text-center">
          <Newspaper className="h-10 w-10 text-slate-300 mx-auto" />
          <h2 className="mt-3 text-lg font-bold text-slate-800">مقاله‌ای یافت نشد</h2>
          {hasFilters && (
            <p className="mt-1 text-sm text-slate-500">با این فیلتر نتیجه‌ای نبود؛ فیلترها را پاک کنید.</p>
          )}
          <Link
            href={base}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#f47b20] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#e06b15] transition-colors motion-reduce:transition-none"
          >
            حذف فیلترها
          </Link>
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {items.map((post) => (
            <BlogPostCard key={post.id} post={post} categoryName={categoryName(post.category_id)} />
          ))}
        </div>
      )}

      {/* Numeric pagination — real links (SEO) */}
      {!hasFilters && pages > 1 && (
        <nav aria-label="صفحه‌بندی وبلاگ" className="mt-8 flex flex-wrap items-center justify-center gap-1.5">
          <Link
            href={archiveHref({ page: String(Math.max(1, page - 1)) }, base)}
            aria-disabled={page <= 1}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-600 hover:bg-slate-50"
          >
            <ChevronRight className="h-4 w-4" />
            قبلی
          </Link>
          {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
            <Link
              key={p}
              href={archiveHref({ page: p === 1 ? null : String(p) }, base)}
              aria-current={p === page ? "page" : undefined}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg text-sm ${
                p === page
                  ? "bg-[#f47b20] text-white"
                  : "border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              {toPersianDigits(p)}
            </Link>
          ))}
          <Link
            href={archiveHref({ page: String(Math.min(pages, page + 1)) }, base)}
            aria-disabled={page >= pages}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-600 hover:bg-slate-50"
          >
            بعدی
            <ChevronLeft className="h-4 w-4" />
          </Link>
        </nav>
      )}
    </div>
  )
}