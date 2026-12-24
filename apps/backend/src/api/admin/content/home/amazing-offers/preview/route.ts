import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { Pool } from "pg"
import { CONTENT_MODULE } from "../../../../../../modules/content"
import { resolveAmazingOffers } from "@atico/content-core"

const KEY = "amazing_offers"

/** Product's own sale window (metadata) — mirrors the storefront Round-3 rule. */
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
 * GET /admin/content/home/amazing-offers/preview
 *
 * Resolves the ACTUAL offers auto/manual mode would show (first max 5), so the
 * admin editor can render a live thumbnail strip without leaving the panel.
 * Same selection rule as the storefront data layer (active sale price list +
 * product's own sale window ∩ section display window / manual ids in order).
 */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const logger = req.scope.resolve(ContainerRegistrationKeys.LOGGER) as any
  const dbUrl = process.env.DATABASE_URL
  if (!dbUrl) return res.status(500).json({ error: "DATABASE_URL not configured" })

  const content = req.scope.resolve(CONTENT_MODULE) as any
  const section = await content.getSection(KEY)
  // Preview reflects the CURRENT draft (so Publish-ability check matches).
  const block = resolveAmazingOffers(section?.draft_data || section?.published_data || null)
  const s = block.settings
  if (!s || s.is_enabled === false) return res.json({ products: [] })

  const pool = new Pool({ connectionString: dbUrl })
  try {
    const now = new Date()
    const sectionEnd = s.sale_ends_at ? Date.parse(s.sale_ends_at) : null

    // ── 1. Base (all published products) ──
    const { rows: allRows } = await pool.query(
      `SELECT p.id, p.handle, p.title, p.thumbnail, p.metadata
       FROM product p WHERE p.deleted_at IS NULL AND p.status='published'`
    )
    const byId = new Map(allRows.map((r: any) => [r.id, r]))

    let selected: any[] = []

    if (s.selection_mode === "manual") {
      // Manual — ids in order, capped at max_items (preview shows ≤ 5).
      const ids = (s.manual_product_ids || []).slice(0, s.max_items || 5)
      selected = ids.map((id) => byId.get(id)).filter(Boolean).slice(0, 5)
    } else {
      // Auto — active sale price list + product window ∩ NOW/node + section overlap.
      const { rows: saleRows } = await pool.query(
        `SELECT DISTINCT ON (pv.product_id) pv.product_id, pr.amount,
                (SELECT p2.metadata FROM product p2 WHERE p2.id = pv.product_id) AS meta
         FROM price pr
         JOIN price_list pl ON pl.id = pr.price_list_id AND pl.type='sale' AND pl.status='active' AND pl.deleted_at IS NULL
         JOIN price_set ps ON ps.id = pr.price_set_id AND ps.deleted_at IS NULL
         JOIN product_variant_price_set pvps ON pvps.price_set_id = ps.id AND pvps.deleted_at IS NULL
         JOIN product_variant pv ON pv.id = pvps.variant_id AND pv.deleted_at IS NULL
         WHERE pr.currency_code='irr' AND pr.deleted_at IS NULL
           AND (pl.starts_at IS NULL OR pl.starts_at <= now())
           AND (pl.ends_at IS NULL OR pl.ends_at >= now())
         ORDER BY pv.product_id, pr.amount`
      )
      const salePrice = new Map<string, number>()
      saleRows.forEach((r: any) => salePrice.set(r.product_id, Number(r.amount)))

      // base price for discount %
      const { rows: baseRows } = await pool.query(
        `SELECT DISTINCT ON (pv.product_id) pv.product_id, pr.amount
         FROM price pr
         JOIN price_set ps ON ps.id = pr.price_set_id AND ps.deleted_at IS NULL
         JOIN product_variant_price_set pvps ON pvps.price_set_id = ps.id AND pvps.deleted_at IS NULL
         JOIN product_variant pv ON pv.id = pvps.variant_id AND pv.deleted_at IS NULL
         WHERE pr.currency_code='irr' AND pr.deleted_at IS NULL AND pr.price_list_id IS NULL
         ORDER BY pv.product_id, pr.amount`
      )
      const basePrice = new Map<string, number>()
      baseRows.forEach((r: any) => basePrice.set(r.product_id, Number(r.amount)))

      const offers = allRows
        .filter((p: any) => salePrice.has(p.id) && basePrice.has(p.id))
        .map((p: any) => {
          const base = basePrice.get(p.id)!
          const sale = salePrice.get(p.id)!
          const win = saleWindowOf(p)
          const inProductWindow = (win.start == null || now.getTime() >= win.start) && (win.end == null || now.getTime() <= win.end)
          const overlapsSection = sectionEnd == null || win.start == null || win.start <= sectionEnd
          return {
            p,
            base,
            sale,
            discount: Math.round(((base - sale) / base) * 100),
            pass: inProductWindow && overlapsSection,
          }
        })
        .filter((o) => o.pass)
        .sort((a, b) => b.discount - a.discount)
        .slice(0, Math.min(5, s.max_items || 5))

      selected = offers.map((o) => ({ ...o.p, discount: o.discount, sale: o.sale, base: o.base }))
    }

    // ── 2. Compose the preview payload ──
    const products = selected.map((r: any) => {
      const meta = r.metadata || {}
      const discount = r.discount ?? (r.sale && r.base ? Math.round(((r.base - r.sale) / r.base) * 100) : 0)
      const sale = r.sale ?? r.base
      return {
        id: r.id,
        title: r.title,
        handle: r.handle,
        thumbnail: r.thumbnail,
        discount,
        price: sale ? Number(sale) / 10 : null,
        originalPrice: r.base ? Number(r.base) / 10 : null,
        rating: meta.rating != null ? Number(meta.rating) : null,
        review_count: meta.review_count != null ? Number(meta.review_count) : null,
        model: typeof meta.model === "string" ? meta.model : null,
        stock_display: meta.stock_display != null ? Number(meta.stock_display) : null,
      }
    })

    return res.json({ products })
  } catch (err) {
    logger.error("AmazingOffers preview error:", err instanceof Error ? err : new Error(String(err)))
    return res.status(500).json({ error: "Failed to resolve preview" })
  } finally {
    await pool.end()
  }
}
