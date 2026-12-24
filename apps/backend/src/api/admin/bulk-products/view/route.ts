import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { BulkViewBodySchema, buildBulkView, parseBulkViewParams } from "../helpers"

/**
 * G61-S1 — POST /admin/bulk-products/view
 *
 * Bulk READ (admin-only): products + variants + effective cost row (variant
 * wins, else product-level) + engine output + live prices / sale window +
 * drift + stock levels. Read-only — never writes.
 *
 * The id-less path is ALWAYS capped/paginated (limit <= 500, offset) by
 * parseBulkViewParams, so a single request can never scan the whole catalog.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const logger = req.scope.resolve(ContainerRegistrationKeys.LOGGER)
  try {
    const parsed = BulkViewBodySchema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({
        message: "پارامترهای نمایش گروهی نامعتبر است",
        errors: parsed.error.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      })
    }

    const params = parseBulkViewParams(parsed.data)
    const view = await buildBulkView(req.scope, params)
    return res.json(view)
  } catch (error: any) {
    logger?.error?.(`[bulk-products view error] ${error?.stack || error}`)
    return res.status(500).json({ message: error?.message || "Unknown error" })
  }
}