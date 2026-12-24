// Dedicated re-key endpoint for per-variant sale data after variant
// recreation (C4). POST /admin/sale-prices/rekey
import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { Modules } from "@medusajs/framework/utils"
import { Pool } from "pg"

const dbPool = new Pool({
  connectionString: process.env.DATABASE_URL || "postgres://atico:atico_pass@localhost/medusa-my-medusa-store",
  max: 1,
})

function normaliseSalePercent(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null
  if (typeof raw !== "number" && typeof raw !== "string") return null
  const n = Number(raw)
  if (!Number.isFinite(n)) return null
  const int = Math.round(n)
  if (int <= 0 || int >= 100) return null
  return int
}

function readSalePercents(metadata: Record<string, unknown> | null | undefined): Record<string, number> {
  const raw = metadata?.sale_percents
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {}
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const n = normaliseSalePercent(v)
    if (n !== null) out[k] = n
  }
  return out
}

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = req.body as Record<string, unknown>
  const productId = typeof body.product_id === "string" ? body.product_id : ""
  const oldToNewRaw = body.old_to_new

  if (!productId || !oldToNewRaw || typeof oldToNewRaw !== "object" || Array.isArray(oldToNewRaw)) {
    return res.status(400).json({ message: "product_id and old_to_new map are required" })
  }

  const oldToNew: Record<string, string> = {}
  for (const [oldId, newId] of Object.entries(oldToNewRaw as Record<string, unknown>)) {
    if (typeof newId === "string" && newId && oldId !== newId) oldToNew[oldId] = newId
  }
  if (Object.keys(oldToNew).length === 0) {
    return res.json({ action: "rekey", rekeyed: 0, pruned: 0, titleRekeyed: 0 })
  }

  const client = await dbPool.connect()
  try {
    await client.query("BEGIN")
    const productModuleService = req.scope.resolve(Modules.PRODUCT) as any
    const product = await productModuleService.retrieveProduct(productId, {})
    const existingMetadata: Record<string, unknown> = (product.metadata as Record<string, unknown>) || {}
    const percents = readSalePercents(existingMetadata)

    const newPercents: Record<string, number> = {}
    let rekeyed = 0
    let pruned = 0
    for (const [oldId, pct] of Object.entries(percents)) {
      const newId = oldToNew[oldId]
      if (newId) {
        newPercents[newId] = pct
        rekeyed++
      } else {
        newPercents[oldId] = pct
        console.error(
          `[sale-prices rekey] ERROR: no new variant id for old key ${oldId} (percent ${pct}) on product ${productId}. Left untouched.`
        )
        pruned++
      }
    }

    let titleRekeyed = 0
    for (const [oldId, newId] of Object.entries(oldToNew)) {
      const oldTitle = `sale:${oldId}`
      const newTitle = `sale:${newId}`
      const upd = await client.query(
        `UPDATE price_list
         SET title = $1, updated_at = now()
         WHERE title = $2 AND type = 'sale' AND deleted_at IS NULL
           AND NOT EXISTS (SELECT 1 FROM price_list p2 WHERE p2.title = $1 AND p2.type = 'sale' AND p2.deleted_at IS NULL)
         RETURNING id`,
        [newTitle, oldTitle]
      )
      titleRekeyed += upd.rowCount || 0
    }

    const updatedMetadata: Record<string, unknown> = { ...existingMetadata }
    updatedMetadata.sale_percents = newPercents
    await productModuleService.updateProducts(productId, { metadata: updatedMetadata })

    await client.query("COMMIT")
    res.json({ action: "rekey", rekeyed, pruned, titleRekeyed })
  } catch (error: any) {
    await client.query("ROLLBACK")
    console.error("[sale-prices rekey error]", error?.stack || error)
    res.status(500).json({ message: error?.message || "Unknown error", error: error?.stack })
  } finally {
    client.release()
  }
}