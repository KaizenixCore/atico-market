import { getHomeAmazingOffers } from "@lib/data/content"
import { listProducts } from "@lib/data/products"
import { getRegion } from "@lib/data/regions"
import { ProductOfferGrid, type OfferProduct } from "./product-offer-grid"
import { getPublicBackendUrl } from "@lib/public-urls"

const BACKEND_URL = getPublicBackendUrl()
const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY || ""

/**
 * Computes the discount % (highest-difference variant).
 *
 * - `requireSale=true` (auto mode): only products with an ACTIVE sale price
 *   list qualify (calc < original). Non-sale products → null (filtered out).
 * - `requireSale=false` (manual mode): the admin explicitly picked these
 *   products — they render even without a backend sale list. When no active
 *   sale exists, discount = 0.
 *
 * (این لایه داده باقی می‌ماند همان‌طور که در d7288b4 اصلاح شد — AMENDMENT 3.)
 */

interface OfferInternal {
  product: any
  discountPercent: number
  originalPriceNumber: number
  salePriceNumber: number
  rating: number | null
  reviewCount: number | null
}
function toOffer(
  product: any,
  base: number | null,
  sale: number | null,
  requireSale: boolean
): OfferInternal | null {
  const original = base ?? 0
  const calc = sale ?? base ?? 0
  if (!original || !calc) return null
  if (requireSale && calc >= original) return null

  const discountPercent = calc < original ? Math.round(((original - calc) / original) * 100) : 0

  const meta = product.metadata || {}
  const ratingRaw = Number(meta.rating)
  const rating = Number.isFinite(ratingRaw) && ratingRaw > 0 ? Math.max(0, Math.min(5, ratingRaw)) : null
  const rcRaw = Number(meta.review_count)
  const reviewCount = Number.isFinite(rcRaw) && rcRaw > 0 ? Math.round(rcRaw) : null

  return {
    product,
    discountPercent,
    originalPriceNumber: original,
    salePriceNumber: calc,
    rating,
    reviewCount,
  }
}

/**
 * Product-level sale window (ISO ms or null). Populated by the backend route
 * from product.metadata.sale_starts_at / sale_ends_at. (d7288b4 — untouched.)
 */
function saleWindowOf(p: any): { start: number | null; end: number | null } {
  const parseTs = (v: unknown): number | null => {
    if (typeof v !== "string" || v.trim() === "") return null
    const t = Date.parse(v)
    return Number.isFinite(t) ? t : null
  }
  return { start: parseTs(p.sale_starts_at), end: parseTs(p.sale_ends_at) }
}

/**
 * Auto mode — products with an active sale price list that are also inside
 * their own sale window AND overlapping the section's display window.
 * Source: /store/filtered-products?on_sale=true (backend already intersects the
 * product's sale window with NOW; extra checks here are a client-side guard + the
 * section-window overlap). E1 fallback: [] on error. (d7288b4 — untouched.)
 */
async function resolveAuto(
  countryCode: string,
  maxItems: number,
  sectionEndAt?: string
): Promise<OfferInternal[]> {
  try {
    const region = await getRegion(countryCode)
    const res = await fetch(`${BACKEND_URL}/store/filtered-products?on_sale=true&limit=50&offset=0`, {
      headers: { "x-publishable-api-key": PUBLISHABLE_KEY, "x-region-id": region?.id || "" },
      cache: "no-store",
    })
    if (!res.ok) return []
    const { products = [] } = (await res.json()) as { products: any[] }
    const now = Date.now()
    const sectionEndMs = sectionEndAt ? Date.parse(sectionEndAt) : null
    const offers: OfferInternal[] = []
    for (const p of products) {
      const v0 = p.variants?.[0]
      const calc = v0?.calculated_price?.calculated_amount ?? null
      const orig = v0?.calculated_price?.original_amount ?? null

      // ۱) پنجرهٔ خود محصول باید NOW را شامل باشد
      const win = saleWindowOf(p)
      if (win.start !== null && now < win.start) continue
      if (win.end !== null && now > win.end) continue
      // ۲) هم‌پوشانی با پنجرهٔ بخش: شروع محصول نباید بعد از پایان بخش باشد
      if (win.start !== null && sectionEndMs !== null && win.start > sectionEndMs) continue

      const offer = toOffer(p, orig, calc, true)
      if (offer) offers.push(offer)
    }
    // Sort by highest discount % desc → cap at maxItems.
    return offers.sort((a, b) => b.discountPercent - a.discountPercent).slice(0, maxItems)
  } catch {
    return []
  }
}

/** Manual mode — ids in the given order (capped at max_items). */
async function resolveManual(
  countryCode: string,
  ids: string[],
  maxItems: number
): Promise<OfferInternal[]> {
  if (ids.length === 0) return []
  const wants = new Map(ids.slice(0, maxItems).map((id, i) => [id, i]))
  try {
    const { response } = await listProducts({
      pageParam: 1,
      queryParams: {
        id: ids.slice(0, maxItems),
        limit: maxItems,
        fields:
          "*variants.calculated_price,+variants.inventory_quantity,+variants.manage_inventory,*variants.images,*variants.options,+metadata,+images",
      },
      countryCode,
    })
    const offers: OfferInternal[] = []
    for (const p of response.products as any[]) {
      const v0 = (p.variants as any[])?.find((v) => v.calculated_price) || p.variants?.[0]
      const calc = v0?.calculated_price?.calculated_amount ?? null
      const orig = v0?.calculated_price?.original_amount ?? null
      const offer = toOffer(p, orig, calc, false)
      if (offer) offers.push(offer)
    }
    return offers.sort((a, b) => (wants.get(a.product.id) ?? 99) - (wants.get(b.product.id) ?? 99))
  } catch {
    return []
  }
}

/** تبدیل thumbnail/تصویر محصول به URL مطلقِ مجازِ <Image> (اگر موجود نبود → ""). */
function resolveThumb(p: any): string {
  const raw =
    p.thumbnail ||
    p.images?.[0]?.url ||
    p.variants?.[0]?.images?.[0]?.url ||
    (typeof p.metadata?.image === "string" ? p.metadata.image : "") ||
    ""
  if (!raw) return ""
  if (/^https?:\/\//.test(raw)) return raw.replace(/^https?:\/\/localhost(?::\d+)?/i, BACKEND_URL)
  return raw.startsWith("/") ? `${BACKEND_URL}${raw}` : `${BACKEND_URL}/${raw}`
}

/** دسته‌بندی تب از عنوان/handle و metadata.product_type_label. */
function deriveCategory(p: any): string {
  const words = `${p.title || ""} ${p.handle || ""}`
  const ptype = String(p.metadata?.product_type_label || "")
  const big = `${words} ${ptype}`
  if (/تلویزیون/.test(big)) return "tv"
  if (/یخچال/.test(big)) return "refrigerator"
  if (/لباسشویی|ظرفشویی/.test(big)) return "washing"
  return "kitchen"
}

/** تبدیل دادهٔ خام/قیمت به ساختار ارائه‌ای کارت (قیمت به تومان برای نمایش). */
function toCard(o: OfferInternal): OfferProduct {
  const product = o.product
  const meta = product.metadata || {}
  const v0 = product.variants?.[0]

  const modelRaw = typeof meta.model === "string" ? meta.model : ""
  const variantTitle = v0?.title && v0.title !== "پیش‌فرض" ? v0.title : ""
  const model = modelRaw || variantTitle || "نامشخص"

  // ══ REAL availability — MATCH the PDP's rule (templates/index.tsx:166), not seeded metadata ══
  //    inStock = variants.some(v => !v.manage_inventory || (v.inventory_quantity ?? 0) > 0)
  //    - unlimited (any manage_inventory === false) → «موجود» with NO count
  //    - real qty > 0 → green «موجود در انبار (n عدد)» with REAL sum
  //    - real qty === 0 → orange «ناموجود» + disabled add-to-cart
  //    - cannot determine (no variants) → hide the line entirely
  const variants = product.variants || []
  let realCount: number | null = null
  if (variants.length > 0) {
    const anyUnmanaged = variants.some((v: any) => v.manage_inventory === false)
    if (anyUnmanaged) {
      realCount = null // unlimited → «موجود» (null count, but we still show inStock=true/no count)
    } else {
      realCount = variants.reduce((sum: number, v: any) => sum + Number(v.inventory_quantity || 0), 0)
    }
  }
  // realCount: null + variants>0 = unlimited; null + variants=0 = undetermined (hide)
  const unlimited = variants.length > 0 && realCount === null
  const inStock = variants.length === 0 ? false : unlimited ? true : realCount! > 0

  return {
    id: product.id,
    handle: product.handle || product.id,
    title: product.title || "محصول",
    model,
    image: resolveThumb(product),
    price: o.salePriceNumber / 10,
    originalPrice: o.originalPriceNumber / 10,
    discount: o.discountPercent,
    rating: o.rating,
    reviewCount: o.reviewCount,
    inStock,
    // null count + variants>0 → show «موجود» (no number); null count + no variants → hide line
    stockCount: realCount,
    stockUnlimited: unlimited,
    category: deriveCategory(product),
    variantId: v0?.id,
    productVariants: (product.variants || []).map((v: any) => ({ id: v.id, product_id: v.product_id })),
  }
}

/** Amazing Offers — server wrapper that resolves settings + products. */
export default async function AmazingOffers({ countryCode }: { countryCode: string }) {
  const settings = await getHomeAmazingOffers()
  if (!settings) return null

  // E1: expired at SSR → hide the whole section.
  if (settings.sale_ends_at && new Date(settings.sale_ends_at).getTime() <= Date.now()) {
    return null
  }

  const maxItems = Math.min(12, Math.max(1, settings.max_items || 5))
  const offers =
    settings.selection_mode === "manual"
      ? await resolveManual(countryCode, settings.manual_product_ids, maxItems)
      : await resolveAuto(countryCode, maxItems, settings.sale_ends_at)

  if (offers.length === 0) {
    // R7-0.3 — never hide a configured+active section silently.
    console.warn(
      `[content] amazing_offers is enabled and its window is open, but resolved 0 eligible offers ` +
        `(selection_mode=${settings.selection_mode}, manual_ids=${settings.manual_product_ids.length}, ` +
        `sale_ends_at=${settings.sale_ends_at}). Rendered as hidden.`
    )
    return null
  }

  return (
    <ProductOfferGrid
      title={settings.title}
      subtitle={settings.subtitle}
      saleEndsAt={settings.sale_ends_at}
      products={offers.map(toCard)}
      panel={{
        eyebrow: settings.promo.eyebrow,
        heading1: settings.promo.heading_1,
        heading2: settings.promo.heading_2,
        subtitle: settings.promo.subtitle || settings.subtitle,
        image: settings.promo.image_url,
        ctaLabel: settings.promo.cta_label,
        ctaHref: settings.promo.cta_href,
      }}
    />
  )
}
