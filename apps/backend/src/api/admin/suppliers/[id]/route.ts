import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { dbPool } from "../../../../lib/sale-price-writer"
import { isUniqueViolation } from "../../../../modules/content/pages-utils"
import {
  SupplierUpdateSchema,
  countProductRefs,
  countPurchaseRefs,
  evaluateHardDelete,
  normalizeSupplierName,
  resolveSupplierService,
  serializeSupplier,
} from "../helpers"

/**
 * GET    /admin/suppliers/:id  -> one supplier (404 when unknown)
 * PATCH  /admin/suppliers/:id  -> partial update (zod-validated, 409 on dup name)
 * DELETE /admin/suppliers/:id  -> HARD delete, allowed ONLY when the supplier is
 *                                 referenced by neither a product cost row nor a
 *                                 purchase row; otherwise 409 { reason, count }.
 *
 * ADMIN-ONLY (no /store counterpart). The hard delete runs through the shared
 * parameterised pg pool — never a concatenated SQL string.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service = resolveSupplierService(req.scope)
  const { id } = req.params as { id?: string }
  if (!id) return res.status(400).json({ message: "شناسه تامین‌کننده الزامی است" })

  try {
    const rows = await service.listSuppliers({ id }, { take: 1, withDeleted: true })
    const supplier = Array.isArray(rows) && rows.length > 0 ? rows[0] : null
    if (!supplier) return res.status(404).json({ message: "تامین‌کننده یافت نشد" })
    return res.json({ supplier: serializeSupplier(supplier) })
  } catch (err) {
    console.error("[admin/suppliers/:id GET error]", err instanceof Error ? err.message : err)
    return res.status(500).json({ message: "خطا در دریافت تامین‌کننده." })
  }
}

export async function PATCH(req: MedusaRequest, res: MedusaResponse) {
  const service = resolveSupplierService(req.scope)
  const { id } = req.params as { id?: string }
  if (!id) return res.status(400).json({ message: "شناسه تامین‌کننده الزامی است" })

  const parsed = SupplierUpdateSchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({
      message: "دادهٔ تامین‌کننده نامعتبر است",
      errors: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    })
  }

  const data: Record<string, unknown> = {}
  if (parsed.data.name !== undefined) data.name = normalizeSupplierName(parsed.data.name)
  if (parsed.data.phone !== undefined) data.phone = parsed.data.phone || null
  if (parsed.data.address !== undefined) data.address = parsed.data.address || null
  if (parsed.data.notes !== undefined) data.notes = parsed.data.notes || null
  if (parsed.data.is_active !== undefined) data.is_active = parsed.data.is_active

  if (Object.keys(data).length === 0) {
    return res.status(400).json({ message: "هیچ فیلدی برای بروزرسانی ارسال نشده است" })
  }

  try {
    const updated = await service.updateSuppliers({ selector: { id }, data })
    const supplier = Array.isArray(updated) ? updated[0] : null
    if (!supplier) return res.status(404).json({ message: "تامین‌کننده یافت نشد" })
    return res.json({ supplier: serializeSupplier(supplier) })
  } catch (err) {
    if (isUniqueViolation(err)) {
      return res.status(409).json({ message: "تامین‌کننده‌ای با این نام از قبل ثبت شده است." })
    }
    console.error("[admin/suppliers/:id PATCH error]", err instanceof Error ? err.message : err)
    return res.status(500).json({ message: "خطا در ذخیره تغییرات تامین‌کننده." })
  }
}

export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const service = resolveSupplierService(req.scope)
  const { id } = req.params as { id?: string }
  if (!id) return res.status(400).json({ message: "شناسه تامین‌کننده الزامی است" })

  try {
    const rows = await service.listSuppliers({ id }, { take: 1, withDeleted: true })
    const supplier = Array.isArray(rows) && rows.length > 0 ? rows[0] : null
    if (!supplier) return res.status(404).json({ message: "تامین‌کننده یافت نشد" })

    const [productRefs, purchaseRefs] = await Promise.all([
      countProductRefs(req.scope, id),
      countPurchaseRefs(req.scope, id),
    ])
    const verdict = evaluateHardDelete({ productRefs, purchaseRefs })
    if (!verdict.allowed) {
      return res.status(verdict.status).json({
        reason: verdict.reason,
        count: verdict.count,
        message:
          verdict.reason === "product_refs"
            ? `این تامین‌کننده در ${verdict.count} ردیف هزینهٔ محصول استفاده شده و قابل حذف دائمی نیست.`
            : `این تامین‌کننده ${verdict.count} رکورد خرید دارد و قابل حذف دائمی نیست.`,
      })
    }

    const { rowCount } = await dbPool.query(`DELETE FROM supplier WHERE id = $1`, [id])
    if (!rowCount) return res.status(404).json({ message: "تامین‌کننده یافت نشد" })
    return res.json({ id, name: supplier.name, permanent: true })
  } catch (err) {
    console.error("[admin/suppliers/:id DELETE error]", err instanceof Error ? err.message : err)
    return res.status(500).json({ message: "خطا در حذف تامین‌کننده." })
  }
}
