/**
 * G63-TOROB-1 — فید محصولات ترب (Product API v3).
 *
 * هر آیتم ترب = یک واریانت:
 *   page_unique = variant.id  ،  product_group_id = product.id
 * فقط واریانت‌های محصولات published و غیرحذف‌شده.
 * قیمت از calculated_price (region ایران / ارز irr) → تومان (toToman).
 *
 * مستندات: https://github.com/torob/Torob-Sync/blob/main/product_api_v3.md
 */
import { QueryContext } from "@medusajs/framework/utils"
import { normalizeImageUrl } from "../../modules/modules/media-utils"
import { getMediaPublicBase } from "../public-urls"
import { isTorobImageSchemeAllowed, toTorobImageUrl, toTorobImageLinks } from "./image-url"
import { TOROB_PAGE_SIZE, TOROB_SELLER_TRUNCATE, toToman, type TorobConfig } from "./config"

// ─── انواع خروجی ─────────────────────────────────────────────────────────────

export interface TorobProduct {
  page_unique: string // max 200
  page_url: string // max 1500 — مطلق
  title: string // max 500
  subtitle?: string // max 500
  product_group_id?: string // max 200
  current_price: number // همیشه integer تومان؛ 0 = رایگان/بی‌قیمت
  old_price?: number // فقط وقتی original > calculated
  availability: boolean // هرگز null
  category_name?: string // max 200
  image_links: string[] // مطلق؛ اولی تصویر اصلی (نه thumbnail)
  short_desc?: string // max 500
  spec: Record<string, string | number> // همیشه object (حداقل {})
  guarantee?: string // max 200
  date_added: string // ISO 8601
  date_updated?: string // ISO 8601
  seller_name?: string
  seller_city?: string
}

export type TorobWarningType = "no_image" | "no_price" | "out_of_stock"

export interface TorobWarning {
  type: TorobWarningType
  page_unique: string
}

export type TorobSort = "date_added_desc" | "date_updated_desc" | "product_id_desc"

export interface BuildFeedResult {
  pages: TorobProduct[]
  current_page: number
  total: number | null
  max_pages: number | null
  next_cursor: string | null
  warnings: TorobWarning[]
}

// ─── بدنهٔ درخواست (اعتبارسنجی خالص) ─────────────────────────────────────────

export interface TorobRequestParseResult {
  mode?: "page_urls" | "page_uniques" | "page" | "cursor"
  data?:
    | { page_urls: string[] }
    | { page_uniques: string[] }
    | { page: number; sort: TorobSort }
    | { cursor: string; sort: "product_id_desc" }
  error?: string
}

const TOROB_SORTS: TorobSort[] = ["date_added_desc", "date_updated_desc", "product_id_desc"]

export function parseTorobRequestBody(body: unknown): TorobRequestParseResult {
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    return { error: "invalid request body" }
  }
  const b = body as Record<string, unknown>
  if (Object.keys(b).length === 0) {
    return { error: "request body is empty" }
  }

  const stringArray = (v: unknown): string[] | null => {
    if (
      !Array.isArray(v) ||
      v.length < 1 ||
      v.length > 100 ||
      !v.every((x) => typeof x === "string" && x.trim())
    ) {
      return null
    }
    return (v as string[]).map((s) => s.trim())
  }

  if (b.page_urls !== undefined) {
    const arr = stringArray(b.page_urls)
    if (!arr) return { error: "page_urls must be an array of 1-100 strings" }
    return { mode: "page_urls", data: { page_urls: arr } }
  }

  if (b.page_uniques !== undefined) {
    const arr = stringArray(b.page_uniques)
    if (!arr) return { error: "page_uniques must be an array of 1-100 strings" }
    return { mode: "page_uniques", data: { page_uniques: arr } }
  }

  if (b.cursor !== undefined) {
    if (b.page !== undefined || b.limit !== undefined || b.size !== undefined) {
      return { error: "cursor mode must not include page, limit or size" }
    }
    if (b.sort !== "product_id_desc") {
      return { error: "sort parameter is not valid for cursor mode" }
    }
    if (typeof b.cursor !== "string" || !b.cursor) {
      return { error: "cursor must be a non-empty string" }
    }
    return { mode: "cursor", data: { cursor: b.cursor, sort: "product_id_desc" } }
  }

  if (b.page !== undefined) {
    const sort = b.sort
    if (typeof sort !== "string" || !sort) {
      return { error: "sort parameter is not provided" }
    }
    if (!(TOROB_SORTS as string[]).includes(sort)) {
      return { error: "sort parameter is not valid" }
    }
    const page = Number(b.page)
    if (!Number.isInteger(page) || page < 1) {
      return { error: "page must be an integer greater than or equal to 1" }
    }
    return { mode: "page", data: { page, sort: sort as TorobSort } }
  }

  return { error: "invalid request body" }
}

// ─── پارس URL صفحهٔ محصول ────────────────────────────────────────────────────

export interface ParsedPageUrl {
  handle: string
  v_id?: string
}

export function parsePageUrl(raw: string): ParsedPageUrl | null {
  let u: URL
  try {
    u = new URL(raw)
  } catch {
    return null
  }
  const parts = u.pathname.split("/").filter(Boolean)
  const idx = parts.findIndex((p) => p === "products" || p === "product")
  if (idx === -1 || idx + 1 >= parts.length) return null
  const handle = parts[idx + 1]
  if (!handle) return null
  const v_id = u.searchParams.get("v_id") || undefined
  return { handle, v_id }
}

// ─── توابع خالص نگاشت ────────────────────────────────────────────────────────

export function truncate(value: unknown, max: number): string {
  const s = String(value ?? "")
  return s.length > max ? s.slice(0, max) : s
}

/** دسترس‌بودن یک واریانت (همان قاعدهٔ تلگرام). */
export function variantIsAvailable(variant: any): boolean {
  if (!variant) return false
  if (variant.manage_inventory === false) return true
  if (variant.allow_backorder === true) return true
  return Number(variant.inventory_quantity ?? 0) > 0
}

function toIso(value: unknown): string | null {
  if (typeof value !== "string" && !(value instanceof Date)) return null
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return null
  return d.toISOString()
}

function parentOf(category: any): any {
  const p = category?.parent_category
  return Array.isArray(p) ? p[0] || null : p || null
}

function categoryDepth(category: any): number {
  let depth = 0
  let p = parentOf(category)
  const seen = new Set<string>()
  while (p && p.id && !seen.has(p.id)) {
    seen.add(p.id)
    depth++
    p = parentOf(p)
  }
  return depth
}

/** عمیق‌ترین دسته (برگ). */
function deepestCategoryName(categories: any): string | null {
  if (!Array.isArray(categories) || categories.length === 0) return null
  let best: any = null
  let bestDepth = -1
  for (const c of categories) {
    const d = categoryDepth(c)
    if (d > bestDepth) {
      bestDepth = d
      best = c
    }
  }
  return typeof best?.name === "string" && best.name ? best.name : null
}

function resolveShortDesc(product: any): string {
  const meta =
    product?.metadata && typeof product.metadata === "object"
      ? (product.metadata as Record<string, unknown>)
      : {}
  const candidate = [meta.short_description, meta.shortDescription, meta.subtitle, product?.subtitle]
    .map((c) => (typeof c === "string" ? c.trim() : ""))
    .find(Boolean)
  if (candidate) return candidate
  if (typeof product?.description === "string" && product.description) {
    const stripped = product.description
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/\s+/g, " ")
      .trim()
    if (stripped) return stripped.split(/[.!?؟\n]/)[0] || stripped
  }
  return ""
}

function resolveGuarantee(product: any): string | null {
  const meta =
    product?.metadata && typeof product.metadata === "object"
      ? (product.metadata as Record<string, unknown>)
      : {}
  return typeof meta.guarantee === "string" && meta.guarantee.trim()
    ? meta.guarantee.trim()
    : null
}

/** spec: ویژگی‌های واریانت (رنگ/سایز) + metadata.spec اختیاری. */
export function buildSpec(product: any, variant: any): Record<string, string | number> {
  const spec: Record<string, string | number> = {}
  const titleByValue: Record<string, string> = {}
  for (const opt of product?.options || []) {
    const title = typeof opt?.title === "string" && opt.title ? opt.title : null
    for (const val of opt?.values || []) {
      const v = typeof val?.value === "string" ? val.value : null
      if (title && v) titleByValue[v] = title
    }
  }
  for (const o of variant?.options || []) {
    const v = typeof o?.value === "string" && o.value ? o.value : null
    if (!v) continue
    const key = titleByValue[v] || "option"
    spec[String(key).slice(0, 60)] = String(v).slice(0, 200)
  }

  const meta =
    product?.metadata && typeof product.metadata === "object"
      ? (product.metadata as Record<string, unknown>)
      : {}
  const specRaw = meta.spec
  if (specRaw && typeof specRaw === "object" && !Array.isArray(specRaw)) {
    for (const [k, v] of Object.entries(specRaw as Record<string, unknown>)) {
      if (Object.keys(spec).length >= 30) break
      const val = typeof v === "string" || typeof v === "number" ? v : String(v ?? "")
      spec[String(k).slice(0, 60)] =
        typeof val === "string" ? val.slice(0, 200) : (val as number)
    }
  }
  return spec
}

function productPath(prefix: string): string {
  const p = String(prefix || "/ir/products/")
  const withLead = p.startsWith("/") ? p : `/${p}`
  return withLead.endsWith("/") ? withLead : `${withLead}/`
}

/**
 * نگاشت یک واریانت → آیتم ترب.
 * خروجی: current_price همیشه عدد (0 اگر بی‌قیمت)، availability همیشه boolean.
 */
export function mapVariantToTorobProduct(
  product: any,
  variant: any,
  config: TorobConfig
): { product: TorobProduct; warnings: TorobWarning[] } {
  const warnings: TorobWarning[] = []
  const pageUnique = truncate(variant?.id || "", 200)
  const handle =
    typeof product?.handle === "string" && product.handle ? product.handle : product?.id || ""

  const priceRaw = variant?.calculated_price
  const hasPrice =
    !!priceRaw &&
    priceRaw.calculated_amount != null &&
    Number.isFinite(Number(priceRaw.calculated_amount))
  const calculatedRaw = hasPrice ? Number(priceRaw.calculated_amount) : NaN
  const originalRaw = hasPrice ? Number(priceRaw.original_amount) : NaN
  const hasOldPrice =
    Number.isFinite(originalRaw) && Number.isFinite(calculatedRaw) && originalRaw > calculatedRaw

  const currentPrice = hasPrice ? toToman(calculatedRaw, config.price_unit) : 0
  const availability = hasPrice && variantIsAvailable(variant)

  if (!hasPrice) warnings.push({ type: "no_price", page_unique: pageUnique })
  if (!variantIsAvailable(variant)) warnings.push({ type: "out_of_stock", page_unique: pageUnique })

  const storefront = config.storefront_url.replace(/\/+$/, "")
  const pageUrl = `${storefront}${productPath(config.product_path_prefix)}${handle}?v_id=${encodeURIComponent(
    variant?.id || ""
  )}`

  // تصاویر: مرتب با rank، مطلق؛ اگر خالی بود فقط thumbnail به‌عنوان fallback.
  // G63-TOROB-4-IMG: ترتیب مهم است — ابتدا طرح‌های خطرناک روی ورودی خام رد
  // می‌شوند، سپس normalizeImageUrl (نسبی→مطلق + /static) و در نهایت
  // toTorobImageUrl (encode سخت‌گیرانه). normalizeImageUrl می‌تواند
  // "javascript:alert(1)" را به یک https URL جعلی تبدیل کند، بنابراین بررسی
  // طرح باید قبل از آن روی ورودی خام انجام شود.
  const mediaBase = getMediaPublicBase()
  const rawImageUrls: string[] = [...(product?.images || [])]
    .slice()
    .sort((a: any, b: any) => (a?.rank ?? 0) - (b?.rank ?? 0))
    .map((i: any) => (typeof i?.url === "string" ? i.url.trim() : ""))
    .filter((u: string) => isTorobImageSchemeAllowed(u))
    .map((u: string) => normalizeImageUrl(u, mediaBase))
    .filter(Boolean) as string[]
  let imageLinks = toTorobImageLinks(rawImageUrls, mediaBase).slice(0, 6)
  if (imageLinks.length === 0 && product?.thumbnail) {
    const thumbRaw = typeof product.thumbnail === "string" ? product.thumbnail.trim() : ""
    if (isTorobImageSchemeAllowed(thumbRaw)) {
      const thumb = toTorobImageUrl(normalizeImageUrl(thumbRaw, mediaBase), mediaBase)
      if (thumb) imageLinks = [thumb]
    }
  }
  if (imageLinks.length === 0) warnings.push({ type: "no_image", page_unique: pageUnique })

  const shortDesc = resolveShortDesc(product)
  const guarantee = resolveGuarantee(product)

  const out: TorobProduct = {
    page_unique: pageUnique,
    page_url: truncate(pageUrl, 1500),
    title: truncate(product?.title || "", 500),
    current_price: currentPrice,
    availability,
    image_links: imageLinks.map((u: string) => truncate(u, 1000)),
    spec: {},
    date_added: toIso(product?.created_at) || new Date(0).toISOString(),
  }

  const subtitle = product?.subtitle
  if (typeof subtitle === "string" && subtitle.trim()) {
    out.subtitle = truncate(subtitle, 500)
  }
  if (product?.id) out.product_group_id = truncate(product.id, 200)
  if (hasOldPrice) out.old_price = toToman(originalRaw, config.price_unit)
  const catName = deepestCategoryName(product?.categories)
  if (catName) out.category_name = truncate(catName, 200)
  if (shortDesc) out.short_desc = truncate(shortDesc, 500)
  out.spec = buildSpec(product, variant)
  if (guarantee) out.guarantee = truncate(guarantee, 200)
  const updated = toIso(product?.updated_at)
  if (updated && updated !== out.date_added) out.date_updated = updated
  if (config.seller_name) out.seller_name = truncate(config.seller_name, TOROB_SELLER_TRUNCATE)
  if (config.seller_city) out.seller_city = truncate(config.seller_city, TOROB_SELLER_TRUNCATE)

  return { product: out, warnings }
}

// ─── ساخت فید (query.graph + فلَت واریانت‌ها) ─────────────────────────────────

export interface FeedEntry {
  product: any
  variant: any
}

/** فقط واریانت‌های محصولات published و غیرحذف‌شده. */
export function flattenFeedEntries(products: any[]): FeedEntry[] {
  const out: FeedEntry[] = []
  for (const p of products || []) {
    if (!p || p.deleted_at || p.status !== "published") continue
    for (const v of p.variants || []) {
      if (v && v.id) out.push({ product: p, variant: v })
    }
  }
  return out
}

function tsOf(value: unknown): number {
  const d = value instanceof Date ? value : new Date(String(value ?? ""))
  return Number.isNaN(d.getTime()) ? 0 : d.getTime()
}

export function sortFeedEntries(entries: FeedEntry[], sort: TorobSort): void {
  entries.sort((a, b) => {
    if (sort === "product_id_desc") {
      // ULID — مرتب‌سازی رشته‌ای معادل ترتیب زمانی
      return a.variant.id < b.variant.id ? 1 : a.variant.id > b.variant.id ? -1 : 0
    }
    const key = sort === "date_updated_desc" ? "updated_at" : "created_at"
    const diff = tsOf(b.product[key]) - tsOf(a.product[key])
    if (diff !== 0) return diff
    return a.variant.id < b.variant.id ? 1 : a.variant.id > b.variant.id ? -1 : 0
  })
}

export interface BuildFeedOptions {
  config: TorobConfig
  mode: "all" | "page_urls" | "page_uniques" | "page" | "cursor"
  sort?: TorobSort
  page?: number
  cursor?: string
  pageSize?: number
  pageUrls?: string[]
  pageUniques?: string[]
  regionId?: string
  currencyCode?: string
}

const PRODUCT_FIELDS = [
  "id",
  "title",
  "handle",
  "subtitle",
  "description",
  "thumbnail",
  "status",
  "created_at",
  "updated_at",
  "metadata",
  "images.url",
  "images.rank",
  "categories.name",
  "categories.handle",
  "categories.parent_category.id",
  "options.title",
  "options.values.value",
  "variants.id",
  "variants.title",
  "variants.sku",
  "variants.manage_inventory",
  "variants.allow_backorder",
  "variants.inventory_quantity",
  "variants.options.value",
  "variants.calculated_price.calculated_amount",
  "variants.calculated_price.original_amount",
  "variants.calculated_price.currency_code",
]

async function resolveRegion(query: any): Promise<{ regionId?: string; currencyCode?: string }> {
  try {
    const res = await query.graph({
      entity: "region",
      fields: ["id", "currency_code"],
      pagination: { take: 3 },
    })
    const regions = res.data || []
    const irr = regions.find(
      (r: any) => String(r.currency_code || "").toLowerCase() === "irr"
    )
    const region = irr || regions[0]
    return { regionId: region?.id, currencyCode: region?.currency_code || "irr" }
  } catch {
    return { currencyCode: "irr" }
  }
}

/**
 * ساخت فید ترب.
 *  - page/cursor: روی واریانت‌ها؛ هر صفحه دقیقاً pageSize (پیش‌فرض ۱۰۰).
 *  - cursor mode: total/max_pages = null؛ next_cursor بعد از آخرین آیتم؛
 *    اگر cursor یافت نشود، از ابتدای لیست شروع می‌شود.
 *  - page_urls/page_uniques: بدون صفحه‌بندی؛ total=تعداد یافت‌شده، max_pages=1.
 */
export async function buildTorobFeed(
  query: any,
  opts: BuildFeedOptions
): Promise<BuildFeedResult> {
  const { config } = opts
  const pageSize =
    opts.pageSize && opts.pageSize >= 1 ? Math.floor(opts.pageSize) : TOROB_PAGE_SIZE
  const { regionId, currencyCode } = await resolveRegion(query)

  const res = await query.graph({
    entity: "product",
    fields: PRODUCT_FIELDS,
    filters: { status: "published" },
    pagination: { take: 100000 },
    context: {
      variants: {
        calculated_price: QueryContext({ region_id: regionId, currency_code: currencyCode }),
      },
    },
  })

  let entries = flattenFeedEntries(res.data || [])

  if (opts.mode === "page_urls") {
    const byHandle = new Map<string, string | undefined>()
    for (const u of opts.pageUrls || []) {
      const parsed = parsePageUrl(u)
      if (parsed) byHandle.set(parsed.handle, parsed.v_id)
    }
    entries = entries.filter((e) => {
      const h = e.product?.handle || e.product?.id
      if (!byHandle.has(h)) return false
      const vId = byHandle.get(h)
      return vId ? e.variant.id === vId : true
    })
  } else if (opts.mode === "page_uniques") {
    const ids = new Set(opts.pageUniques || [])
    entries = entries.filter((e) => ids.has(e.variant.id))
  } else if (opts.sort) {
    sortFeedEntries(entries, opts.sort)
  }

  let slice: FeedEntry[]
  let currentPage: number
  let total: number | null
  let maxPages: number | null
  let nextCursor: string | null

  if (opts.mode === "cursor" && opts.cursor != null) {
    const idx = entries.findIndex((e) => e.variant.id === opts.cursor)
    const start = idx === -1 ? 0 : idx + 1
    slice = entries.slice(start, start + pageSize)
    currentPage = 1
    total = null
    maxPages = null
    nextCursor =
      entries.length > start + slice.length && slice.length > 0
        ? slice[slice.length - 1].variant.id
        : null
  } else if (opts.mode === "page") {
    const page = opts.page && opts.page >= 1 ? opts.page : 1
    const skip = (page - 1) * pageSize
    slice = entries.slice(skip, skip + pageSize)
    currentPage = page
    total = entries.length
    maxPages = total === 0 ? 1 : Math.ceil(total / pageSize)
    nextCursor = null
  } else {
    // page_urls / page_uniques
    slice = entries
    currentPage = 1
    total = entries.length
    maxPages = 1
    nextCursor = null
  }

  const warnings: TorobWarning[] = []
  const pages: TorobProduct[] = slice.map((e) => {
    const mapped = mapVariantToTorobProduct(e.product, e.variant, config)
    warnings.push(...mapped.warnings)
    return mapped.product
  })

  return {
    pages,
    current_page: currentPage,
    total,
    max_pages: maxPages,
    next_cursor: nextCursor,
    warnings,
  }
}