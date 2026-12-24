import { NextRequest, NextResponse } from "next/server"
import type { HttpTypes } from "@medusajs/types"

import { sdk } from "@lib/config"
import { getRegion, retrieveRegion } from "@lib/data/regions"
import { normalizeSearch } from "@lib/util/normalize-search"
import { getProductPrice } from "@lib/util/get-product-price"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// ── سقف‌های ثابت (قرارداد G50): ۵ محصول + ۳ پست + ۳ دسته ──
const MAX_PRODUCTS = 5
const MAX_POSTS = 3
const MAX_CATEGORIES = 3
const MIN_QUERY_LEN = 2
const MAX_QUERY_LEN = 60
const CACHE_TTL_MS = 30_000
const CACHE_MAX_ENTRIES = 100
const DEFAULT_REGION = process.env.NEXT_PUBLIC_DEFAULT_REGION || "ir"

interface SuggestProduct {
  id: string
  title: string
  handle: string
  thumbnail: string | null
  price: { amount: number; currency: string } | null
}

interface SuggestPost {
  id: string
  title: string
  handle: string
  thumbnail: string | null
  published_at: string | null
}

interface SuggestCategory {
  id: string
  name: string
  handle: string
  parent_id: string | null
}

interface SuggestBody {
  q: string
  region_id: string | null
  products: SuggestProduct[]
  posts: SuggestPost[]
  categories: SuggestCategory[]
  totals: { products: number; posts: number }
}

interface SuggestCacheEntry {
  ts: number
  body: SuggestBody
}

/**
 * کش in-memory کوچک. کلید = q نرمال‌شده + region_id (هر دو با هم؛ وگرنه قیمت
 * دو ریجن با کوئری یکسان قاطی می‌شود — اصلاح B/D).
 */
const suggestCache = new Map<string, SuggestCacheEntry>()

/** Blog store item — آینهٔ StoreBlogListItemFields در src/lib/data/blog.ts */
interface BlogStoreItem {
  id: string
  title: string | null
  slug: string | null
  cover_image: string | null
  published_at: string | null
}

type StoreProduct = HttpTypes.StoreProduct

/** limit ورودی فقط برای محصولات و حداکثر ۵ (اصلاح C). */
function clampProductLimit(v: string | null): number {
  const n = Number(v)
  if (!Number.isFinite(n) || n < 1) return MAX_PRODUCTS
  return Math.min(MAX_PRODUCTS, Math.floor(n))
}

function json(
  body: unknown,
  regionId: string | null,
  status = 200
): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
      "X-Suggest-Region": regionId ?? "",
    },
  })
}

/**
 * رزولوشن region: region_id صریح → (fallback) cc → (fallback) کانتری پیش‌فرض.
 * region نامعتبر هرگز crash نمی‌کند؛ به حالت بعدی می‌افتد.
 */
async function resolveRegion(
  regionIdRaw: string | undefined,
  ccRaw: string | undefined
): Promise<HttpTypes.StoreRegion | null> {
  if (regionIdRaw) {
    try {
      const r = await retrieveRegion(regionIdRaw)
      if (r?.id) return r
    } catch {
      // fall through → پایین
    }
  }
  const cc = ccRaw?.trim() || DEFAULT_REGION
  try {
    const r = await getRegion(cc)
    if (r?.id) return r
  } catch {
    return null
  }
  return null
}

async function fetchSuggestProducts(
  q: string,
  regionId: string,
  limit: number
): Promise<{ items: SuggestProduct[]; total: number }> {
  // جستجوی متن آزاد native مدوسا + قیمت محاسبه‌شدهٔ همان ریجن (بدون قیمت خام).
  const data = await sdk.client.fetch<{ products: StoreProduct[]; count: number }>(
    "/store/products",
    {
      method: "GET",
      query: {
        q,
        limit: 20,
        offset: 0,
        region_id: regionId,
        fields: "+thumbnail,*variants.calculated_price",
      },
      cache: "no-store",
    }
  )

  const items: SuggestProduct[] = []
  for (const p of data.products || []) {
    const titleNorm = normalizeSearch(p.title || "")
    const handleNorm = normalizeSearch(p.handle || "")
    if (!titleNorm.includes(q) && !handleNorm.includes(q)) continue

    // قیمت دقیقاً همان منطق کارت فروشگاه (getProductPrice → cheapestPrice)؛
    // amount خام و currency_code یکسان با کارت — اصلاح A.
    let price: { amount: number; currency: string } | null = null
    try {
      const cheapest = getProductPrice({ product: p }).cheapestPrice
      if (
        cheapest &&
        typeof cheapest.calculated_price_number === "number" &&
        cheapest.currency_code
      ) {
        price = {
          amount: cheapest.calculated_price_number,
          currency: cheapest.currency_code,
        }
      }
    } catch {
      price = null
    }

    items.push({
      id: p.id,
      title: p.title || "",
      handle: p.handle || "",
      thumbnail: p.thumbnail ?? null,
      price,
    })
    if (items.length >= limit) break
  }

  return {
    items,
    total: typeof data.count === "number" ? data.count : items.length,
  }
}

async function fetchSuggestPosts(
  q: string
): Promise<{ items: SuggestPost[]; total: number }> {
  // ۵ پست بیشتر می‌گیریم تا بعد از فیلتر نرمال‌شدهٔ title/slug سقف ۳ پر شود.
  const query = new URLSearchParams({ q, sort: "newest", page: "1", limit: "10" })
  const data = await sdk.client.fetch<{ items?: BlogStoreItem[]; count?: number }>(
    `/store/blog/posts?${query.toString()}`,
    { cache: "no-store" }
  )

  const items: SuggestPost[] = []
  for (const p of data.items || []) {
    const titleNorm = normalizeSearch(p.title || "")
    const slugNorm = normalizeSearch(p.slug || "")
    if (!titleNorm.includes(q) && !slugNorm.includes(q)) continue
    items.push({
      id: p.id,
      title: p.title || "",
      handle: p.slug || "", // model بلاگ: slug (نه handle)
      thumbnail: p.cover_image ?? null, // model بلاگ: cover_image (نه thumbnail)
      published_at: p.published_at ?? null,
    })
    if (items.length >= MAX_POSTS) break
  }

  return {
    items,
    total: typeof data.count === "number" ? data.count : items.length,
  }
}

async function fetchSuggestCategories(q: string): Promise<{ items: SuggestCategory[] }> {
  type StoreCategory = HttpTypes.StoreProductCategory & {
    parent_category_id?: string | null
  }
  const data = await sdk.client.fetch<{ product_categories: StoreCategory[] }>(
    "/store/product-categories",
    {
      method: "GET",
      query: { q, limit: 10, offset: 0, fields: "id,name,handle,parent_category_id" },
      cache: "no-store",
    }
  )

  const items: SuggestCategory[] = []
  for (const c of data.product_categories || []) {
    const nameNorm = normalizeSearch(c.name || "")
    if (!nameNorm.includes(q)) continue
    items.push({
      id: c.id,
      name: c.name || "",
      handle: c.handle || "",
      parent_id: c.parent_category_id ?? null,
    })
    if (items.length >= MAX_CATEGORIES) break
  }

  return { items }
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams
  const rawQ = sp.get("q") ?? ""
  const regionIdRaw = sp.get("region_id")?.trim() || undefined
  const ccRaw = sp.get("cc")?.trim() || undefined
  const productsLimit = clampProductLimit(sp.get("limit"))

  if (rawQ.length > MAX_QUERY_LEN) {
    return json(
      { error: "query-too-long", message: "عبارت جستجو حداکثر ۶۰ کاراکتر است." },
      null,
      400
    )
  }

  const q = normalizeSearch(rawQ)
  if (q.length < MIN_QUERY_LEN) {
    return json(
      { error: "query-too-short", message: "حداقل ۲ کاراکتر وارد کنید." },
      null,
      400
    )
  }

  const region = await resolveRegion(regionIdRaw, ccRaw)
  const regionId = region?.id ?? null
  if (!regionId) {
    return json({ error: "region-not-found", message: "منطقهٔ فروش معتبر نیست." }, null)
  }

  // کلید کش شامل q نرمال‌شده + region_id (اصلاح D).
  const cacheKey = `${q}\u0000${regionId}`
  const hit = suggestCache.get(cacheKey)
  if (hit && Date.now() - hit.ts < CACHE_TTL_MS) {
    return json(hit.body, regionId)
  }

  const [productsRes, postsRes, catsRes] = await Promise.allSettled([
    fetchSuggestProducts(q, regionId, productsLimit),
    fetchSuggestPosts(q),
    fetchSuggestCategories(q),
  ])

  const body: SuggestBody = {
    q,
    region_id: regionId,
    products: productsRes.status === "fulfilled" ? productsRes.value.items : [],
    posts: postsRes.status === "fulfilled" ? postsRes.value.items : [],
    categories: catsRes.status === "fulfilled" ? catsRes.value.items : [],
    totals: {
      products: productsRes.status === "fulfilled" ? productsRes.value.total : 0,
      posts: postsRes.status === "fulfilled" ? postsRes.value.total : 0,
    },
  }

  suggestCache.set(cacheKey, { ts: Date.now(), body })
  if (suggestCache.size > CACHE_MAX_ENTRIES) {
    const oldestKey = suggestCache.keys().next().value
    if (oldestKey !== undefined) suggestCache.delete(oldestKey)
  }

  return json(body, regionId)
}