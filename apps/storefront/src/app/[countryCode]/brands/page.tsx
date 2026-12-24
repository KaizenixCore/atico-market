import { Metadata } from "next"
import { notFound } from "next/navigation"
import Link from "next/link"

import { listActiveBrands } from "@lib/data/brands"
import { getRegion } from "@lib/data/regions"
import { buildAlternates } from "@lib/seo"

/**
 * G34 — /{country}/brands : index of ACTIVE brands (cards + logo).
 * Brands without a latin slug render as plain cards (no link) — they have no
 * dedicated page. Deactivated/soft-deleted brands never appear.
 *
 * DYNAMIC (force-dynamic) for the same reason as the [slug] sibling: the SDK
 * client reads cookies, and always-fresh data (`revalidate: 0`) must be able
 * to render on demand (see the [slug] page header and lib/data/brands.ts).
 */

type Props = {
  params: Promise<{ countryCode: string }>
}

export const dynamic = "force-dynamic"

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { countryCode } = await props.params
  const title = "همه برندها | آتیکو مارکت"
  const description = "فهرست همه برندهای موجود در آتیکو مارکت — لوگو، نام و صفحه اختصاصی هر برند."
  const { canonical, languages } = await buildAlternates(countryCode, "/brands")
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
    twitter: { card: "summary", title, description },
  }
}

export default async function BrandsIndexPage(props: Props) {
  const { countryCode } = await props.params
  const brands = await listActiveBrands()
  const region = await getRegion(countryCode)
  if (!region) {
    notFound()
  }

  return (
    <div className="flex flex-col py-8 content-container" dir="rtl">
      <h1 className="text-2xl font-bold text-slate-800">همه برندها</h1>
      <p className="text-sm text-slate-500 mt-2">
        {brands.length > 0 ? `${brands.length} برند در آتیکو مارکت` : "هنوز برندی منتشر نشده است."}
      </p>

      {brands.length > 0 && (
        <div className="mt-8 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {brands.map((b) => {
            const href = b.slug ? `/${countryCode}/brands/${b.slug}` : null
            const card = (
              <div className="aspect-[2/1] rounded-xl border border-slate-100 bg-white flex items-center justify-center px-4 hover:border-indigo-200 transition-colors">
                {b.logo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={b.logo_url}
                    alt={b.name}
                    className="max-h-12 w-auto max-w-[140px] object-contain"
                  />
                ) : (
                  <span className="text-sm font-bold text-slate-600">{b.name}</span>
                )}
              </div>
            )
            return href ? (
              <Link key={b.id} href={href} className="group" aria-label={`صفحه برند ${b.name}`}>
                {card}
              </Link>
            ) : (
              <div key={b.id} className="opacity-70">{card}</div>
            )
          })}
        </div>
      )}
    </div>
  )
}