import { Metadata } from "next"
import { notFound } from "next/navigation"

import { buildAlternates } from "@lib/seo"
import { getBlogCategories, getBlogPosts } from "@lib/data/blog"
import { BlogArchiveView } from "@modules/blog/components/blog-archive"

type Props = {
  params: Promise<{ countryCode: string; slug: string }>
}

/**
 * G48 — /[countryCode]/blog/category/[slug] (آرشیو دسته).
 *
 * A dedicated, indexable URL per category (canonical for that category), while
 * the archive's chips filter through /blog?category=<slug>. Unknown slug →
 * notFound() (the site's standard 404).
 */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { countryCode, slug } = await params
  const categories = await getBlogCategories()
  const category = categories.find((c) => c.slug === slug)

  if (!category) {
    return {
      title: "دسته یافت نشد | آتیکو مارکت",
      robots: { index: false, follow: false },
    }
  }

  const title = `${category.title} | وبلاگ آتیکو مارکت`
  const description =
    category.description ||
    `آرشیو مقالات دستهٔ «${category.title}» در وبلاگ آتیکو مارکت؛ راهنماها و نکات خرید.`

  const { canonical, languages } = await buildAlternates(countryCode, `/blog/category/${slug}`)

  return {
    title,
    description,
    alternates: { canonical, languages },
    openGraph: {
      title,
      description,
      type: "website",
      url: canonical,
      locale: "fa_IR",
      siteName: "آتیکو مارکت",
    },
  }
}

export default async function BlogCategoryPage(props: Props) {
  const { countryCode, slug } = await props.params

  const categories = await getBlogCategories()
  const category = categories.find((c) => c.slug === slug)
  if (!category) notFound()

  const [data, alternates] = await Promise.all([
    getBlogPosts({ category: slug, sort: "newest", page: 1, limit: 12 }),
    buildAlternates(countryCode, `/blog/category/${slug}`),
  ])

  return (
    <BlogArchiveView
      categories={categories}
      data={data}
      activeCategory={slug}
      q=""
      sort="newest"
      page={1}
      categoryTitle={category.title}
      absoluteBase={alternates.canonical}
    />
  )
}