import { Metadata } from "next"
import { notFound } from "next/navigation"

import { getBrandBySlug } from "@lib/data/brands"
import { getRegion } from "@lib/data/regions"
import { getFilteredProductCount } from "@lib/data/products"
import { StoreRegion } from "@medusajs/types"
import ProductListingPage from "@modules/store/templates/product-listing"
import Breadcrumb from "@modules/common/components/breadcrumb"
import { buildAlternates } from "@lib/seo"

/**
 * G34 — /{country}/brands/:slug
 *
 * A dedicated /brands/:slug route — deliberately NOT a CMS page: it reuses the
 * storefront's shared product-listing template scoped to `brand=<brand name>`
 * (products reference brands by metadata.brand name, exactly like the facets
 * and filtered-products endpoints).
 *
 * DYNAMIC (force-dynamic), like the CMS catch-all `(page)/[slug]`:
 *  - the Medusa SDK client reads cookies, so an on-demand render of a route
 *    staticly marked with generateStaticParams fails Next's
 *    «Page changed from static to dynamic at runtime — reason: cookies» guard
 *    (verified live: HTTP 500 for any brand slug not in the static set);
 *  - dynamic rendering makes an unknown/deactivated brand resolve to
 *    notFound() → branded 404 with a REAL HTTP 404 (same "never leak that it
 *    exists" rule as CMS drafts), and a slug set AFTER the last build works
 *    immediately with zero redeploys. Data fetches stay always-fresh
 *    (`revalidate: 0`, see lib/data/brands.ts).
 */

type Props = {
  params: Promise<{ countryCode: string; slug: string }>
}

export const dynamic = "force-dynamic"

export async function generateMetadata(props: Props): Promise<Metadata> {
  const params = await props.params
  const brand = await getBrandBySlug(params.slug)
  if (!brand) {
    return {
      title: "برند یافت نشد | آتیکو مارکت",
      robots: { index: false, follow: false },
    }
  }

  const title = `${brand.name} | خرید آنلاین | آتیکو مارکت`
  const description = (
    brand.description?.trim() ||
    `خرید محصولات برند ${brand.name} با بهترین قیمت و ارسال سریع از آتیکو مارکت`
  ).slice(0, 160)

  const { canonical, languages } = await buildAlternates(
    params.countryCode,
    `/brands/${brand.slug}`
  )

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
      ...(brand.logo_url ? { images: [{ url: brand.logo_url, alt: brand.name }] } : {}),
    },
    twitter: {
      card: "summary",
      title,
      description,
    },
  }
}

export default async function BrandPage(props: Props) {
  const params = await props.params

  const brand = await getBrandBySlug(params.slug)
  if (!brand) {
    notFound()
  }

  const countryCode = params.countryCode
  const region = await getRegion(countryCode)
  if (!region) {
    notFound()
  }

  // The listing/facets/count all scope through the brand NAME (metadata.brand).
  // The page itself keeps the initial SSR total filter-free; the client
  // listing re-fetches the exact count as soon as it mounts.
  const brandName = brand.name
  const initialTotal = await getFilteredProductCount({
    searchParams: {},
    scope: { type: "brand", handle: brandName },
  })

  return (
    <div
      className="flex flex-col small:flex-row small:items-start py-6 content-container"
      data-testid="brand-container"
    >
      <div className="w-full">
        <Breadcrumb
          items={[
            { label: "همه محصولات", href: "/store" },
            { label: brand.name },
          ]}
          separator="chevron"
        />

        <ProductListingPage
          scope={{ type: "brand", handle: brandName }}
          title={brand.name}
          description={brand.description || undefined}
          region={region as StoreRegion}
          initialTotal={initialTotal}
        />
      </div>
    </div>
  )
}