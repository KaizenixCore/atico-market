import { Metadata } from "next"
import { notFound } from "next/navigation"

import { getRegion } from "@lib/data/regions"
import { getFilteredProductCount } from "@lib/data/products"
import { listCategories } from "@lib/data/categories"
import { StoreRegion } from "@medusajs/types"
import ProductListingPage from "@modules/store/templates/product-listing"
import QuickCategoryRail from "@modules/categories/components/quick-category-rail"

export const metadata: Metadata = {
  title: "Store",
  description: "Explore all of our products.",
}

type Params = {
  searchParams: Promise<Record<string, string | string[] | undefined>>
  params: Promise<{
    countryCode: string
  }>
}

export default async function StorePage(props: Params) {
  const searchParams = await props.searchParams
  void searchParams
  const params = await props.params

  const countryCode = params.countryCode
  const region = await getRegion(countryCode)
  if (!region) {
    notFound()
  }

  // تعداد واقعی از سرور برای hydration اولیه (بدون flash)
  const initialTotal = await getFilteredProductCount({ searchParams, scope: { type: "all" } })

  // ── C4.2: ریشه‌های دسته (سرور-رندر) برای ریل «دسته‌بندی‌های فروشگاه» — فقط برای /ir/store ──
  // منبع: همان helper دسته و کش/ری‌ولیدیشن موجود (listCategories → getCacheOptions + force-cache).
  // هیچ درخواست browser-ساید و هیچ duplicate rail روی صفحات دسته وجود ندارد.
  const storeRoots = await listCategories().catch(() => [])

  return (
    <div
      className="flex flex-col small:flex-row small:items-start py-6 content-container"
      data-testid="store-container"
    >
      <div className="w-full">
        {/* Quick-category rail (server-fed) — only on the Store listing page */}
        <QuickCategoryRail categories={storeRoots} />

        <ProductListingPage
          scope={{ type: "all" }}
          title="همه محصولات"
          region={region as StoreRegion}
          initialTotal={initialTotal}
        />
      </div>
    </div>
  )
}
