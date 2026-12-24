import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { Modules } from "@medusajs/framework/utils"
import { RELATED_PRODUCTS_MODULE } from "../../../../../modules/related-products"

/**
 * GET /admin/products/:id/related
 * PUT /admin/products/:id/related
 * DELETE /admin/products/:id/related
 *
 * Related-products management for one source product (C5.3).
 *
 * - No setting row → effective mode `automatic` (backward compatible).
 * - Mode is persisted independently from manual links.
 * - Links are directional source → target with contiguous positions.
 * - No direct cross-module FK to core `product` in this repo; target existence
 *   is validated through the Product service and deleted/unpublished targets
 *   are returned as `available: false` instead of breaking the Admin page.
 */

export const RELATED_MODES = ["automatic", "manual", "hybrid"] as const
export const MAX_MANUAL_LINKS = 50

export type RelatedMode = (typeof RELATED_MODES)[number]

interface RelatedState {
  mode: RelatedMode
  related: Array<{
    product_id: string
    position: number
    available: boolean
    product?: {
      id: string
      title: string
      thumbnail: string | null
      handle: string
      status: string
    }
  }>
  total: number
}

function isRelatedMode(value: unknown): value is RelatedMode {
  return RELATED_MODES.includes(value as RelatedMode)
}

async function resolveRelatedState(
  req: MedusaRequest,
  productId: string
): Promise<RelatedState> {
  const relatedService = req.scope.resolve(RELATED_PRODUCTS_MODULE) as any
  const productModule = req.scope.resolve(Modules.PRODUCT) as any

  const [settings, links] = await Promise.all([
    relatedService.listRelatedProductSettings(
      { source_product_id: productId },
      { take: 1 }
    ),
    relatedService.listRelatedProductLinks(
      { source_product_id: productId },
      { order: { position: "ASC" as const } }
    ),
  ])

  const mode: RelatedMode = settings?.[0]?.mode ?? "automatic"
  const targetIds = ((links as any[]) || []).map((l) => l.target_product_id)
  const byId = new Map<string, NonNullable<RelatedState["related"][number]["product"]>>()

  if (targetIds.length > 0) {
    const found = await productModule.listProducts(
      { id: targetIds },
      { take: targetIds.length, select: ["id", "title", "thumbnail", "handle", "status"] }
    )
    for (const p of found) {
      byId.set(p.id, {
        id: p.id,
        title: p.title,
        thumbnail: p.thumbnail ?? null,
        handle: p.handle,
        status: p.status,
      })
    }
  }

  const related = ((links as any[]) || [])
    .slice()
    .sort((a, b) => a.position - b.position)
    .map((l) => ({
      product_id: l.target_product_id,
      position: l.position,
      available: byId.has(l.target_product_id),
      product: byId.get(l.target_product_id),
    }))

  return { mode, related, total: related.length }
}

/** GET /admin/products/:id/related */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const productId = req.params.id as string
  if (!productId) return res.status(400).json({ message: "id is required" })

  try {
    const productModule = req.scope.resolve(Modules.PRODUCT) as any
    const found = await productModule.listProducts(
      { id: productId },
      { take: 1, select: ["id"] }
    )
    if (!found || found.length === 0) {
      return res.status(404).json({ message: "محصول یافت نشد" })
    }
    const state = await resolveRelatedState(req, productId)
    return res.json(state)
  } catch (error: any) {
    console.error("[related-products GET error]", error?.stack || error)
    return res.status(500).json({ message: error?.message || "Unknown error" })
  }
}

/**
 * PUT /admin/products/:id/related — full replace of mode + manual links.
 * Body: { mode, related: [{ product_id, position? }] }
 * Positions are normalized to 0..n-1 by submission order; duplicates and the
 * source product are rejected; targets are validated via the Product service.
 */
export async function PUT(req: MedusaRequest, res: MedusaResponse) {
  const productId = req.params.id as string
  const body = (req.body || {}) as Record<string, unknown>

  try {
    if (!productId) return res.status(400).json({ message: "id is required" })

    if (!isRelatedMode(body.mode)) {
      return res.status(400).json({ message: "mode must be automatic | manual | hybrid" })
    }
    const mode = body.mode

    const raw = Array.isArray(body.related) ? (body.related as any[]) : []
    if (raw.length > MAX_MANUAL_LINKS) {
      return res.status(400).json({ message: `حداکثر ${MAX_MANUAL_LINKS} محصول مرتبط مجاز است` })
    }

    const seen = new Set<string>()
    const unique: string[] = []
    for (const entry of raw) {
      if (!entry || typeof entry.product_id !== "string" || !entry.product_id) continue
      if (entry.product_id === productId) {
        return res.status(400).json({ message: "محصول فعلی را نمی‌توان به‌عنوان محصول مرتبط انتخاب کرد" })
      }
      if (seen.has(entry.product_id)) {
        return res.status(400).json({ message: "محصول تکراری در لیست محصولات مرتبط وجود دارد" })
      }
      seen.add(entry.product_id)
      unique.push(entry.product_id)
    }

    const productModule = req.scope.resolve(Modules.PRODUCT) as any
    if (unique.length > 0) {
      const found = await productModule.listProducts(
        { id: unique },
        { take: unique.length, select: ["id"] }
      )
      const foundSet = new Set(found.map((p: any) => p.id))
      const missing = unique.filter((id) => !foundSet.has(id))
      if (missing.length > 0) {
        return res.status(400).json({
          message: "برخی از محصولات انتخاب‌شده وجود ندارند",
          missing,
        })
      }
    }

    // Full replace: validation is complete before any write. A failure here
    // leaves soft-deleted rows only — retrying the request converges.
    const relatedService = req.scope.resolve(RELATED_PRODUCTS_MODULE) as any
    const existingLinks = await relatedService.listRelatedProductLinks({ source_product_id: productId })
    if (existingLinks.length > 0) {
      await relatedService.deleteRelatedProductLinks(existingLinks.map((l: any) => l.id))
    }
    const existingSettings = await relatedService.listRelatedProductSettings({ source_product_id: productId })
    if (existingSettings.length > 0) {
      await relatedService.deleteRelatedProductSettings(existingSettings.map((s: any) => s.id))
    }
    if (unique.length > 0) {
      await relatedService.createRelatedProductLinks(
        unique.map((targetId, i) => ({
          source_product_id: productId,
          target_product_id: targetId,
          position: i,
        }))
      )
    }
    await relatedService.createRelatedProductSettings([{ source_product_id: productId, mode }])

    const state = await resolveRelatedState(req, productId)
    return res.json(state)
  } catch (error: any) {
    console.error("[related-products PUT error]", error?.stack || error)
    return res.status(500).json({ message: error?.message || "Unknown error" })
  }
}

/**
 * DELETE /admin/products/:id/related — clears every manual link and the mode
 * setting so the effective state falls back to `automatic`.
 */
export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const productId = req.params.id as string
  if (!productId) return res.status(400).json({ message: "id is required" })

  try {
    const relatedService = req.scope.resolve(RELATED_PRODUCTS_MODULE) as any
    const links = await relatedService.listRelatedProductLinks({ source_product_id: productId })
    if (links.length > 0) {
      await relatedService.deleteRelatedProductLinks(links.map((l: any) => l.id))
    }
    const settings = await relatedService.listRelatedProductSettings({ source_product_id: productId })
    if (settings.length > 0) {
      await relatedService.deleteRelatedProductSettings(settings.map((s: any) => s.id))
    }
    return res.json({ mode: "automatic", related: [], total: 0 })
  } catch (error: any) {
    console.error("[related-products DELETE error]", error?.stack || error)
    return res.status(500).json({ message: error?.message || "Unknown error" })
  }
}