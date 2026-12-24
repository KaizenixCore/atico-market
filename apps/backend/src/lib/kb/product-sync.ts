/**
 * K2 — لایهٔ همگام‌سازی محصول ⇄ kb_document.
 *
 * این فایل «تنها منبع حقیقت» برای نوشتن سند محصول است: هم subscriber
 * (`src/subscribers/kb-product-sync.ts`) و هم اسکریپت backfill
 * (`src/scripts/backfill-kb-products.ts`) از همین توابع استفاده می‌کنند،
 * پس رفتار هر دو guaranteed-یکسان است.
 *
 * اصول:
 *  - داده فقط از ماژول‌های Medusa خوانده می‌شود (Modules.PRODUCT و
 *    Modules.PRICING) — هیچ SQL خامی در این مسیر وجود ندارد.
 *  - اگر hash سند موجود با hash جدید برابر بود → no-op (هیچ نوشتنی).
 *  - upsert: اگر سندی برای (source, source_id) نبود ساخته می‌شود، وگرنه
 *    به‌روزرسانی می‌شود (نه درج تکراری — ایندکس یکتای partial در DB
 *    هم این را تضمین می‌کند).
 *  - هیچ AI / embedding در این مسیر نیست.
 */

import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { KB_MODULE } from "../../modules/kb"
import {
  buildProductDoc,
  type ProductDoc,
  type ProductDocInput,
} from "./build-product-doc"
import { getStorefrontUrl } from "../public-urls"

/** واحد پول فروشگاه — همهٔ محصولات dev با همین واحد قیمت‌گذاری شده‌اند. */
const CURRENCY_CODE = "irr"

/** کد کشور storefront برای ساخت لینک محصول (همان `ir` که storefront استفاده می‌کند). */
const DEFAULT_COUNTRY_CODE = "ir"

/** نتیجهٔ یک همگام‌سازی. */
export interface ProductSyncResult {
  product_id: string
  /** "created" | "updated" | "unchanged" | "skipped" */
  action: "created" | "updated" | "unchanged" | "skipped"
  document_id: string | null
  reason?: string
}

/**
 * پیوند variant → price_set.
 *
 * رابطهٔ variant و price_set از طریق link module برقرار است و با
 * `relations` روی product قابل دریافت نیست (probe شد و خطا داد)، بنابراین
 * از `query.graph` استفاده می‌شود — همچنان از لایهٔ ماژول‌های Medusa،
 * نه SQL خام.
 */
interface VariantPricingLink {
  variant_id: string
  sku: string | null
  price_set_id: string | null
}

async function resolveVariantPricingLinks(
  container: MedusaContainer,
  productId: string
): Promise<VariantPricingLink[]> {
  const query = container.resolve(ContainerRegistrationKeys.QUERY) as any

  const { data } = await query.graph({
    entity: "product",
    fields: ["id", "variants.id", "variants.sku", "variants.price_set_link.price_set_id"],
    filters: { id: productId },
  })

  const product = Array.isArray(data) ? data[0] : data
  const variants: any[] = Array.isArray(product?.variants) ? product.variants : []

  return variants.map((variant: any) => ({
    variant_id: String(variant?.id ?? ""),
    sku: variant?.sku ? String(variant.sku) : null,
    price_set_id: variant?.price_set_link?.price_set_id
      ? String(variant.price_set_link.price_set_id)
      : null,
  }))
}

/**
 * قیمت پایهٔ محصول از pricing module.
 *
 * قیمت «فهرستی» (price_list_id IS NULL) مبنای قیمت سند است — همان
 * منطقی که storefront در grid محصولات استفاده می‌کند. قیمت‌های تخفیف
 * (price_list_id IS NOT NULL) عمداً نادیده گرفته می‌شوند چون بازهٔ
 * زمانی دارند و برای سند دانش، قیمت پایهٔ پایدار لازم است.
 *
 * اگر قیمتی پیدا نشد → null (چیزی حدس زده نمی‌شود).
 */
export async function resolveProductPrice(
  container: MedusaContainer,
  productId: string
): Promise<{ amount: number | null; currency_code: string | null }> {
  try {
    const pricing = container.resolve(Modules.PRICING) as any

    const links = await resolveVariantPricingLinks(container, productId)
    const priceSetIds = Array.from(
      new Set(links.map((l) => l.price_set_id).filter((id): id is string => !!id))
    )

    if (priceSetIds.length === 0) {
      return { amount: null, currency_code: null }
    }

    const prices = await pricing.listPrices({
      price_set_id: priceSetIds,
      currency_code: CURRENCY_CODE,
    })

    const amounts = (prices ?? [])
      .filter((price: any) => !price?.price_list_id)
      .map((price: any) => Number(price?.amount))
      .filter((amount: number) => Number.isFinite(amount) && amount > 0)

    if (amounts.length === 0) {
      return { amount: null, currency_code: null }
    }

    return { amount: Math.min(...amounts), currency_code: CURRENCY_CODE }
  } catch (err: any) {
    // قیمت یک فیلد اختیاری است — نبودش نباید کل sync را از کار بیندازد.
    console.warn(
      `[kb-product-sync] price lookup failed for ${productId}:`,
      err?.message || err
    )
    return { amount: null, currency_code: null }
  }
}

/**
 * خواندن محصول از Modules.PRODUCT و تبدیل آن به ورودی خالص buildProductDoc.
 */
export async function loadProductDocInput(
  container: MedusaContainer,
  productId: string
): Promise<ProductDocInput | null> {
  const productModule = container.resolve(Modules.PRODUCT) as any

  const [product] = await productModule.listProducts(
    { id: productId },
    { relations: ["variants", "categories", "tags"] }
  )

  if (!product) {
    return null
  }

  const variants: any[] = Array.isArray(product.variants) ? product.variants : []
  const sku = variants.find((v) => v?.sku)?.sku ?? null

  const price = await resolveProductPrice(container, productId)

  const handle = product.handle ?? null

  return {
    id: product.id,
    title: product.title ?? "",
    handle,
    subtitle: product.subtitle ?? null,
    description: product.description ?? null,
    thumbnail: product.thumbnail ?? null,
    status: product.status ?? null,
    metadata: (product.metadata as Record<string, unknown>) ?? null,
    categories: (product.categories ?? []).map((c: any) => ({
      name: c?.name ?? null,
      handle: c?.handle ?? null,
    })),
    tags: (product.tags ?? []).map((t: any) => ({ value: t?.value ?? null })),
    sku: sku ? String(sku) : null,
    price_amount: price.amount,
    currency_code: price.currency_code,
    // موجودی فعلاً null (طبق محدودهٔ K2).
    stock_quantity: null,
    product_url: handle
      ? `${getStorefrontUrl()}/${DEFAULT_COUNTRY_CODE}/products/${handle}`
      : null,
  }
}

/**
 * ساخت سند کامل از روی محصول (بدون نوشتن در DB).
 */
export async function buildDocForProduct(
  container: MedusaContainer,
  productId: string
): Promise<ProductDoc | null> {
  const input = await loadProductDocInput(container, productId)

  if (!input) {
    return null
  }

  return buildProductDoc(input)
}

/**
 * وضعیت editorial سند بر اساس وضعیت محصول.
 */
function mapStatus(productStatus: string | null | undefined): string {
  switch (productStatus) {
    case "published":
      return "published"
    case "draft":
      return "draft"
    default:
      return "archived"
  }
}

/**
 * تبدیل سند به payload قابل ذخیره در `kb_document`.
 *
 * فیلدهای null صریحاً null می‌شوند (نه undefined) تا UPDATE هر ستون را
 * کامل و قطعی کند — این تضمین می‌کند اگر محصولی قیمتش را از دست داد،
 * ستون هم پاک شود.
 */
function toDocumentPayload(
  doc: ProductDoc,
  productStatus: string | null | undefined
): Record<string, unknown> {
  return {
    source: doc.source,
    source_id: doc.source_id,
    content_hash: doc.content_hash,
    title: doc.title,
    slug: doc.slug,
    body: doc.body,
    search_text: doc.search_text,
    fa: doc.fa,
    tags: doc.tags,
    categories: doc.categories,
    brand: doc.brand,
    sku: doc.sku,
    handle: doc.handle,
    product_url: doc.product_url,
    thumbnail: doc.thumbnail,
    price_amount: doc.price_amount,
    currency_code: doc.currency_code,
    stock_quantity: doc.stock_quantity,
    attributes: doc.attributes,
    status: mapStatus(productStatus),
  }
}

/**
 * همگام‌سازی یک محصول با سند دانش.
 *
 * جریان:
 *   1) محصول از Modules.PRODUCT خوانده می‌شود (نه SQL).
 *   2) سند از روی محصول ساخته می‌شود (`buildProductDoc` — تابع خالص).
 *   3) سند موجود خوانده می‌شود (`findBySource`).
 *   4) اگر hash برابر بود → no-op (هیچ نوشتنی در DB).
 *   5) وگرنه upsert: update اگر وجود دارد، create اگر نبود.
 */
export async function syncProductToKb(
  container: MedusaContainer,
  productId: string
): Promise<ProductSyncResult> {
  const kb = container.resolve(KB_MODULE) as any

  const input = await loadProductDocInput(container, productId)

  if (!input) {
    return {
      product_id: productId,
      action: "skipped",
      document_id: null,
      reason: "product_not_found",
    }
  }

  const doc = await buildProductDoc(input)
  const existing = await kb.findBySource("product", productId)

  if (existing && existing.content_hash === doc.content_hash) {
    // محتوا تغییری نکرده — هیچ نوشتنی انجام نمی‌شود (idempotency).
    return {
      product_id: productId,
      action: "unchanged",
      document_id: existing.id,
      reason: "hash_equal",
    }
  }

  const payload = toDocumentPayload(doc, input.status)

  if (existing) {
    // updateKbDocuments یک آرایهٔ آبجکت‌های دارای کلید اصلی می‌گیرد.
    const [updated] = await kb.updateKbDocuments([{ id: existing.id, ...payload }])

    return {
      product_id: productId,
      action: "updated",
      document_id: updated?.id ?? existing.id,
    }
  }

  // createKbDocuments هم آرایه می‌گیرد.
  const created = await kb.createKbDocuments([payload])
  const createdId = Array.isArray(created) ? created[0]?.id : created?.id

  return {
    product_id: productId,
    action: "created",
    document_id: createdId ?? null,
  }
}

/**
 * حذف نرم (soft-delete) سند دانش محصول.
 *
 * «deleted» در Medusa یعنی soft-delete است، پس سند دانش هم soft-delete
 * می‌شود (نه حذف فیزیکی) تا ایندکس یکتای partial آزاد شود و اگر محصول
 * دوباره restore شد، سند تازه ساخته شود.
 */
export async function softDeleteProductDocument(
  container: MedusaContainer,
  productId: string
): Promise<ProductSyncResult> {
  const kb = container.resolve(KB_MODULE) as any

  const existing = await kb.findBySource("product", productId)

  if (!existing) {
    return {
      product_id: productId,
      action: "skipped",
      document_id: null,
      reason: "no_document",
    }
  }

  await kb.softDeleteKbDocuments([existing.id])

  return {
    product_id: productId,
    action: "updated",
    document_id: existing.id,
    reason: "soft_deleted",
  }
}
