import React, { Suspense } from "react"

import ProductGallery from "@modules/products/components/product-gallery"
import ProductTabs from "@modules/products/components/product-tabs"
import RelatedProductsCarousel from "@modules/products/components/related-products-carousel"
import ProductInfo from "@modules/products/templates/product-info"
import ProductPurchaseCard from "@modules/products/components/product-purchase-card"
import ProductStickyBar from "@modules/products/components/product-sticky-bar"
import ProductInsightsCard from "@modules/products/components/product-insights-card"
import ProductPreview from "@modules/products/components/product-preview"
import { notFound } from "next/navigation"
import { HttpTypes } from "@medusajs/types"
import { USE_REFERENCE_FIXTURE, REFERENCE_PRODUCT } from "@modules/products/data/pdp-reference-fixture"
import { getRelatedProducts } from "@lib/data/products"
import { getProductSpecGroups } from "@lib/data/spec-attributes"
import Breadcrumb, { type BreadcrumbItem } from "@modules/common/components/breadcrumb"
import { getBaseURL } from "@lib/util/env"
import { getCategoryByHandle } from "@lib/data/categories"
import { getProductPrice } from "@lib/util/get-product-price"

type ProductTemplateProps = {
  product: HttpTypes.StoreProduct
  region: HttpTypes.StoreRegion
  countryCode: string
  images: HttpTypes.StoreProductImage[]
}

/**
 * Build the root→leaf ancestor chain for a (possibly expanded) category.
 *
 * C5.2: cycle-safe and identity-based. The chain contains the parents only
 * (the leaf itself is added separately by the caller). Malformed or missing
 * ancestry degrades to an empty chain instead of throwing.
 */
function buildAncestorChain(
  leaf: HttpTypes.StoreProductCategory | undefined
): Array<{ id: string; handle: string; name: string }> {
  const chain: Array<{ id: string; handle: string; name: string }> = []
  if (!leaf) return chain
  const seen = new Set<string>()
  let current: HttpTypes.StoreProductCategory | null | undefined = leaf
  // Bounded: even well-formed deep trees stop at a safe maximum.
  const MAX_ANCESTORS = 5
  while (current?.parent_category && chain.length < MAX_ANCESTORS) {
    const parent: HttpTypes.StoreProductCategory | null | undefined =
      current.parent_category
    const key = parent.id || parent.handle || parent.name || ""
    if (!key || seen.has(key)) break // cycle or missing identity → stop
    seen.add(key)
    chain.unshift({
      id: parent.id,
      handle: parent.handle || "",
      name: parent.name || "",
    })
    current = parent
  }
  return chain
}

/**
 * Build the product-page breadcrumb items (real products only).
 *
 * - Home → "/"
 * - each valid ancestor → "/categories/{handle}"
 * - direct category → "/categories/{handle}"
 * - current product → plain text (no href; the shared Breadcrumb renders the
 *   last item with aria-current="page")
 *
 * Uses only canonical existing routes. A missing handle keeps that item as
 * plain text; a missing category falls back to "محصولات" → "/store". The
 * deep chain is resolved through getCategoryByHandle (parent_category is
 * expanded up to 3 levels); any failure degrades to the product's inline
 * one-level category data and never crashes the product page.
 */
async function buildProductBreadcrumb(
  product: HttpTypes.StoreProduct,
  category: HttpTypes.StoreProductCategory | undefined
): Promise<BreadcrumbItem[]> {
  const items: BreadcrumbItem[] = [{ label: "خانه", href: "/" }]
  try {
    const leafCategory =
      category?.handle
        ? await getCategoryByHandle([category.handle]).catch(() => undefined)
        : undefined
    const expanded = leafCategory || category
    if (expanded) {
      for (const ancestor of buildAncestorChain(expanded)) {
        items.push({
          label: ancestor.name || "دستهبندی",
          href: ancestor.handle ? `/categories/${ancestor.handle}` : undefined,
        })
      }
      items.push({
        label: expanded.name || "دستهبندی",
        href: expanded.handle ? `/categories/${expanded.handle}` : undefined,
      })
    } else {
      items.push({ label: "محصولات", href: "/store" })
    }
  } catch {
    items.push({ label: "محصولات", href: "/store" })
  }
  items.push({ label: product.title ?? "محصول" })
  return items
}

const ProductTemplate: React.FC<ProductTemplateProps> = async ({
  product,
  region,
  countryCode,
  images,
}) => {
  const isFixture = USE_REFERENCE_FIXTURE
  // آدپتر صریح (بدون any): دادهٔ مرجع/واقعی را برای کامپوننت‌های StoreProduct-محور یکدست می‌کند
  const dataAsStoreProduct: HttpTypes.StoreProduct = isFixture
    ? (REFERENCE_PRODUCT as unknown as HttpTypes.StoreProduct)
    : product
  const dataImages: HttpTypes.StoreProductImage[] = isFixture
    ? REFERENCE_PRODUCT.images.map((url, i): HttpTypes.StoreProductImage => ({ id: `ref-image-${i}`, url, rank: i }))
    : images

  if (!isFixture && !product?.id) {
    return notFound()
  }

  // مشخصات فنی ساختاریافته — فقط برای محصول واقعی (fixture ندارد)؛ همیشه [] برمی‌گردد، هرگز throw
  const specGroups = isFixture ? [] : await getProductSpecGroups(product.id)

  // محصولات مرتبط: برای محصول واقعی از همان دسته، برای fixture از داده مرجع
  const relatedProducts = isFixture
    ? []
    : await getRelatedProducts({ product, countryCode }).catch(() => [])

  // G40 — محتوای ستون راست ردیف ۲ از متادیتا میآید: نقاط قوت/ضعف (pros/cons) +
  // ویژگیهای اصلی (key_features). آینمیرور دقیقِ پارسر هر دو کارت، تا «هیچکدام
  // نبود» بهطور قطعی تشخیص داده شود (کارت خرید تمامعرض).
  const g40Meta = product.metadata as Record<string, unknown> | undefined
  const g40Strings = (v: unknown): string[] =>
    Array.isArray(v)
      ? v.filter((x): x is string => typeof x === "string" && x.trim().length > 0)
      : []
  const g40Features = Array.isArray(g40Meta?.key_features)
    ? (g40Meta.key_features as unknown[]).filter((f) => {
        if (typeof f === "string") return f.trim().length > 0
        if (f && typeof f === "object") {
          const o = f as Record<string, unknown>
          return typeof o.value === "string" && o.value.trim().length > 0
        }
        return false
      })
    : []
  const g40HasSW =
    g40Strings(g40Meta?.pros).length > 0 || g40Strings(g40Meta?.cons).length > 0
  const g40HasFeatures = g40Features.length > 0
  const g40ShowRightCol = g40HasSW || g40HasFeatures

  /** ── Derive breadcrumb for real products ── */
  // C5.2: full root→leaf chain with canonical hrefs (Home + valid ancestors +
  // direct category are links; the current product is plain text rendered by
  // the shared Breadcrumb with aria-current="page").
  const category = product.categories?.[0]

  const breadcrumbItems: BreadcrumbItem[] = isFixture
    ? REFERENCE_PRODUCT.breadcrumb.map((b): BreadcrumbItem => ({ label: b.label }))
    : await buildProductBreadcrumb(product, category)

  // ── JSON-LD BreadcrumbList (Google): URLs absolute, product = final item without URL ──
  const baseUrl = getBaseURL()
  const breadcrumbJsonLdItems = breadcrumbItems.map((item) => ({
    name: item.label,
    ...(item.href ? { url: `${baseUrl}/${countryCode}${item.href}` } : {}),
  }))

  // ── JSON-LD Product (Google) — guarded behind !isFixture ────────────────
  // Test/fixture data must never reach Google (penalty risk), so the entire
  // Product schema is only built for real catalog products.
  const canonicalProductUrl = `${baseUrl}/${countryCode}/products/${product.handle}`

  const productJsonLd = !isFixture
    ? (() => {
        // Prices from the cheapest calculated variant; Google requires `price`
        // as a string and `priceCurrency` always present. IRR is the native
        // store currency.
        const cheapestPrice = getProductPrice({ product }).cheapestPrice

        // In stock unless inventory management is on AND quantity is 0.
        const inStock = (product.variants ?? []).some(
          (v) => !v.manage_inventory || (v.inventory_quantity ?? 0) > 0
        )

        // SKU is optional — if no variant exposes one, drop the field entirely.
        const sku = (product.variants ?? []).find((v) => v.sku)?.sku

        // Absolute image URLs (Medusa returns S3 absolute URLs; normalize anyway).
        const productImageUrls = (Array.isArray(product.images) ? product.images : [])
          .map((img) => img?.url)
          .filter(Boolean)
          .filter((url) => {
            try {
              new URL(url)
              return true
            } catch {
              return false // unparseable → drop
            }
          })
          .map((url) => new URL(url).toString())
          .filter(Boolean)

        return {
          "@context": "https://schema.org",
          "@type": "Product",
          name: product.title,
          ...(productImageUrls.length ? { image: productImageUrls } : {}),
          ...(product.description ? { description: product.description.slice(0, 160) } : {}),
          ...(sku ? { sku } : {}),
          offers: {
            "@type": "Offer",
            url: canonicalProductUrl,
            priceCurrency: "IRR",
            price: cheapestPrice
              ? String(cheapestPrice.calculated_price_number)
              : "0",
            availability: inStock
              ? "https://schema.org/InStock"
              : "https://schema.org/OutOfStock",
          },
        }
      })()
    : null

  return (
    <main dir="rtl" className="min-h-screen bg-[#f8f5ef] pb-4 md:pb-4 lg:pb-0">
      <section
        className="content-container py-4 md:py-6"
        data-testid="product-container"
      >
        {/* G46.1 — یک منبع واحد فاصله برای همهٔ بلوک‌های صفحهٔ محصول:
            gap-3 (12px) در موبایل و md:gap-4 (16px) از md به بالا — دقیقاً
            برابر با gap داخل ردیف‌ها. هیچ margin عمودی روی خود بلوک‌ها
            (breadcrumb / ردیف‌ها / تب‌های مشخصات) نمی‌ماند و فقط همین والد
            فاصله می‌دهد. اسکریپت‌های JSON-LD چون display:none هستند
            flex-item محسوب نمی‌شوند و در فاصله‌ها اثری ندارند. */}
        <div className="flex flex-col gap-3 md:gap-4">
          {/* Breadcrumb — shared component; PDP uses chevron separator. C5.2: items
              carry canonical hrefs so Home/categories are clickable links; the
              current product stays plain text with aria-current="page".
              G46.1: mb-4 حذف شد (mb-0) تا فاصلهٔ آن هم فقط از gap والد بیاید؛
              هیچ کلاس دیگری اضافه نشد تا تایپوگرافی/چیدمان بریدکرامب مثل
              قبل بماند. */}
          <Breadcrumb
            items={breadcrumbItems}
            separator="chevron"
            className="mb-0"
          />

          {/* JSON-LD BreadcrumbList (Google) — ONLY for real products (not fixture) */}
          {!isFixture && (
            <script
              type="application/ld+json"
              dangerouslySetInnerHTML={{
                __html: JSON.stringify({
                  "@context": "https://schema.org",
                  "@type": "BreadcrumbList",
                  itemListElement: breadcrumbJsonLdItems.map((item, idx) => ({
                    "@type": "ListItem",
                    position: idx + 1,
                    name: item.name,
                    ...(item.url ? { item: item.url } : {}),
                  })),
                }),
              }}
            />
          )}

          {/* JSON-LD Product (Google) — ONLY for real products, never fixtures */}
          {productJsonLd && (
            <script
              type="application/ld+json"
              dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd).replace(/</g, "\\u003c") }}
            />
          )}

          {/* Row 2 (G41): left column = purchase card (price -> controls ->
          warranty, top-aligned; the trust band only as a fallback when
          there is no authored warranty); right column = ONE insights card
          (strengths/weaknesses -> divider -> key features). If the product
          has neither, the right column is skipped and the purchase card
          goes full width (g40ShowRightCol). items-stretch => both columns
          exactly level (delta bottom <= 1px); no max-height/overflow and no
          justify-between anywhere. Mobile order: buy <- SW <- features. */}
          {/* ردیف ۱: گالری + اطلاعات محصول — همیشه دقیقاً هم‌ارتفاع (items-stretch).
              تصویر گالری با object-contain هیچ‌وقت کراپ/کشیده نمی‌شود (قاب h-full
              دارد؛ اگر کوتاه‌تر/بلندتر از نسبت عکس بود، letterbox می‌شود).
              G46.1: gap داخل ردیف = همان gap والد (12px موبایل / 16px از md). */}
          <div className="grid grid-cols-1 md:grid-cols-12 items-stretch gap-3 md:gap-4">
            <div className="col-span-full flex h-full min-h-0 flex-col md:col-span-5">
              <aside className="flex h-full w-full min-h-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm md:rounded-2xl md:border-gray-100">
                <ProductGallery
                  images={dataImages}
                  product={dataAsStoreProduct}
                />
              </aside>
            </div>
            <div className="col-span-full flex h-full min-h-0 flex-col md:col-span-7">
              <section className="flex h-full w-full min-h-0 flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-sm md:rounded-2xl md:border-gray-100 md:p-6 md:[&>div]:flex-1 md:[&>div>*:last-child]:mt-auto">
                <ProductInfo product={dataAsStoreProduct} />
              </section>
            </div>
          </div>

          {/* G44 — نوار چسبان خرید (فقط md+): به‌محض خروج کارت خرید از دید
              ظاهر می‌شود و دکمه‌اش فقط کاربر را به همان کارت برمی‌گرداند؛
              هیچ منطق سبد/واریانتی اینجا تکرار نشده. قیمت سرور فقط fallback
              است و قیمت زندهٔ واریانت از خود کارت خرید خوانده می‌شود.

              G46.1 — علت فاصلهٔ اضافهٔ ردیف۱→ردیف۲: داخل خود این کامپوننت
              هر دو کلاس `fixed` و `relative` ست شده و در CSS تولیدشده
              `.relative{position:relative}` (offset 15614) بعد از
              `.fixed{position:fixed}` (offset 15564) می‌آید، پس `relative`
              برنده می‌شود؛ نوار در جریان صفحه می‌ماند (۶۸px) و به‌همراه دو
              margin از space-y-4 فاصلهٔ ۱۰۰px می‌ساخت. کامپوننت sticky-bar
              دست‌نخورده است؛ فقط این والدِ fixed با ارتفاع صفر آن را از
              جریان بیرون می‌آورد (ارتفاع صفر = بدون hit-area اضافه، و
              pointer-events خودِ نوار سرجایش می‌ماند). نتیجه: نوار دوباره
              دقیقاً زیر هدر ثابت می‌شود (top از --header-h خودش) و هیچ
              فاصله‌ای روی چیدمان نمی‌گذارد. */}
          <div className="fixed inset-x-0 top-0 z-40 h-0">
            <ProductStickyBar
              title={dataAsStoreProduct.title ?? ""}
              imageUrl={
                dataImages?.[0]?.url ?? dataAsStoreProduct.thumbnail ?? null
              }
              priceLabel={
                getProductPrice({ product: dataAsStoreProduct }).cheapestPrice
                  ?.calculated_price ?? ""
              }
            />
          </div>

          <div
            className={
              g40ShowRightCol
                ? "grid grid-cols-1 md:grid-cols-[minmax(0,1.05fr)_minmax(320px,0.95fr)] gap-3 md:gap-4 items-stretch"
                : "grid grid-cols-1 items-stretch"
            }
          >
            <section className="flex h-full min-h-0 flex-col rounded-xl border border-slate-200 bg-white shadow-sm md:order-2 md:border-0 md:shadow-none">
              <ProductPurchaseCard product={dataAsStoreProduct} region={region} />
            </section>

            {g40ShowRightCol && (
              <div className="flex h-full min-h-0 flex-col md:order-1">
                <ProductInsightsCard product={product} />
              </div>
            )}
          </div>

          {/* Product tabs — full width below the grid.
              G46.1: mt-5 حذف شد؛ این بلوک هم فرزند همان والدِ gap است تا فاصلهٔ
              ردیف۲→تب‌ها دقیقاً مثل بقیهٔ بلوک‌ها 12px/16px باشد. */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
            <ProductTabs product={dataAsStoreProduct} specGroups={specGroups} countryCode={countryCode} />
          </section>
        </div>
      </section>

      {/* Related products — C5.3/C5.4: single-row RTL carousel of pre-rendered
          C4 ProductPreview cards (no card fork, no grid wrap). */}
      {relatedProducts.length > 0 && (
        <section className="content-container py-8 md:py-10">
          <div className="mb-4 flex items-center justify-between md:mb-5">
            <div className="flex items-center gap-2">
              <span className="h-5 w-1 rounded-full bg-gradient-to-b from-[#f47b20] to-[#e06b15]" />
              <h2 className="text-base font-extrabold text-[#1a2744] md:text-lg">محصولات مرتبط</h2>
            </div>
          </div>
          <RelatedProductsCarousel ids={relatedProducts.map((p) => p.id)}>
            {relatedProducts.map((p) => (
              <li
                key={p.id}
                data-card
                className="w-full min-w-0 shrink-0"
                data-testid="related-product-card"
              >
                <ProductPreview product={p} region={region} />
              </li>
            ))}
          </RelatedProductsCarousel>
        </section>
      )}
    </main>
  )
}

export default ProductTemplate