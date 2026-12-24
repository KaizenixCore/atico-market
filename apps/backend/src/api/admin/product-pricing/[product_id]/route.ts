import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { Modules, ContainerRegistrationKeys } from "@medusajs/framework/utils"
import {
  PutPricingBodySchema,
  buildPricingView,
  upsertCostRow,
  type CostRowRecord,
} from "../helpers"
import { evaluateSupplierSelection, loadSupplierLookup } from "../../suppliers/helpers"

/**
 * G59-B1 — admin-only cost data + computed prices for ONE product.
 *
 * NOTE the path: /admin/product-pricing/* — deliberately NOT /admin/products*,
 * so this never passes through the existing product middlewares
 * (productMediaNormalize / productBlocksSanitize / productReactCompile) and no
 * existing matcher is touched.
 *
 * There is no /store counterpart for this route: cost data must stay admin-only
 * (GET /store/products exposes product metadata to anyone holding the
 * publishable key, so metadata is NOT a safe home for cost).
 */

async function assertProductExists(scope: any, productId: string): Promise<boolean> {
  const productModuleService = scope.resolve(Modules.PRODUCT) as any
  try {
    const found = await productModuleService.listProducts(
      { id: productId },
      { take: 1, select: ["id"] }
    )
    return Array.isArray(found) && found.length > 0
  } catch {
    return false
  }
}

/**
 * GET /admin/product-pricing/:product_id
 * -> cost rows + engine result + LIVE list/special prices + drift flags
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const productId = req.params.product_id as string
  if (!productId) {
    return res.status(400).json({ message: "product_id is required" })
  }

  const logger = req.scope.resolve(ContainerRegistrationKeys.LOGGER)
  try {
    if (!(await assertProductExists(req.scope, productId))) {
      return res.status(404).json({ message: "محصول یافت نشد" })
    }
    const view = await buildPricingView(req.scope, productId)
    return res.json(view)
  } catch (error: any) {
    logger?.error?.(`[product-pricing GET error] ${error?.stack || error}`)
    return res.status(500).json({ message: error?.message || "Unknown error" })
  }
}

/**
 * PUT /admin/product-pricing/:product_id
 * -> upsert cost rows. Writes NO prices (that is POST .../apply).
 */
export async function PUT(req: MedusaRequest, res: MedusaResponse) {
  const productId = req.params.product_id as string
  if (!productId) {
    return res.status(400).json({ message: "product_id is required" })
  }

  const logger = req.scope.resolve(ContainerRegistrationKeys.LOGGER)
  const parsed = PutPricingBodySchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({
      message: "دادهٔ هزینه نامعتبر است",
      errors: parsed.error.issues.map((i) => ({
        path: i.path.join("."),
        message: i.message,
      })),
    })
  }

  try {
    if (!(await assertProductExists(req.scope, productId))) {
      return res.status(404).json({ message: "محصول یافت نشد" })
    }

    // G60-A — validate every structured supplier reference BEFORE writing:
    // it must exist, not be archived (deleted_at) and be is_active=true, else
    // 400. A null/absent supplier_id keeps the legacy free-text fallback valid.
    const supplierIds = parsed.data.rows.map((r) => r.supplier_id ?? null)
    const supplierLookup = await loadSupplierLookup(req.scope, supplierIds)
    const supplierErrors: Array<{ path: string; message: string }> = []
    parsed.data.rows.forEach((r, i) => {
      const verdict = evaluateSupplierSelection({
        supplierId: r.supplier_id ?? null,
        supplier: r.supplier_id ? supplierLookup.get(r.supplier_id) ?? null : undefined,
      })
      if (!verdict.ok) {
        supplierErrors.push({ path: `rows.${i}.supplier_id`, message: verdict.message })
      }
    })
    if (supplierErrors.length > 0) {
      return res.status(400).json({
        message: "تامین‌کنندهٔ انتخابی نامعتبر است",
        errors: supplierErrors,
      })
    }

    const updatedBy = parsed.data.updated_by ?? null
    const saved: CostRowRecord[] = []
    for (const row of parsed.data.rows) {
      saved.push(await upsertCostRow(req.scope, productId, row, updatedBy))
    }

    const view = await buildPricingView(req.scope, productId)
    return res.json({
      product_id: productId,
      saved,
      prices_written: false,
      view,
    })
  } catch (error: any) {
    logger?.error?.(`[product-pricing PUT error] ${error?.stack || error}`)
    return res.status(500).json({ message: error?.message || "Unknown error" })
  }
}
