import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import {
  RekeyBodySchema,
  listCostRows,
  listLiveVariants,
  resolveCostService,
} from "../../helpers"

/**
 * G59-B1 — POST /admin/product-pricing/:product_id/rekey
 *
 * Moves cost rows from old variant ids to new ones. Purpose: the admin product
 * editor DELETEs and re-creates every variant on each save, so variant ids
 * change; this keeps cost rows attached to the same logical variant (the same
 * job the existing `sale:<old> -> sale:<new>` metadata/price-list rekey does).
 */

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const productId = req.params.product_id as string
  if (!productId) {
    return res.status(400).json({ message: "product_id is required" })
  }

  const logger = req.scope.resolve(ContainerRegistrationKeys.LOGGER)
  const parsed = RekeyBodySchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({
      message: "نقشهٔ جابجایی نامعتبر است",
      errors: parsed.error.issues.map((i) => ({
        path: i.path.join("."),
        message: i.message,
      })),
    })
  }

  try {
    const service = resolveCostService(req.scope)
    const rows = await listCostRows(req.scope, productId)
    const liveVariantIds = new Set((await listLiveVariants(req.scope, productId)).map((v) => v.id))
    const updatedBy = parsed.data.updated_by ?? null

    const moved: Array<{ row_id: string; from: string; to: string }> = []
    const conflicts: Array<{ row_id: string; from: string; to: string; reason: string }> = []
    const notFound: string[] = []

    for (const [oldId, newId] of Object.entries(parsed.data.map)) {
      if (!oldId || !newId) continue
      if (oldId === newId) continue

      const targets = rows.filter((r) => (r.variant_id ?? null) === oldId)
      if (targets.length === 0) {
        notFound.push(oldId)
        continue
      }

      for (const row of targets) {
        const conflict = rows.some(
          (r2) => r2.id !== row.id && (r2.variant_id ?? null) === newId
        )
        if (conflict) {
          conflicts.push({ row_id: row.id, from: oldId, to: newId, reason: "target_already_exists" })
          continue
        }
        await service.updateProductCosts({ id: row.id, variant_id: newId, updated_by: updatedBy })
        moved.push({ row_id: row.id, from: oldId, to: newId })
      }
    }

    const fresh = await listCostRows(req.scope, productId)
    const orphans = fresh
      .filter((r) => r.variant_id !== null && !liveVariantIds.has(r.variant_id))
      .map((r) => ({ id: r.id, product_id: r.product_id, variant_id: r.variant_id }))

    return res.json({
      product_id: productId,
      moved,
      moved_count: moved.length,
      not_found: notFound,
      conflicts,
      orphan_cost_rows: orphans,
    })
  } catch (error: any) {
    logger?.error?.(`[product-pricing rekey error] ${error?.stack || error}`)
    return res.status(500).json({ message: error?.message || "Unknown error" })
  }
}