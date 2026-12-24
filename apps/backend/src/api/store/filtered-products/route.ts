import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { HttpTypes } from "@medusajs/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { Pool } from "pg"
import { normalizeBrand, tomanToStored } from "../../../lib/price-sale-info"
import { resolveCategoryScope } from "../../../lib/category-scope"
import { computeBestSellers } from "../../../lib/best-sellers-ranking"
import { normalizeImageUrl, getMediaPublicBase } from "../../../modules/modules/media-utils"

/**
 * GET /store/filtered-products?category_id=xxx&brand=...&price_min=...&price_max=...&attrs=attr1,attr2&sort=...
 *
 * Returns published products in the category (incl. subcategories) with
 * filtering by brand (metadata), price range, attribute values, plus sort.
 * Additive — does not modify any existing endpoint.
 */

/**
 * The product's OWN sale window from metadata (`sale_starts_at` / `sale_ends_at`,
 * ISO strings written by the admin discount flow). A product that explicitly
 * declares a window must only qualify for `on_sale` while it is in effect —
 * having an active sale price list alone is NOT enough (BUG-1 round-3).
 * Unset bounds → null (no constraint from that side).
 */
function saleWindowOf(p: { metadata: Record<string, unknown> | null }): { start: number | null; end: number | null } {
  const parseTs = (v: unknown): number | null => {
    if (typeof v !== "string" || v.trim() === "") return null
    const t = Date.parse(v)
    return Number.isFinite(t) ? t : null
  }
  const m = p.metadata || {}
  return { start: parseTs(m.sale_starts_at), end: parseTs(m.sale_ends_at) }
}

/**
 * نرمال‌سازی متن جستجو در بکاند (G50).
 * آینهٔ normalizeSearch در storefront (دو پکیج جدا؛ import مستقیم ممکن نیست):
 *  - همزه‌ها (آ أ إ ٱ) → «ا» ؛ «ة» → «ه»
 *  - «ي/ى» عربی → «ی» فارسی ؛ «ك» عربی → «ک» فارسی
 *  - حذف اعراب/حرکات و ZWNJ/ZWJ
 *  - اعداد فارسی/عربی → لاتین؛ جمع فاصله‌ها + trim + lowercase
 * هر دو سمت (q و متن محصول) نرمال می‌شوند تا «ی» عربیِ تایپ‌شده هم مچ شود.
 */
function normalizeSearchText(raw: string): string {
  if (!raw) return ""
  return raw
    .replace(/[\u0622\u0623\u0625\u0671]/g, "\u0627")
    .replace(/\u0629/g, "\u0647")
    .replace(/[\u064a\u0649]/g, "\u06cc")
    .replace(/\u0643/g, "\u06a9")
    .replace(/[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u08d3-\u08e1]/g, "")
    .replace(/[\u200c\u200d\u200e\u200f]/g, " ")
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
}

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const categoryId = req.query.category_id as string | undefined
  const categoryHandle = req.query.category_handle as string | undefined
  // brand → multi-value with OR semantics; each item normalized (Persian-safe).
  // Empty/",," → [] (filter ignored, never zero results).
  const brandRaw = (req.query.brand as string | undefined) || ""
  const brands = brandRaw.split(",").map(normalizeBrand).filter(Boolean)
  // min/max arrive in TOMAN (URL contract: min_price/max_price; legacy UI: price_min/price_max) → accept both, convert once at the API edge.
  const priceMinTomanRaw = req.query.min_price ?? req.query.price_min
  const priceMaxTomanRaw = req.query.max_price ?? req.query.price_max
  const priceMinToman = priceMinTomanRaw !== undefined ? Number(priceMinTomanRaw) : undefined
  const priceMaxToman = priceMaxTomanRaw !== undefined ? Number(priceMaxTomanRaw) : undefined
  const priceMin =
    priceMinToman !== undefined && Number.isFinite(priceMinToman) ? tomanToStored(priceMinToman) : undefined
  const priceMax =
    priceMaxToman !== undefined && Number.isFinite(priceMaxToman) ? tomanToStored(priceMaxToman) : undefined
  const attrs = req.query.attrs as string | undefined // comma-separated value IDs
  // sort: newest (default) | price_asc | price_desc | best_sellers —
  // created_at kept for backward-compat. `best_sellers` reuses the SAME
  // ranking engine as the homepage (`computeBestSellers`) — see the sort step.
  const sortRaw = (req.query.sort as string) || "newest"
  const sort: "newest" | "price_asc" | "price_desc" | "best_sellers" =
    sortRaw === "price_asc" || sortRaw === "price_desc" || sortRaw === "best_sellers"
      ? sortRaw
      : "newest"
  const inStock = req.query.in_stock === "true"
  const onSale = req.query.on_sale === "true"
  // q — جستجوی آزاد متن (G50): معادل %q% روی title/handle با نرمال‌سازی فارسی.
  // در گام filter (درون‌حافظه) اعمال می‌شود تا count و pagination هم‌زمان درست
  // بمانند؛ نبود q → هیچ فیلتری اضافه نمی‌شود (رفتار قبلی عیناً).
  const qRaw = req.query.q as string | undefined
  const qNorm = qRaw ? normalizeSearchText(String(qRaw)) : ""
  // pagination: NO limit AND NO offset → all (backward-compat for /ir/store which sends no params).
  // Otherwise paginate: present limit must be 12|24|48 (hard cap, else 12); offset ≥ 0 integer.
  const hasLimit = req.query.limit !== undefined
  const paginated = hasLimit || req.query.offset !== undefined
  const rawLimit = hasLimit ? Number(req.query.limit) : null
  const limitParam: 12 | 24 | 48 | null =
    rawLimit === 12 || rawLimit === 24 || rawLimit === 48 ? rawLimit : hasLimit ? 12 : null
  const rawOff = req.query.offset !== undefined ? Number(req.query.offset) : 0
  const offsetParam = Number.isInteger(rawOff) && rawOff >= 0 ? rawOff : 0

  const logger = req.scope.resolve(ContainerRegistrationKeys.LOGGER)

  // PROD-HOTFIX-1/P2 — normalize image/thumbnail URLs at the API edge so a
  // localhost/relative value stored in the DB can never reach the storefront.
  const mediaBase = getMediaPublicBase()

  const dbPool = new Pool({
    connectionString: process.env.DATABASE_URL || "postgres://atico:atico_pass@localhost/medusa-my-medusa-store",
    max: 1,
  })

  try {
    let prodRes: { rows: Array<{ id: string; handle: string; title: string; thumbnail: string | null; status: string; metadata: Record<string, unknown> | null; created_at: string }> }

    if (categoryId || categoryHandle) {
      // ── 1. Category scope (shared helper: self + descendants, any depth, cycle-safe) ──
      const scope = await resolveCategoryScope(req.scope, { id: categoryId, handle: categoryHandle })
      if (!scope) {
        // Category does not exist → empty list, never error / never whole catalog
        await dbPool.end()
        return res.json({ products: [], count: 0, limit: paginated ? (limitParam ?? 12) : 0, offset: paginated ? offsetParam : 0 })
      }
      const catIds = [...scope]

      // ── 2a. Products in category (incl. descendants) ──
      prodRes = await dbPool.query(
        `SELECT DISTINCT p.id, p.handle, p.title, p.thumbnail, p.status, p.metadata, p.created_at
         FROM product p
         JOIN product_category_product pcp ON pcp.product_id = p.id
         WHERE pcp.product_category_id = ANY($1::text[])
           AND p.deleted_at IS NULL AND p.status = 'published'`,
        [catIds]
      )
    } else {
      // ── 2b. All published products (no category filter) ──
      prodRes = await dbPool.query(
        `SELECT DISTINCT p.id, p.handle, p.title, p.thumbnail, p.status, p.metadata, p.created_at
         FROM product p
         WHERE p.deleted_at IS NULL AND p.status = 'published'`
      )
    }
    const allProducts = prodRes.rows as Array<{
      id: string; handle: string; title: string; thumbnail: string | null
      status: string; metadata: Record<string, unknown> | null; created_at: string
    }>

    // ── 3. Prices (irr, base) per product ──
    const ids = allProducts.map((p) => p.id)
    const priceMap = new Map<string, number>()
    if (ids.length > 0) {
      const priceRes = await dbPool.query(
        `SELECT DISTINCT ON (pv.product_id) pv.product_id, pr.amount
         FROM price pr
         JOIN price_set ps ON ps.id = pr.price_set_id AND ps.deleted_at IS NULL
         JOIN product_variant_price_set pvps ON pvps.price_set_id = ps.id AND pvps.deleted_at IS NULL
         JOIN product_variant pv ON pv.id = pvps.variant_id AND pv.deleted_at IS NULL
         WHERE pv.product_id = ANY($1::text[])
           AND pr.currency_code = 'irr' AND pr.deleted_at IS NULL AND pr.price_list_id IS NULL
         ORDER BY pv.product_id, pr.amount`,
        [ids]
      )
      priceRes.rows.forEach((r: any) => priceMap.set(r.product_id, Number(r.amount)))
    }

    // ── 3b. Active sale price per product (from sale price lists) for the discount badge ──
    const salePriceMap = new Map<string, number>()
    if (ids.length > 0) {
      const saleRes = await dbPool.query(
        `SELECT DISTINCT ON (pv.product_id) pv.product_id, pr.amount
         FROM price pr
         JOIN price_list pl ON pl.id = pr.price_list_id AND pl.deleted_at IS NULL
         JOIN price_set ps ON ps.id = pr.price_set_id AND ps.deleted_at IS NULL
         JOIN product_variant_price_set pvps ON pvps.price_set_id = ps.id AND pvps.deleted_at IS NULL
         JOIN product_variant pv ON pv.id = pvps.variant_id AND pv.deleted_at IS NULL
         WHERE pv.product_id = ANY($1::text[])
           AND pr.currency_code = 'irr' AND pr.deleted_at IS NULL
           AND pl.type = 'sale' AND pl.status = 'active'
           AND (pl.starts_at IS NULL OR pl.starts_at <= now())
           AND (pl.ends_at IS NULL OR pl.ends_at >= now())
         ORDER BY pv.product_id, pr.amount`,
        [ids]
      )
      saleRes.rows.forEach((r: any) => salePriceMap.set(r.product_id, Number(r.amount)))
    }

    // ── 4. Attribute values per product ──
    const attrMap = new Map<string, Set<string>>()
    if (ids.length > 0) {
      const attrRes = await dbPool.query(
        `SELECT psav.product_id, psav.value_id
         FROM product_spec_attribute_value psav
         WHERE psav.product_id = ANY($1::text[])
           AND psav.deleted_at IS NULL AND psav.value_id IS NOT NULL`,
        [ids]
      )
      attrRes.rows.forEach((r: any) => {
        if (!attrMap.has(r.product_id)) attrMap.set(r.product_id, new Set())
        attrMap.get(r.product_id)!.add(r.value_id)
      })
    }

    const wantedAttrs = attrs ? attrs.split(",").filter(Boolean) : []

    // ── 4b. Inventory per product (for in_stock filter) ──
    const stockMap = new Map<string, number>()
    const unmanagedSet = new Set<string>()
    if (ids.length > 0) {
      const stockRes = await dbPool.query(
        `SELECT pv.product_id, SUM(il.stocked_quantity - il.reserved_quantity)::int AS qty
         FROM inventory_level il
         JOIN inventory_item ii ON ii.id = il.inventory_item_id AND ii.deleted_at IS NULL
         JOIN product_variant_inventory_item pvii ON pvii.inventory_item_id = ii.id AND pvii.deleted_at IS NULL
         JOIN product_variant pv ON pv.id = pvii.variant_id AND pv.deleted_at IS NULL
         WHERE pv.product_id = ANY($1::text[])
         GROUP BY pv.product_id`,
        [ids]
      )
      stockRes.rows.forEach((r: any) => stockMap.set(r.product_id, Number(r.qty)))

      // Products with at least one variant where manage_inventory=false are
      // "unlimited" stock → always in stock (never treated as qty 0).
      const unmanagedRes = await dbPool.query(
        `SELECT DISTINCT pv.product_id FROM product_variant pv
         WHERE pv.product_id = ANY($1::text[]) AND pv.deleted_at IS NULL AND pv.manage_inventory = false`,
        [ids]
      )
      unmanagedRes.rows.forEach((r: any) => unmanagedSet.add(r.product_id))
    }

    // ── 5. Filter ──
    let filtered = allProducts.filter((p) => {
      // G50 — جستجوی متن آزاد: مچ زیررشته‌ای (معادل %q%) روی title یا handle،
      // هر دو با نرمال‌سازی فارسی. قبل از pagination اعمال می‌شود → count درست.
      if (qNorm) {
        const title = normalizeSearchText(p.title || "")
        const handle = normalizeSearchText(p.handle || "")
        if (!title.includes(qNorm) && !handle.includes(qNorm)) return false
      }
      if (brands.length > 0) {
        const metaBrand = normalizeBrand(String(p.metadata?.brand || ""))
        if (!brands.includes(metaBrand)) return false
      }
      // معیار قیمت = calculated (تخفیف‌آگاه) — همان عددی که روی کارت محصول نوشته می‌شود
      const effPrice = salePriceMap.get(p.id) ?? priceMap.get(p.id)
      if (priceMin !== undefined && (effPrice === undefined || effPrice < priceMin)) return false
      if (priceMax !== undefined && (effPrice === undefined || effPrice > priceMax)) return false
      if (wantedAttrs.length > 0) {
        const productAttrs = attrMap.get(p.id) || new Set<string>()
        if (!wantedAttrs.some((v) => productAttrs.has(v))) return false
      }
      // فقط کالاهای موجود: manage_inventory=false → همیشه موجود (موجودی نامحدود)؛
      // manage_inventory=true → طبق موجودی واقعی inventory_level محاسبه شود
      if (inStock) {
        if (!unmanagedSet.has(p.id)) {
          const qty = stockMap.get(p.id) ?? 0
          if (qty <= 0) return false
        }
      }
      // فقط کالاهای تخفیف‌دار: از price_list واقعی (sale فعال) — نباید به metadata.sale_percents وابسته باشد
      if (onSale && salePriceMap.get(p.id) === undefined) return false
      // فقط کالاهایی که در پنجرهٔ تخفیف خودشان (metadata.sale_starts_at/sale_ends_at)
      // در این لحظه قرار دارند؛ بازهٔ تعیین‌شده توسط ادمین، ملاک است نه فقط وجود قیمت فروش.
      if (onSale) {
        const win = saleWindowOf(p)
        const now = Date.now()
        if (win.start !== null && now < win.start) return false
        if (win.end !== null && now > win.end) return false
      }
      return true
    })

    // ── 6. Sort (BEFORE slice) — cheapest variant, discount-aware, null-last,
    // stable id tie-break. `best_sellers` reuses the ranking engine's own
    // computed order (computeBestSellers — same 30-day window the homepage
    // uses by default; NO second ranking implementation). ──
    const effPriceOf = (p: any): number | null =>
      salePriceMap.get(p.id) ?? priceMap.get(p.id) ?? null
    const idTie = (a: any, b: any) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
    if (sort === "best_sellers") {
      // PROD-HOTFIX-1/P4 — strict sales ranking (backfill: false): the ranked
      // segment contains ONLY products that actually sold in the window,
      // strictly ordered by units sold. Zero-sale products are NEVER assigned
      // a rank position; they are appended after all ranked products (newest-
      // first). This is the same strict order the homepage «همه» tab uses as
      // its ranked prefix, so store and homepage stay consistent.
      const ranked = await computeBestSellers(
        { windowDays: 30, categoryId: categoryId ?? null, limit: 12, backfill: false },
        dbPool
      )
      const rankOf = new Map(ranked.map((id, i) => [id, i]))
      filtered.sort((a, b) => {
        const ra = rankOf.get(a.id)
        const rb = rankOf.get(b.id)
        if (ra != null && rb != null) return ra - rb || idTie(a, b)
        if (ra != null) return -1
        if (rb != null) return 1
        return (
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime() || idTie(a, b)
        )
      })
    } else if (sort === "price_asc" || sort === "price_desc") {
      const dir = sort === "price_asc" ? 1 : -1
      filtered.sort((a, b) => {
        const pa = effPriceOf(a)
        const pb = effPriceOf(b)
        if (pa == null && pb == null) return idTie(a, b)
        if (pa == null) return 1 // no price → last in both directions
        if (pb == null) return -1
        const d = (pa - pb) * dir
        return d !== 0 ? d : idTie(a, b)
      })
    } else {
      // newest (default)
      filtered.sort((a, b) => {
        const byDate = new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        return byDate !== 0 ? byDate : idTie(a, b)
      })
    }

    // ── 6b. Paginate AFTER sorting. count = full filtered length (before slice). ──
    const count = filtered.length
    const limit = paginated ? (limitParam ?? 12) : count
    const offset = paginated ? offsetParam : 0
    const paged = filtered.slice(offset, offset + limit)

    // ── 7b. REAL Medusa variants per product (real IDs — نه synthetic `product.id-variant`) ──
    const pagedIds = paged.map((p) => p.id)
    const variantsByProduct = new Map<string, Array<any>>()
    const imagesByProduct = new Map<string, string[]>()
    if (pagedIds.length > 0) {
      const vRes = await dbPool.query(
        `SELECT pv.id, pv.product_id, pv.title, pv.manage_inventory, pv.allow_backorder
         FROM product_variant pv
         WHERE pv.product_id = ANY($1::text[]) AND pv.deleted_at IS NULL
         ORDER BY pv.created_at ASC`,
        [pagedIds]
      )
      vRes.rows.forEach((r: any) => variantsByProduct.set(r.product_id, [...(variantsByProduct.get(r.product_id) || []), r]))

      // available quantity per variant (same inventory mapping as the in_stock filter above)
      const ivRes = await dbPool.query(
        `SELECT pv.id AS variant_id,
                COALESCE(SUM(il.stocked_quantity - il.reserved_quantity), 0)::int AS qty
         FROM product_variant pv
         LEFT JOIN product_variant_inventory_item pvii ON pvii.variant_id = pv.id AND pvii.deleted_at IS NULL
         LEFT JOIN inventory_item ii ON ii.id = pvii.inventory_item_id AND ii.deleted_at IS NULL
         LEFT JOIN inventory_level il ON il.inventory_item_id = ii.id AND il.deleted_at IS NULL
         WHERE pv.product_id = ANY($1::text[]) AND pv.deleted_at IS NULL
         GROUP BY pv.id`,
        [pagedIds]
      )
      const invByVariant = new Map<string, number>()
      ivRes.rows.forEach((r: any) => invByVariant.set(r.variant_id, Number(r.qty || 0)))
      variantsByProduct.forEach((list) =>
        list.forEach((v: any) => (v.inventory_quantity = invByVariant.get(v.id) ?? 0))
      )

      // real product images (product.images[0] link in the storefront resolution chain)
      const imgRes = await dbPool.query(
        `SELECT pv.product_id, img.url
         FROM product_variant_product_image pvpi
         JOIN image img ON img.id = pvpi.image_id AND img.deleted_at IS NULL
         JOIN product_variant pv ON pv.id = pvpi.variant_id AND pv.deleted_at IS NULL
         WHERE pv.product_id = ANY($1::text[])
         ORDER BY pv.product_id, pvpi.id`,
        [pagedIds]
      )
      imgRes.rows.forEach((r: any) => {
        const cur = imagesByProduct.get(r.product_id) || []
        cur.push(normalizeImageUrl(r.url, mediaBase))
        imagesByProduct.set(r.product_id, cur)
      })
    }

    // ── 7. Map to StoreProduct-like shape (with price for storefront) ──
    const products: HttpTypes.StoreProduct[] = paged.map((p) => {
      const base = priceMap.get(p.id)
      const sale = salePriceMap.get(p.id)
      const metadata = p.metadata || {}
      const hasPrice = base != null
      const calculatedAmount = sale ?? base
      const priceType = sale != null ? "sale" : "default"
      const realVariants = variantsByProduct.get(p.id) || []
      const priceForVariant = (i: number) =>
        hasPrice
          ? {
              calculated_amount: calculatedAmount,
              original_amount: base as number,
              currency_code: "irr",
              calculated_price: { price_list_type: priceType },
            }
          : undefined
      return {
        id: p.id,
        handle: p.handle,
        title: p.title,
        thumbnail: p.thumbnail ? normalizeImageUrl(p.thumbnail, mediaBase) : p.thumbnail,
        images: imagesByProduct.get(p.id) || [],
        status: p.status,
        // پنجرهٔ تخفیف خود محصول + رتبه/تعداد دیدگاه — برای کارت پیشنهادهای شگفت‌انگیز
        sale_starts_at: typeof metadata.sale_starts_at === "string" ? metadata.sale_starts_at : null,
        sale_ends_at: typeof metadata.sale_ends_at === "string" ? metadata.sale_ends_at : null,
        rating: metadata.rating != null ? Number(metadata.rating) : null,
        review_count: metadata.review_count != null ? Number(metadata.review_count) : null,
        variants: realVariants.map((v, i) => {
          const rv: Record<string, unknown> = {
            id: v.id,
            title: v.title ?? "پیش‌فرض",
            manage_inventory: !!v.manage_inventory,
            allow_backorder: !!v.allow_backorder,
            inventory_quantity: Number(v.inventory_quantity || 0),
          }
          if (i === 0) rv.calculated_price = priceForVariant(0)
          return rv
        }),
        metadata,
        created_at: p.created_at,
        updated_at: p.created_at,
      } as unknown as HttpTypes.StoreProduct
    })

    await dbPool.end()
    return res.json({ products, count, limit, offset })
  } catch (err) {
    await dbPool.end()
    logger.error("Filtered products error:", err instanceof Error ? err : new Error(String(err)))
    return res.status(500).json({ error: "Failed to filter products" })
  }
}