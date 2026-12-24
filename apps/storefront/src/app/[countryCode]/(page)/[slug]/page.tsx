import { Metadata } from "next"
import { notFound } from "next/navigation"
import { Suspense } from "react"

import { getPublishedPageBySlug } from "@lib/data/pages"
import { buildAlternates } from "@lib/seo"
import BottomNavBar from "@modules/layout/components/bottom-nav-bar"
import Footer from "@modules/layout/templates/footer"
import Nav from "@modules/layout/templates/nav"
import PageBlockRenderer from "@modules/pages/components/PageBlockRenderer"

/**
 * PHASE 3 — CMS catch-all route: /{country}/<slug>
 *
 * A published content_page with slug X renders at /ir/X. Drafts, unpublished
 * pages, soft-deleted rows and unknown slugs all call notFound() → HTTP 404 +
 * the branded 404 boundary (app/[countryCode]/not-found.tsx, which renders the
 * real site header/footer around it).
 *
 * Why this route group / this level:
 *   - it lives INSIDE [countryCode] so `params.countryCode` (and therefore
 *     LocalizedClientLink inside Nav/Footer) resolves correctly;
 *   - it is a catch-all, so Next's precedence rules guarantee every existing
 *     STATIC route (/store, /cart, /rules before deletion, …) and every
 *     existing DYNAMIC route (/products/[handle], /categories/[...category],
 *     /collections/[handle], /order/[id], /account/…) still WINS over it;
 *   - it renders Nav/Footer itself, CONDITIONALLY, so each page's own
 *     show_header / show_footer flags are honored (a parent layout can't do
 *     that per-page).
 *
 * Caching: the page is rendered per request; the PAGE DATA is fetched through
 * `getPublishedPageBySlug()` with `next: { tags: ["page:<slug>"], revalidate:
 * 60 }` — identical to the homepage content pipeline. An admin Publish/Delete
 * triggers the backend → /api/revalidate-content → revalidateTag("page:<slug>")
 * so the live page updates on the very next request; the 60s TTL is the
 * fallback when that secret/URL is not configured.
 */

type Props = {
  params: Promise<{ countryCode: string; slug: string }>
}

/**
 * Normalizes the route param into the stored slug.
 *
 * The route is a SINGLE dynamic segment (`[slug]`) because the backend's
 * isValidSlug() only produces kebab-case slugs — a slug can never contain "/".
 * This helper still tolerates an array so it stays correct if the route shape
 * ever changes back to a catch-all.
 */
function toSlugParts(slug: string | string[] | undefined): string {
  if (Array.isArray(slug)) {
    return slug
      .filter((part): part is string => typeof part === "string" && part.length > 0)
      .join("/")
  }
  return typeof slug === "string" ? slug : ""
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { countryCode, slug } = await params
  const path = toSlugParts(slug)
  const page = await getPublishedPageBySlug(path)

  if (!page) {
    // Draft/unpublished/unknown — never index, and never leak that it exists.
    return {
      title: "صفحه یافت نشد | آتیکو مارکت",
      robots: { index: false, follow: false },
    }
  }

  const seo = page.seo || {}
  const title = (seo.metaTitle || page.title || "").trim() || page.title
  // Never double the brand suffix when the admin already typed it in.
  const fullTitle = /آتیکو\s*مارکت/.test(title)
    ? title
    : `${title} | آتیکو مارکت`
  const description = (
    seo.metaDescription ||
    `اطلاعات ${page.title} در آتیکو مارکت`
  ).slice(0, 300)
  const ogTitle = seo.ogTitle || title
  const ogDescription = seo.ogDescription || description
  const ogImage = seo.ogImage || undefined

  const { canonical, languages } = await buildAlternates(countryCode, `/${path}`)

  return {
    title: fullTitle,
    description,
    alternates: {
      // Explicit canonical from the SEO tab wins when provided.
      canonical: seo.canonicalUrl || canonical,
      languages,
    },
    robots: seo.noIndex ? { index: false, follow: true } : undefined,
    openGraph: {
      title: ogTitle,
      description: ogDescription,
      type: "website",
      url: seo.canonicalUrl || canonical,
      locale: "fa_IR",
      siteName: "آتیکو مارکت",
      images: ogImage
        ? [{ url: ogImage, width: 1200, height: 630, alt: ogTitle }]
        : undefined,
    },
    twitter: {
      card: ogImage ? "summary_large_image" : "summary",
      title: ogTitle,
      description: ogDescription,
      ...(ogImage ? { images: [ogImage] } : {}),
    },
  }
}

function NavFallback() {
  return (
    <div className="sticky top-0 h-20 border-b border-slate-200 bg-white/95 inset-x-0 z-50" />
  )
}

export default async function CmsPageRoute({ params }: Props) {
  const { countryCode, slug } = await params
  const path = toSlugParts(slug)

  const page = await getPublishedPageBySlug(path)
  // Draft / unpublished / soft-deleted / unknown → branded 404 with HTTP 404.
  if (!page) {
    notFound()
  }

  const jsonLdType = (page.seo?.jsonLdSchemaType || "").trim()
  const jsonLd = jsonLdType
    ? {
        "@context": "https://schema.org",
        "@type": jsonLdType,
        name: page.seo?.metaTitle || page.title,
        headline: page.title,
        description: page.seo?.metaDescription || undefined,
        inLanguage: "fa-IR",
      }
    : null

  return (
    <>
      {page.show_header ? (
        <Suspense fallback={<NavFallback />}>
          <Nav />
        </Suspense>
      ) : null}

      <main dir="rtl" className="min-h-[40vh] bg-[#faf8f5]">
        {/*
          Gate 3A / G7 (A1–A4) — the `content-container py-12 sm:py-16` wrapper
          moved INTO PageBlockRenderer. It still wraps every ordinary block
          exactly as before (identical DOM), but a `react_component` block is now
          emitted OUTSIDE it, so the block is full-bleed (no px-6, no py-12, no
          max-w-3xl) and its own `py-*`/padding is not doubled by the CMS.
        */}
        <PageBlockRenderer blocks={page.data} countryCode={countryCode} />
      </main>

      {page.show_footer ? <Footer /> : null}

      <Suspense fallback={null}>
        <BottomNavBar />
      </Suspense>

      {jsonLd ? (
        <script
          type="application/ld+json"
          // Serialized from validated DB fields only — never raw admin HTML.
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
        />
      ) : null}
    </>
  )
}
