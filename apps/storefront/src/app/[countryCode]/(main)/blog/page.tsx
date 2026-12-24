import { Metadata } from "next"

import { buildAlternates } from "@lib/seo"
import { getBlogCategories, getBlogPosts } from "@lib/data/blog"
import { BlogArchiveView } from "@modules/blog/components/blog-archive"

type Props = {
  params: Promise<{ countryCode: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

const first = (v: string | string[] | undefined): string =>
  Array.isArray(v) ? v[0] || "" : v || ""

/**
 * G48 — /[countryCode]/blog (آرشیو).
 *
 * SSR + ISR (revalidate 300 through the tagged fetch in lib/data/blog.ts). Every
 * filter is a URL search param so the page is shareable/indexable; the canonical
 * keeps the params for filtered views except free-text search (noindex).
 */
export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { countryCode } = await params
  const sp = await searchParams

  const q = first(sp.q).trim()
  const sort = first(sp.sort) === "oldest" ? "oldest" : "newest"
  const page = Math.max(1, Number(first(sp.page)) || 1)
  const category = first(sp.category).trim()

  const query = new URLSearchParams()
  if (category) query.set("category", category)
  if (q) query.set("q", q)
  if (sort !== "newest") query.set("sort", sort)
  if (page > 1) query.set("page", String(page))
  const suffix = query.toString()

  const title = "مجله و راهنمای خرید آتیکو | وبلاگ"
  const description =
    "مقالات، راهنمای خرید و نکات کاربردی لوازم خانگی، آشپزخانه و سبک زندگی — منتشرشده در وبلاگ آتیکو مارکت."

  const { canonical, languages } = await buildAlternates(countryCode, "/blog")
  let canonicalUrl = suffix ? `${canonical}?${suffix}` : canonical

  // A known category filter has its own canonical URL (/blog/category/<slug>)
  // so the two entry points never compete as duplicate content.
  if (category) {
    const categories = await getBlogCategories()
    if (categories.some((c) => c.slug === category)) {
      const categoryAlternates = await buildAlternates(countryCode, `/blog/category/${category}`)
      canonicalUrl = categoryAlternates.canonical
    }
  }

  return {
    title,
    description,
    alternates: { canonical: canonicalUrl, languages },
    // Free-text search result pages must never be indexed.
    robots: q ? { index: false, follow: true } : undefined,
    openGraph: {
      title,
      description,
      type: "website",
      url: canonicalUrl,
      locale: "fa_IR",
      siteName: "آتیکو مارکت",
    },
  }
}

export default async function BlogArchivePage(props: Props) {
  const { countryCode } = await props.params
  const sp = await props.searchParams

  const q = first(sp.q).trim()
  const sort = first(sp.sort) === "oldest" ? "oldest" : "newest"
  const page = Math.max(1, Number(first(sp.page)) || 1)
  const activeCategory = first(sp.category).trim()

  const [categories, data, alternates] = await Promise.all([
    getBlogCategories(),
    getBlogPosts({
      category: activeCategory || undefined,
      q: q || undefined,
      sort,
      page,
      limit: 9,
    }),
    buildAlternates(countryCode, "/blog"),
  ])

  return (
    <BlogArchiveView
      categories={categories}
      data={data}
      activeCategory={activeCategory}
      q={q}
      sort={sort}
      page={page}
      categoryTitle={null}
      absoluteBase={alternates.canonical}
    />
  )
}