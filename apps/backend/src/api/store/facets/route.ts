import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys, ModuleRegistrationName } from "@medusajs/framework/utils"
import { SPEC_ATTRIBUTES_MODULE } from "../../../modules/spec-attributes"
import { normalizeBrand, tomanToStored, STORED_PER_TOMAN } from "../../../lib/price-sale-info"
import { resolveCategoryScope } from "../../../lib/category-scope"

/**
 * GET /store/facets?category_id=&brand=&price_min=&price_max=&attrs=&in_stock=&on_sale=
 *
 * Derived, category-scoped, conjunctive filter facets for the storefront sidebar.
 *  - scope: published products inside the category tree when category_id is given,
 *    otherwise the whole catalog (/ir/store passes no category_id → global counts,
 *    category pages pass category_id → scoped counts).
 *  - conjunctive: while counting a dimension, every other active filter is applied
 *    first (e.g. selecting «ظرفیت ۸ کیلویی» narrows brand counts to the 8kg subset).
 *    The dimension's own filter is ignored so alternatives stay visible; values with
 *    zero result are dropped.
 *  - sources: spec attributes (product_spec_attribute_value, is_filterable), metadata.brand,
 *    price lists, inventory. Official Query Builder + module services only (no raw SQL).
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const categoryId = req.query.category_id as string | undefined
  const categoryHandle = req.query.category_handle as string | undefined
  // brand → multi-value OR; normalized Persian-safe on both sides of comparison
  const brandRaw = (req.query.brand as string | undefined) || ""
  const brands = brandRaw.split(",").map(normalizeBrand).filter(Boolean)
  // min/max arrive in TOMAN (URL contract: min_price/max_price; legacy: price_min/price_max) — accept both
  const priceMinTomanRaw = req.query.min_price ?? req.query.price_min
  const priceMaxTomanRaw = req.query.max_price ?? req.query.price_max
  const priceMinToman = priceMinTomanRaw !== undefined ? Number(priceMinTomanRaw) : undefined
  const priceMaxToman = priceMaxTomanRaw !== undefined ? Number(priceMaxTomanRaw) : undefined
  const priceMin =
    priceMinToman !== undefined && Number.isFinite(priceMinToman) ? tomanToStored(priceMinToman) : undefined
  const priceMax =
    priceMaxToman !== undefined && Number.isFinite(priceMaxToman) ? tomanToStored(priceMaxToman) : undefined
  const attrs = req.query.attrs as string | undefined
  const inStock = req.query.in_stock === "true"
  const onSale = req.query.on_sale === "true"
  // q reserved, silently ignored

  const logger = req.scope.resolve(ContainerRegistrationKeys.LOGGER)
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const productModuleService = req.scope.resolve(ModuleRegistrationName.PRODUCT)
  const specService = req.scope.resolve(SPEC_ATTRIBUTES_MODULE) as any

  try {
    // ── 1. Category scope (shared helper: self + descendants, any depth, cycle-safe) ──
    const scopeSet = await resolveCategoryScope(req.scope, { id: categoryId, handle: categoryHandle })
    if ((categoryId || categoryHandle) && !scopeSet) {
      // Category does not exist → empty facets, never error / never whole catalog
      return res.json({ price_range: null, brands: [], attributes: [] })
    }
    const catIds = scopeSet && scopeSet.size > 0 ? [...scopeSet] : []

    // ── 2. Base scope: products with categories relation (official module service) ──
    const prodRes = await productModuleService.listProducts(
      {},
      { take: 100000, relations: ["categories"], select: ["id", "metadata", "created_at", "status"] }
    )
    let scope = ((prodRes || []) as any[]).filter((p: any) => p.status === "published")
    if (catIds.length > 0) {
      const catSet = new Set(catIds)
      scope = scope.filter((p: any) =>
        (p.categories || []).some((c: any) => catSet.has(c.id))
      )
    }
    if (scope.length === 0) return res.json({ price_range: null, brands: [], attributes: [] })

    // ── 3. Variants / price-sets / prices ──
    const variantRes = await query.graph({
      entity: "product_variant",
      fields: ["id", "product_id", "manage_inventory"],
      pagination: { take: 100000 },
    })
    const pvpsRes = await query.graph({
      entity: "product_variant_price_set",
      fields: ["variant_id", "price_set_id"],
      pagination: { take: 100000 },
    })
    const priceRes = await query.graph({
      entity: "price",
      fields: ["price_set_id", "amount", "currency_code", "price_list_id"],
      filters: { currency_code: "irr" },
      pagination: { take: 100000 },
    })
    const plRes = await query.graph({
      entity: "price_list",
      fields: ["id", "type", "status", "starts_at", "ends_at"],
      pagination: { take: 100000 },
    })

    const now = Date.now()
    const activeSalePl = new Set<string>()
    ;(plRes.data as any[]).forEach((pl: any) => {
      const inRange =
        (!pl.starts_at || new Date(pl.starts_at).getTime() <= now) &&
        (!pl.ends_at || new Date(pl.ends_at).getTime() >= now)
      if (pl.type === "sale" && pl.status === "active" && inRange) activeSalePl.add(pl.id)
    })

    const variantById = new Map<string, { id: string; product_id: string; manage_inventory: boolean }>()
    ;(variantRes.data as any[]).forEach((v: any) => {
      if (!variantById.has(v.id)) variantById.set(v.id, v)
    })
    const priceSetByProduct = new Map<string, string>()
    ;(pvpsRes.data as any[]).forEach((l: any) => {
      const v = variantById.get(l.variant_id)
      if (v && !priceSetByProduct.has(v.product_id)) priceSetByProduct.set(v.product_id, l.price_set_id)
    })

    const baseByProduct = new Map<string, number>()
    const saleByProduct = new Map<string, number>()
    ;(priceRes.data as any[]).forEach((pr: any) => {
      let productId: string | undefined
      for (const [pid, ps] of priceSetByProduct) {
        if (ps === pr.price_set_id) {
          productId = pid
          break
        }
      }
      if (!productId) return
      const amount = Number(pr.amount)
      if (!pr.price_list_id) {
        const cur = baseByProduct.get(productId)
        if (cur === undefined || amount < cur) baseByProduct.set(productId, amount)
      } else if (activeSalePl.has(pr.price_list_id)) {
        const cur = saleByProduct.get(productId)
        if (cur === undefined || amount < cur) saleByProduct.set(productId, amount)
      }
    })

    // ── 4. Spec attribute values per product + attribute catalog ──
    const specRows = await specService.listProductSpecAttributeValues({}, { take: 100000 })
    const specAttrs = await specService.listSpecAttributes({}, { take: 5000 })
    const specValues = await specService.listSpecAttributeValues({}, { take: 100000 })

    const filterableAttrs = (specAttrs || []).filter(
      (a: any) => a.is_filterable && a.type !== "text"
    )
    const valueById = new Map<string, any>()
    ;(specValues || []).forEach((v: any) => valueById.set(v.id, v))

    const valueIdsByProduct = new Map<string, Set<string>>()
    ;(specRows || []).forEach((r: any) => {
      if (!r.value_id) return
      const set = valueIdsByProduct.get(r.product_id) || new Set<string>()
      set.add(r.value_id)
      valueIdsByProduct.set(r.product_id, set)
    })

    // ── 5. Inventory: manage_inventory=false → always in stock ──
    const unmanagedProducts = new Set<string>()
    ;(variantRes.data as any[]).forEach((v: any) => {
      if (v.manage_inventory === false) unmanagedProducts.add(v.product_id)
    })
    const stockByProduct = new Map<string, number>()
    const pviiRes = await query.graph({
      entity: "product_variant_inventory_item",
      fields: ["variant_id", "inventory_item_id"],
      pagination: { take: 100000 },
    })
    const levelRes = await query.graph({
      entity: "inventory_level",
      fields: ["inventory_item_id", "stocked_quantity", "reserved_quantity"],
      pagination: { take: 100000 },
    })
    const itemByVariant = new Map<string, string>()
    ;(pviiRes.data as any[]).forEach((l: any) => itemByVariant.set(l.variant_id, l.inventory_item_id))
    const qtyByItem = new Map<string, number>()
    ;(levelRes.data as any[]).forEach((l: any) => {
      const qty = Number(l.stocked_quantity || 0) - Number(l.reserved_quantity || 0)
      qtyByItem.set(l.inventory_item_id, (qtyByItem.get(l.inventory_item_id) || 0) + qty)
    })
    ;(variantRes.data as any[]).forEach((v: any) => {
      const itemId = itemByVariant.get(v.id)
      if (itemId !== undefined) {
        const qty = qtyByItem.get(itemId) || 0
        const cur = stockByProduct.get(v.product_id) || 0
        stockByProduct.set(v.product_id, cur + qty)
      }
    })

    // ── 6. Conjunctive matcher ──
    const wantedAttrIds = attrs ? attrs.split(",").filter(Boolean) : []
    const passes = (p: any, ignore: string[]): boolean => {
      if (!ignore.includes("brand") && brands.length > 0) {
        const metaBrand = normalizeBrand(String((p.metadata as any)?.brand || ""))
        if (!brands.includes(metaBrand)) return false
      }
      if (!ignore.includes("price")) {
        // معیار = calculated (تخفیف‌آگاه) — مطابق با عدد روی کارت محصول
        const eff = saleByProduct.get(p.id) ?? baseByProduct.get(p.id)
        if (priceMin !== undefined && (eff === undefined || eff < priceMin)) return false
        if (priceMax !== undefined && (eff === undefined || eff > priceMax)) return false
      }
      if (!ignore.includes("attrs")) {
        const active = wantedAttrIds.filter((aid) => !ignore.includes(aid))
        if (active.length > 0) {
          const have = valueIdsByProduct.get(p.id) || new Set<string>()
          if (!active.some((v) => have.has(v))) return false
        }
      }
      if (!ignore.includes("stock") && inStock) {
        if (!unmanagedProducts.has(p.id)) {
          const qty = stockByProduct.get(p.id) ?? 0
          if (qty <= 0) return false
        }
      }
      if (!ignore.includes("sale") && onSale && saleByProduct.get(p.id) === undefined) {
        return false
      }
      return true
    }

    // ── 7. Brand counts (all filters except brand) ──
    const brandCounts = new Map<string, number>()
    for (const p of scope) {
      if (!passes(p, ["brand"])) continue
      const b = normalizeBrand(String((p.metadata as any)?.brand || ""))
      if (!b) continue
      brandCounts.set(b, (brandCounts.get(b) || 0) + 1)
    }

    // ── 8. Price range (all filters except price) ──
    let min: number | null = null
    let max: number | null = null
    for (const p of scope) {
      if (!passes(p, ["price"])) continue
      const base = baseByProduct.get(p.id)
      if (base === undefined) continue
      if (min === null || base < min) min = base
      if (max === null || base > max) max = base
    }

    // ── 9. Spec attribute value counts (per attribute, own dimension ignored) ──
    const attributeFacets: any[] = []
    for (const attr of filterableAttrs) {
      const counts = new Map<string, number>()
      for (const p of scope) {
        if (!passes(p, [attr.id])) continue
        const have = valueIdsByProduct.get(p.id)
        if (!have) continue
        for (const vid of have) {
          const rec = valueById.get(vid)
          if (rec && rec.attribute_id === attr.id) {
            counts.set(vid, (counts.get(vid) || 0) + 1)
          }
        }
      }
      if (counts.size === 0) continue
      const values = [...counts.entries()]
        .map(([id, count]) => {
          const rec = valueById.get(id)
          return { id, value: rec?.value ?? id, count }
        })
        .filter((v) => v.count > 0)
      if (values.length === 0) continue
      attributeFacets.push({ id: attr.id, name: attr.name, values })
    }

    return res.json({
      price_range:
        min !== null && max !== null
          ? { min: Math.floor(min / STORED_PER_TOMAN), max: Math.ceil(max / STORED_PER_TOMAN) }
          : null,
      brands: [...brandCounts.entries()].map(([value, count]) => ({ value, count })),
      attributes: attributeFacets,
    })
  } catch (err) {
    logger.error("Facets error:", err instanceof Error ? err : new Error(String(err)))
    return res.status(500).json({ error: "Failed to compute facets" })
  }
}