"use server"

import { sdk } from "@lib/config"
import { sortProducts } from "@lib/util/sort-products"
import { HttpTypes } from "@medusajs/types"
import { SortOptions } from "@modules/store/components/refinement-list/sort-products"
import { getAuthHeaders, getCacheOptions } from "./cookies"
import { getRegion, retrieveRegion } from "./regions"
import { getServerBackendUrl } from "@lib/server-backend-url"

/**
 * محصولات مرتبط: از endpoint اختصاصی مرتبط‌سازی (C5.3) به ترتیب رزولوشن
 * Backend (دستی اول در حالت ترکیبی، سپس خودکار؛ بدون محصول فعلی و بدون تکرار).
 *
 * Endpoint فقط شناسه‌ها را برمی‌گرداند؛ قیمت‌ها و فیلدهای کارت C4 از طریق
 * listProducts یکجا (با region context) واکشی و مرتب می‌شوند — بدون N+1.
 * هر خطا در این مسیر فقط بخش مرتبط را غیرفعال می‌کند، نه کل صفحه محصول.
 */
export const getRelatedProducts = async ({
  product,
  countryCode,
  limit = 12,
}: {
  product: HttpTypes.StoreProduct
  countryCode: string
  limit?: number
}): Promise<HttpTypes.StoreProduct[]> => {
  if (!product?.id) return []

  const region = await getRegion(countryCode)
  if (!region) return []

  let ids: string[] = []
  try {
    const res = await sdk.client.fetch<{ mode: string; product_ids: string[]; count: number }>(
      `/store/products/${encodeURIComponent(product.id)}/related`,
      {
        query: { limit: Math.min(24, Math.max(1, limit)) },
        cache: "no-store",
      }
    )
    ids = res?.product_ids || []
  } catch (e) {
    console.error("[getRelatedProducts] endpoint failed", e)
    return []
  }
  if (ids.length === 0) return []

  const { response } = await listProducts({
    pageParam: 1,
    queryParams: {
      id: ids,
      limit: ids.length,
      fields:
        "+thumbnail,+images,*variants.calculated_price,+variants.inventory_quantity,+variants.manage_inventory,*variants.images,*variants.options,+metadata,+tags,*categories,",
    },
    countryCode,
  })

  const byId = new Map(response.products.map((p) => [p.id, p]))
  return ids
    .map((id) => byId.get(id))
    .filter((p): p is HttpTypes.StoreProduct => Boolean(p))
}

export const listProducts = async ({
  pageParam = 1,
  queryParams,
  countryCode,
  regionId,
}: {
  pageParam?: number
  queryParams?: HttpTypes.FindParams & HttpTypes.StoreProductListParams
  countryCode?: string
  regionId?: string
}): Promise<{
  response: { products: HttpTypes.StoreProduct[]; count: number }
  nextPage: number | null
  queryParams?: HttpTypes.FindParams & HttpTypes.StoreProductListParams
}> => {
  if (!countryCode && !regionId) {
    throw new Error("Country code or region ID is required")
  }

  const limit = queryParams?.limit || 12
  const _pageParam = Math.max(pageParam, 1)
  const offset = _pageParam === 1 ? 0 : (_pageParam - 1) * limit

  let region: HttpTypes.StoreRegion | undefined | null

  if (countryCode) {
    region = await getRegion(countryCode)
  } else {
    region = await retrieveRegion(regionId!)
  }

  if (!region) {
    return {
      response: { products: [], count: 0 },
      nextPage: null,
    }
  }

  const headers = {
    ...(await getAuthHeaders()),
  }

  const next = {
    ...(await getCacheOptions("products")),
  }

  return sdk.client
    .fetch<{ products: HttpTypes.StoreProduct[]; count: number }>(
      `/store/products`,
      {
        method: "GET",
        query: {
          limit,
          offset,
          region_id: region?.id,
          fields:
            "+thumbnail,+images,*variants.calculated_price,+variants.inventory_quantity,+variants.manage_inventory,*variants.images,*variants.options,+metadata,+tags,*categories,*categories.parent_category,",
          ...queryParams,
        },
        headers,
        cache: "no-store",
      }
    )
    .then(({ products, count }) => {
      const nextPage = count > offset + limit ? pageParam + 1 : null

      return {
        response: {
          products,
          count,
        },
        nextPage: nextPage,
        queryParams,
      }
    })
}

/**
 * This will fetch 100 products to the Next.js cache and sort them based on the sortBy parameter.
 * It will then return the paginated products based on the page and limit parameters.
 */
export const listProductsWithSort = async ({
  page = 0,
  queryParams,
  sortBy = "created_at",
  countryCode,
}: {
  page?: number
  queryParams?: HttpTypes.FindParams & HttpTypes.StoreProductParams
  sortBy?: SortOptions
  countryCode: string
}): Promise<{
  response: { products: HttpTypes.StoreProduct[]; count: number }
  nextPage: number | null
  queryParams?: HttpTypes.FindParams & HttpTypes.StoreProductParams
}> => {
  const limit = queryParams?.limit || 12

  const {
    response: { products, count },
  } = await listProducts({
    pageParam: 0,
    queryParams: {
      ...queryParams,
      limit: 100,
    },
    countryCode,
  })

  const sortedProducts = sortProducts(products, sortBy)

  const pageParam = (page - 1) * limit

  const nextPage = count > pageParam + limit ? pageParam + limit : null

  const paginatedProducts = sortedProducts.slice(pageParam, pageParam + limit)

  return {
    response: {
      products: paginatedProducts,
      count,
    },
    nextPage,
    queryParams,
  }
}

/**
 * تعداد محصولات فیلترشده (فقط برای hydration اولیه/شمارندهٔ سروری).
 * همان کلیدهای URL را به backend منتقل می‌کند (منبع واحد = URL)؛ هرگز منطق فیلتر را دوباره‌سازی نمی‌کند.
 */

/**
 * CM3-4 — fetch region-priced StoreProducts for the NEWEST products.
 * The ids come from /store/new-arrivals (product created_at DESC, no tabs);
 * pricing/images/title are hydrated from the REAL catalog here (same as
 * getBestSellersProducts). Returns [] on any error → the section hides.
 */
export const getNewestProducts = async ({
  limit,
  countryCode,
}: {
  limit: number
  countryCode: string
}): Promise<HttpTypes.StoreProduct[]> => {
  try {
    const res = await sdk.client.fetch<{ product_ids: string[] }>("/store/new-arrivals", {
      query: { limit: Math.min(12, Math.max(1, limit)) },
      cache: "no-store",
    })
    const ids = res?.product_ids || []
    if (!ids.length) return []
    return getBestSellersProducts({ ids, countryCode })
  } catch (e) {
    console.error("[getNewestProducts] failed", e)
    return []
  }
}

/**
 * BS10 — fetch region-priced StoreProducts for the auto-ranked best-seller ids
 * (the ranking is ids-only from /store/best-sellers; pricing/images/title come
 * from the REAL catalog here exactly like listProducts does for related items).
 */
export const getBestSellersProducts = async ({
  ids,
  countryCode,
}: {
  ids: string[]
  countryCode: string
}): Promise<HttpTypes.StoreProduct[]> => {
  if (!ids?.length) return []
  try {
    const { response } = await listProducts({
      pageParam: 1,
      queryParams: {
        id: ids,
        limit: ids.length,
        fields:
          "+thumbnail,+images,*variants.calculated_price,+variants.inventory_quantity,+variants.manage_inventory,*variants.images,*variants.options,+metadata,+tags,*categories,",
      },
      countryCode,
    })
    const byId = new Map(response.products.map((p) => [p.id, p]))
    return ids.map((id) => byId.get(id)).filter((p): p is HttpTypes.StoreProduct => Boolean(p))
  } catch (e) {
    console.error("[getBestSellersProducts] failed", e)
    return []
  }
}

export const getFilteredProductCount = async ({
  searchParams,
  scope,
}: {
  searchParams: Record<string, string | string[] | undefined>
  scope?: { type: "all" | "category" | "brand"; handle?: string }
}): Promise<number> => {
  const backendUrl = getServerBackendUrl()
  const apiKey = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY || ""
  const params = new URLSearchParams({ sort: "newest", limit: "1", offset: "0" })
  if (scope?.type === "category" && scope.handle) params.set("category_handle", scope.handle)
  // G34 — brand scope: count via the brand=NAME filter (metadata.brand)
  if (scope?.type === "brand" && scope.handle) params.set("brand", scope.handle)
  const v = (k: string) => {
    const x = searchParams[k]
    return typeof x === "string" ? x : undefined
  }
  for (const k of ["brand", "attrs", "price_min", "price_max", "in_stock", "on_sale", "q"]) {
    const val = v(k)
    if (val) params.set(k, val)
  }
  try {
    const res = await fetch(`${backendUrl}/store/filtered-products?${params.toString()}`, {
      headers: { "x-publishable-api-key": apiKey },
      cache: "no-store",
    })
    const data = await res.json()
    return typeof data.count === "number" ? data.count : 0
  } catch {
    return 0
  }
}
