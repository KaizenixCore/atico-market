import { Metadata } from "next"
import { notFound } from "next/navigation"

import { getCategoryByHandle, listCategories } from "@lib/data/categories"
import { getRegion, listRegions } from "@lib/data/regions"
import { getFilteredProductCount } from "@lib/data/products"
import { HttpTypes, StoreRegion } from "@medusajs/types"
import ProductListingPage from "@modules/store/templates/product-listing"
import Breadcrumb from "@modules/common/components/breadcrumb"
import { buildAlternates } from "@lib/seo"
import CategoryCardGrid from "@modules/categories/components/category-card-grid"

type Props = {
  params: Promise<{ category: string[]; countryCode: string }>
  searchParams: Promise<{
    sortBy?: string
    page?: string
  }>
}

export async function generateStaticParams() {
  const product_categories = await listCategories()

  if (!product_categories) {
    return []
  }

  const countryCodes = await listRegions().then((regions: StoreRegion[]) =>
    regions?.map((r) => r.countries?.map((c) => c.iso_2)).flat()
  )

  const categoryHandles = product_categories.map(
    (category: HttpTypes.StoreProductCategory) => category.handle
  )

  const staticParams = ["ir"]
    ?.map((countryCode: string | undefined) =>
      categoryHandles.map((handle: string) => ({
        countryCode,
        category: [handle],
      }))
    )
    .flat()

  return staticParams
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const params = await props.params
  try {
    const productCategory = await getCategoryByHandle(params.category)

    const baseTitle = productCategory.name
    const title = `${baseTitle} | خرید آنلاین | آتیکو مارکت`

    const rawDescription = productCategory.description?.trim()
    const description = (rawDescription || `${baseTitle} را با بهترین قیمت و ارسال سریع از آتیکو مارکت بخرید.`).slice(0, 160)

    const { canonical, languages } = await buildAlternates(
      params.countryCode,
      `/categories/${params.category.join("/")}`
    )

    return {
      title,
      description,
      alternates: {
        canonical,
        languages,
      },
      openGraph: {
        title,
        description,
        type: "website",
        url: canonical,
        locale: "fa_IR",
        siteName: "آتیکو مارکت",
      },
      twitter: {
        card: "summary",
        title,
        description,
      },
    }
  } catch {
    notFound()
  }
}

export default async function CategoryPage(props: Props) {
  const searchParams = await props.searchParams
  const params = await props.params

  const productCategory = await getCategoryByHandle(params.category)

  if (!productCategory) {
    notFound()
  }

  const countryCode = params.countryCode
  const region = await getRegion(countryCode)
  if (!region) {
    notFound()
  }

  // Breadcrumb: walk the parent_category chain (deep, for multi-level trees).
  const parents: HttpTypes.StoreProductCategory[] = []
  const walk = (c?: HttpTypes.StoreProductCategory | null) => {
    if (c?.parent_category) {
      parents.unshift(c.parent_category)
      walk(c.parent_category)
    }
  }
  walk(productCategory)

  const initialTotal = await getFilteredProductCount({
    searchParams,
    scope: { type: "category", handle: productCategory.handle },
  })

  // ── C3.5a-v3: hierarchical category navigation ──
  // Case A — category has direct children → show them under «زیرمجموعه‌ها».
  // Case B — leaf with a parent → resolve the parent's direct children (siblings) via the
  //          existing server-side category helper (cache + revalidation convention), then
  //          render a «دسته‌های مرتبط» rail with a parent-back control and an active leaf.
  // Case C — root with no children and no parent → nothing is rendered (no blank section).
  const directChildren = productCategory.category_children ?? []
  let categoryNav:
    | {
        title: string
        categories: HttpTypes.StoreProductCategory[]
        currentId?: string
        parentBack?: { name: string; handle: string }
      }
    | null = null

  if (directChildren.length > 0) {
    categoryNav = { title: "زیرمجموعه‌ها", categories: directChildren }
  } else if (productCategory.parent_category?.handle) {
    const parent = productCategory.parent_category
    // One cached server-side lookup (parent by handle → its direct children). The store API
    // doesn't expand parent.category_children, so the parent must be fetched once for siblings.
    const parentCategory = await getCategoryByHandle([parent.handle])
    const siblings = parentCategory?.category_children ?? []
    if (siblings.length > 0) {
      categoryNav = {
        title: "دسته‌های مرتبط",
        categories: siblings,
        currentId: productCategory.id,
        parentBack: {
          name: parent.name ?? parentCategory?.name ?? "دسته والد",
          handle: parent.handle,
        },
      }
    }
  }

  return (
    <div
      className="flex flex-col small:flex-row small:items-start py-6 content-container"
      data-testid="category-container"
    >
      <div className="w-full">
        {/* Breadcrumb — hierarchy nav: همه دستهبندیها ← parents ← current (chevron RTL) */}
        <Breadcrumb
          items={[
            { label: "همه دسته‌بندی‌ها", href: "/store" },
            ...parents.map((p) => ({
              label: p.name,
              href: `/categories/${p.handle}`,
            })),
            { label: productCategory.name },
          ]}
          separator="chevron"
        />

        {/* Category navigation — C3.5a-v3: hierarchical (children rail / leaf context rail) */}
        {categoryNav && (
          <CategoryCardGrid
            title={categoryNav.title}
            categories={categoryNav.categories}
            currentId={categoryNav.currentId}
            parentBack={categoryNav.parentBack}
          />
        )}

        {/* Shared listing: sidebar + grid + filters, scoped to this category handle */}
        <ProductListingPage
          scope={{ type: "category", handle: productCategory.handle }}
          title={productCategory.name}
          description={productCategory.description || undefined}
          region={region as StoreRegion}
          initialTotal={initialTotal}
        />
      </div>
    </div>
  )
}
