import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import {
  computePurchaseTotals,
  parsePageParams,
  resolveSupplierService,
  serializePurchase,
  serializeSupplier,
} from "../../helpers"

/**
 * GET /admin/suppliers/:id/purchases?page=&pageSize= (max 50)
 *
 * Paginated purchase history (latest first) PLUS totals over ALL rows:
 *   purchase_count, total_quantity, total_amount_toman,
 *   last_purchased_at, last_unit_cost_toman
 * Read-only, ADMIN-ONLY.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const { id } = req.params as { id?: string }
  if (!id) return res.status(400).json({ message: "شناسه تامین‌کننده الزامی است" })

  try {
    const service = resolveSupplierService(req.scope)
    const found = await service.listSuppliers({ id }, { take: 1, withDeleted: true })
    const supplier = Array.isArray(found) && found.length > 0 ? found[0] : null
    if (!supplier) return res.status(404).json({ message: "تامین‌کننده یافت نشد" })

    const rows = await service.listSupplierPurchases(
      { supplier_id: id },
      { order: { purchased_at: "DESC" } }
    )
    const all = rows || []
    const totals = computePurchaseTotals(all)

    const { page, pageSize, skip } = parsePageParams(req.query)
    const total = all.length
    const pageRows = all.slice(skip, skip + pageSize).map(serializePurchase)

    return res.json({
      supplier: serializeSupplier(supplier),
      purchases: pageRows,
      count: total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      totals,
    })
  } catch (err) {
    console.error(
      "[admin/suppliers/:id/purchases error]",
      err instanceof Error ? err.message : err
    )
    return res.status(500).json({ message: "خطا در دریافت خریدهای تامین‌کننده." })
  }
}
