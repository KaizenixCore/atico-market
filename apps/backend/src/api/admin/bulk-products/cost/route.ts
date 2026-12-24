import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import {
  BulkCostBodySchema,
  applyBulkCostsWithPrices,
  applyCostRowsInTransaction,
  buildBulkView,
  enforceApplyMaxRows,
  resolveUpdatedBy,
  validateBulkCostRows,
} from "../helpers"

/**
 * G61-S1 (+G61-S3) — POST /admin/bulk-products/cost[?dry_run=1][&apply=1]
 *
 * Bulk cost write. Every row is validated (product/variant/supplier
 * existence, within-batch duplicate targets, optional expected_updated_at ->
 * STALE_ROW, pricing engine incl. PRICE_INPUTS_MISSING) BEFORE any write.
 *
 *   dry_run=1            -> { dry_run: true, requested, ok[], row_errors[] },
 *                           NO writes (apply=1 is ignored in dry-run mode).
 *   apply=1 (G61-S3)     -> «ذخیره و اعمال»: save cost rows AND apply the
 *                           computed prices in one call, exactly like the
 *                           single-product pricing tab. Per-product atomicity
 *                           (each product is its own transaction; a failure in
 *                           one product never touches another). Rows cap:
 *                           APPLY_MAX_ROWS (50). Response:
 *                           { requested, applied[{product_id, list_toman,
 *                             sale_toman?}], failed[{product_id, code,
 *                             message}] }. Idempotent: identical inputs produce
 *                           zero writes on re-apply.
 *   neither              -> single transaction, all-or-nothing, idempotent. Any
 *                           row error aborts the WHOLE batch (400, zero writes).
 *                           On success: { requested, success, failed: [],
 *                           view }.
 *
 * updated_by derives from req.auth_context.actor_id; any body value is
 * ignored (G61 amendment).
 */
const DRY_RUN_TRUTHY = new Set(["1", "true", "yes", "on"])
const APPLY_TRUTHY = new Set(["1", "true", "yes", "on"])

export async function POST(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const logger = req.scope.resolve(ContainerRegistrationKeys.LOGGER)
  const rawDryRun = String((req.query.dry_run as string) ?? "").toLowerCase()
  const dryRun = DRY_RUN_TRUTHY.has(rawDryRun)
  const rawApply = String((req.query.apply as string) ?? "").toLowerCase()
  const applyPrices = !dryRun && APPLY_TRUTHY.has(rawApply)

  try {
    const parsed = BulkCostBodySchema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({
        message: "داده‌ٔ هزینهٔ گروهی نامعتبر است",
        errors: parsed.error.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      })
    }

    const rows = parsed.data.rows
    // G61: writer identity comes from the JWT actor — never from the body.
    const updatedBy = resolveUpdatedBy(req.auth_context?.actor_id, (req.body as any)?.updated_by)

    // G61-S3 — apply=1 drops the row cap from MAX_ROWS (500) to APPLY_MAX_ROWS (50).
    const rowLimit = enforceApplyMaxRows(applyPrices, rows.length)
    if (!rowLimit.ok) {
      return res.status(400).json({
        message: "دادهٔ هزینهٔ گروهی نامعتبر است",
        errors: [{ path: "rows", message: rowLimit.code }],
      })
    }

    const validation = await validateBulkCostRows(req.scope, rows)

    if (dryRun) {
      return res.json({
        dry_run: true,
        requested: rows.length,
        ok: validation.ok,
        row_errors: validation.errors,
      })
    }

    if (applyPrices) {
      const { applied, failed } = await applyBulkCostsWithPrices(
        req.scope,
        rows,
        validation,
        updatedBy
      )
      return res.json({
        dry_run: false,
        apply: true,
        requested: rows.length,
        applied,
        failed,
      })
    }

    if (validation.errors.length > 0) {
      return res.status(400).json({
        dry_run: false,
        requested: rows.length,
        success: 0,
        failed: validation.errors,
        view: null,
      })
    }

    const saved = await applyCostRowsInTransaction(req.scope, rows, updatedBy)

    const affectedIds = Array.from(new Set(rows.map((r) => r.product_id)))
    const view = await buildBulkView(req.scope, {
      ids: affectedIds,
      limit: Math.min(500, Math.max(1, affectedIds.length)),
      offset: 0,
      q: null,
      status: null,
    })

    return res.json({
      dry_run: false,
      requested: rows.length,
      success: saved.length,
      failed: [],
      view,
    })
  } catch (error: any) {
    logger?.error?.(`[bulk-products cost error] ${error?.stack || error}`)
    return res.status(500).json({ message: error?.message || "Unknown error" })
  }
}