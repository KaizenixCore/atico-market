import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import {
  BulkProductBodySchema,
  PRODUCT_ERRORS,
  applyBulkProductRows,
  resolveBulkProductDefaults,
  validateBulkProductRows,
} from "../product-helpers"

/**
 * G61-S2 — POST /admin/bulk-products/product[?dry_run=1]
 *
 * Bulk CREATE + UPDATE of single-variant products (core + content + stock).
 * MAX_ROWS=50/request (enforced by the zod body schema).
 *
 *   dry_run=1    -> validate every row (zod, categories exist, handle/sku
 *                   uniqueness incl. duplicates WITHIN the batch), ZERO writes:
 *                   { dry_run: true, requested, ok[], row_errors[] }.
 *   non-dry-run  -> process rows SEQUENTIALLY; each product is its own
 *                   core-flow workflow (per-product atomicity). Partial success
 *                   is reported:
 *                   { requested, created[{client_key, product_id, already_exists}],
 *                     updated[{client_key, product_id}],
 *                     failed[{client_key, code, message}] }.
 *
 * Every product/variant/inventory write goes through a Medusa core-flow
 * workflow — never raw pg. There is deliberately no /store counterpart.
 */
const DRY_RUN_TRUTHY = new Set(["1", "true", "yes", "on"])

export async function POST(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const logger = req.scope.resolve(ContainerRegistrationKeys.LOGGER)
  const rawDryRun = String((req.query.dry_run as string) ?? "").toLowerCase()
  const dryRun = DRY_RUN_TRUTHY.has(rawDryRun)

  try {
    const parsed = BulkProductBodySchema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({
        message: "دادهٔ محصول گروهی نامعتبر است",
        errors: parsed.error.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      })
    }

    const rows = parsed.data.rows

    let defaults
    try {
      defaults = await resolveBulkProductDefaults(req.scope)
    } catch (error: any) {
      // Ambiguous environment (>1 sales channel / stock location / region) must
      // never be guessed — refuse the whole request.
      return res.status(409).json({
        message: error?.message || PRODUCT_ERRORS.defaultsUnresolved,
        code: PRODUCT_ERRORS.defaultsUnresolved,
      })
    }

    const validation = await validateBulkProductRows(req.scope, rows)

    if (dryRun) {
      return res.json({
        dry_run: true,
        requested: rows.length,
        ok: validation.ok,
        row_errors: validation.errors,
      })
    }

    const applied = await applyBulkProductRows(req.scope, rows, validation.ok, defaults)

    return res.json({
      dry_run: false,
      requested: rows.length,
      created: applied.created,
      updated: applied.updated,
      failed: [
        ...validation.errors.map((e) => ({
          client_key: e.client_key,
          code: e.code,
          message: e.message,
        })),
        ...applied.failed,
      ],
    })
  } catch (error: any) {
    logger?.error?.(`[bulk-products product error] ${error?.stack || error}`)
    return res.status(500).json({ message: error?.message || "Unknown error" })
  }
}
