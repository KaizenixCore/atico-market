/**
 * K2 — ساخت سند دانش (kb_document) از یک محصول Medusa.
 *
 * این فایل «تابع خالص» است: هیچ DB، هیچ Medusa container، هیچ شبکه‌ای
 * در آن نیست. ورودی: یک snapshot ساده از محصول (+ قیمت/موجودی که بیرون
 * از این فایل از ماژول‌های Medusa خوانده می‌شود). خروجی: فیلدهای آمادهٔ
 * ذخیره در `kb_document`.
 *
 * چرا خالص؟ چون (۱) قابل تست unit بدون DB است و (۲) تضمین می‌کند
 * محتوای ذخیره‌شده و `content_hash` همیشه از یک منبع واحد بیایند.
 *
 * منبع محتوا: `product.description` در Medusa خالی است و محتوای واقعی
 * در `product.metadata` قرار دارد (short_description, faq, pros, cons,
 * key_features, highlights, brand, brand_name). این تابع هر دو را
 * می‌خواند و یک متن یکپارچه می‌سازد.
 */

import {
  buildSearchText,
  computeContentHash,
  normalizeFa,
  normalizeFaEntries,
  normalizeFaList,
  type KbFaEntry,
} from "./pure"
import {
  extractProductAttributes,
  type ProductAttributes,
} from "./product-attributes"

/** حداکثر طول slug. */
const SLUG_MAX_LENGTH = 120

/** ورودی سادهٔ محصول (بدون وابستگی به تایپ‌های Medusa). */
export interface ProductDocInput {
  id: string
  title: string
  handle?: string | null
  subtitle?: string | null
  description?: string | null
  thumbnail?: string | null
  status?: string | null
  metadata?: Record<string, unknown> | null
  categories?: ReadonlyArray<{ name?: string | null; handle?: string | null }> | null
  tags?: ReadonlyArray<{ value?: string | null }> | null
  sku?: string | null
  /** قیمت پایه از pricing module (کوچک‌ترین واحد ارز) — null اگر نبود. */
  price_amount?: number | null
  currency_code?: string | null
  /** موجودی — در K2 فعلاً null. */
  stock_quantity?: number | null
  /** آدرس کامل storefront. */
  product_url?: string | null
}

/** خروجی آمادهٔ ذخیره در kb_document. */
export interface ProductDoc {
  source: "product"
  source_id: string
  title: string
  slug: string
  body: string
  search_text: string
  content_hash: string
  fa: KbFaEntry[]
  tags: string[]
  categories: string[]
  brand: string | null
  sku: string | null
  handle: string | null
  product_url: string | null
  thumbnail: string | null
  price_amount: number | null
  currency_code: string | null
  stock_quantity: number | null
  attributes: ProductAttributes
}

/** metadata را به یک شیء ساده تبدیل می‌کند (بدون null/undefined). */
function readMetadata(
  metadata: Record<string, unknown> | null | undefined
): Record<string, unknown> {
  if (!metadata || typeof metadata !== "object") {
    return {}
  }

  return metadata
}

/** یک مقدار متنی از metadata (اگر رشته باشد). */
function readString(
  metadata: Record<string, unknown>,
  key: string
): string | null {
  const value = metadata[key]

  if (typeof value !== "string") {
    return null
  }

  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

/**
 * یک لیست رشته‌ای از metadata.
 *
 * می‌تواند آرایه‌ای از رشته باشد یا آرایه‌ای از آبجکت با فیلد
 * `label` / `value` / `text` (مثل highlights) — هر دو حالت پشتیبانی می‌شود.
 */
function readStringList(
  metadata: Record<string, unknown>,
  key: string
): string[] {
  const value = metadata[key]

  if (!Array.isArray(value)) {
    return []
  }

  const out: string[] = []

  for (const item of value) {
    if (typeof item === "string") {
      out.push(item)
      continue
    }

    if (item && typeof item === "object") {
      const record = item as Record<string, unknown>
      for (const field of ["label", "value", "text", "title"]) {
        if (typeof record[field] === "string") {
          out.push(record[field] as string)
          break
        }
      }
    }
  }

  return out
}

/**
 * ساخت slug پایدار از handle.
 *
 * اگر handle نبود، از عنوان ساخته می‌شود. چون slug در `kb_document`
 * ایندکس یکتا دارد، هر slug باید به یک سند اشاره کند — پس prefix
 * `product-` همراه handle می‌آید تا با اسلاگ‌های دستی (manual) تداخل
 * نکند.
 */
export function buildProductSlug(input: {
  id: string
  handle?: string | null
  title?: string | null
}): string {
  const handle = normalizeFa(input.handle ?? "")
  const title = normalizeFa(input.title ?? "")

  // بدون handle و بدون عنوان: خودِ id به‌صورت خام استفاده می‌شود. چون id
  // در Medusa یکتا و از قبل URL-safe است، دست‌کاری‌اش می‌تواند باعث
  // برخورد با سند دیگر شود (و slug ایندکس یکتا دارد).
  if (!handle && !title) {
    return `product-${input.id}`
  }

  const raw = handle || title

  const base = raw
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_MAX_LENGTH)
    .replace(/-+$/g, "")

  return `product-${base || input.id}`
}

/**
 * برچسب‌های متنی metadata (key_features / pros / cons / highlights).
 * خروجی: لیست سطرهای آمادهٔ body.
 */
function buildLabelSections(metadata: Record<string, unknown>): string[] {
  const sections: string[] = []

  const keyFeatures = normalizeFaList(readStringList(metadata, "key_features"))
  if (keyFeatures.length > 0) {
    sections.push(
      `ویژگی‌های کلیدی:\n${keyFeatures.map((f) => `- ${f}`).join("\n")}`
    )
  }

  const pros = normalizeFaList(readStringList(metadata, "pros"))
  if (pros.length > 0) {
    sections.push(`مزایا:\n${pros.map((p) => `- ${p}`).join("\n")}`)
  }

  const cons = normalizeFaList(readStringList(metadata, "cons"))
  if (cons.length > 0) {
    sections.push(`معایب:\n${cons.map((c) => `- ${c}`).join("\n")}`)
  }

  const highlights = normalizeFaList(readStringList(metadata, "highlights"))
  if (highlights.length > 0) {
    sections.push(
      `نکات کلیدی:\n${highlights.map((h) => `- ${h}`).join("\n")}`
    )
  }

  return sections
}

/**
 * متن‌هایی که برای استخراج قاعده‌محور attributes استفاده می‌شوند.
 *
 * عمداً همهٔ متن‌های توصیفی محصول در این corpus می‌آیند (نه فقط عنوان)،
 * چون مثلاً نوع پوست فقط در short_description ذکر شده است.
 */
function buildAttributeCorpus(input: ProductDocInput): string[] {
  const metadata = readMetadata(input.metadata)

  const texts: string[] = []

  for (const value of [
    input.title,
    input.subtitle,
    input.description,
    readString(metadata, "short_description"),
    readString(metadata, "product_type_label"),
  ]) {
    if (typeof value === "string" && value.length > 0) {
      texts.push(value)
    }
  }

  for (const key of ["key_features", "pros", "cons", "highlights"]) {
    texts.push(...readStringList(metadata, key))
  }

  for (const entry of normalizeFaEntries(metadata.faq)) {
    texts.push(entry.question, entry.answer)
  }

  return texts
}

/**
 * ساخت body (توضیحات) سند.
 *
 * ترتیب بخش‌ها ثابت است تا hash پایدار بماند:
 *   1) توضیح کوتاه (metadata.short_description یا product.description)
 *   2) متن اصلی (product.description) — اگر توضیح کوتاه نبود
 *   3) زیرعنوان (product.subtitle)
 *   4) بخش‌های key_features / pros / cons / highlights
 */
export function buildProductBody(input: ProductDocInput): string {
  const metadata = readMetadata(input.metadata)

  const parts: string[] = []

  const shortDescription = readString(metadata, "short_description")
  const mainDescription = normalizeFa(input.description ?? "")

  if (shortDescription) {
    parts.push(shortDescription)
  }

  if (mainDescription && mainDescription !== normalizeFa(shortDescription ?? "")) {
    parts.push(mainDescription)
  }

  const subtitle = normalizeFa(input.subtitle ?? "")
  if (subtitle) {
    parts.push(subtitle)
  }

  parts.push(...buildLabelSections(metadata))

  return parts.join("\n\n").trim()
}

/**
 * ساخت سند کامل دانش از یک محصول.
 *
 * ⚠️ این تابع `async` است چون `computeContentHash` از Web Crypto API
 * استفاده می‌کند (همان الگوی K1) — ولی هیچ I/O انجام نمی‌دهد.
 */
export async function buildProductDoc(
  input: ProductDocInput
): Promise<ProductDoc> {
  const metadata = readMetadata(input.metadata)

  // عنوان محصول «خام» نگه داشته می‌شود (فقط trim) — همان چیزی که کاربر در
  // فروشگاه می‌بیند. نرمال‌سازی (تبدیل ارقام فارسی به لاتین، حذف نیم‌فاصله)
  // فقط داخل `search_text`/hash انجام می‌شود تا متن قابل جست‌وجو یکتا و
  // پایدار بماند.
  const title = (input.title ?? "").trim() || input.id
  const body = buildProductBody(input)

  const brand =
    readString(metadata, "brand_name") ?? readString(metadata, "brand")

  const categories = normalizeFaList(
    (input.categories ?? [])
      .map((c) => c?.name ?? "")
      .filter((name) => typeof name === "string" && name.length > 0)
  )

  const tags = normalizeFaList(
    (input.tags ?? [])
      .map((t) => t?.value ?? "")
      .filter((value) => typeof value === "string" && value.length > 0)
  )

  const fa = normalizeFaEntries(metadata.faq)

  const attributes = extractProductAttributes(buildAttributeCorpus(input))

  const searchText = buildSearchText({
    title,
    body,
    brand,
    categories,
    tags,
    fa,
    attributes: attributes as unknown as Record<string, unknown>,
  })

  const contentHash = await computeContentHash({
    source: "product",
    sourceId: input.id,
    searchText,
  })

  return {
    source: "product",
    source_id: input.id,
    title,
    slug: buildProductSlug({
      id: input.id,
      handle: input.handle ?? null,
      title: input.title ?? null,
    }),
    body,
    search_text: searchText,
    content_hash: contentHash,
    fa,
    tags,
    categories,
    brand: brand ?? null,
    sku: input.sku ?? null,
    handle: input.handle ?? null,
    product_url: input.product_url ?? null,
    thumbnail: input.thumbnail ?? null,
    price_amount:
      typeof input.price_amount === "number" && Number.isFinite(input.price_amount)
        ? input.price_amount
        : null,
    currency_code: input.currency_code ?? null,
    stock_quantity:
      typeof input.stock_quantity === "number" &&
      Number.isFinite(input.stock_quantity)
        ? input.stock_quantity
        : null,
    attributes,
  }
}
