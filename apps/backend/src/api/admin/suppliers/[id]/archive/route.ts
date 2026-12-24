import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ArchiveBodySchema, resolveSupplierService, serializeSupplier } from "../../helpers"

/**
 * POST /admin/suppliers/:id/archive  body: { archived: boolean }
 *
 * G60-A — the SOFT delete / restore toggle (deleted_at).
 *   archived=true  -> softDeleteSuppliers  (leaves «فعال», lands in «بایگانی»)
 *   archived=false -> restoreSuppliers     (back into «فعال»)
 * Idempotent: toggling to the current state returns changed=false, not an error.
 * ADMIN-ONLY.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const service = resolveSupplierService(req.scope)
  const { id } = req.params as { id?: string }
  if (!id) return res.status(400).json({ message: "شناسه تامین‌کننده الزامی است" })

  const parsed = ArchiveBodySchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({
      message: "بدنهٔ درخواست نامعتبر است",
      errors: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    })
  }
  const wanted = parsed.data.archived

  try {
    const rows = await service.listSuppliers({ id }, { take: 1, withDeleted: true })
    const supplier = Array.isArray(rows) && rows.length > 0 ? rows[0] : null
    if (!supplier) return res.status(404).json({ message: "تامین‌کننده یافت نشد" })

    const isArchived = supplier.deleted_at !== null && supplier.deleted_at !== undefined

    if (wanted === isArchived) {
      // Idempotent no-op: already in the requested state.
      const current = await service.listSuppliers({ id }, { take: 1, withDeleted: true })
      return res.json({
        supplier: serializeSupplier(current?.[0] ?? supplier),
        archived: isArchived,
        changed: false,
      })
    }

    if (wanted) {
      await service.softDeleteSuppliers([id])
    } else {
      await service.restoreSuppliers([id])
    }

    const after = await service.listSuppliers({ id }, { take: 1, withDeleted: true })
    return res.json({
      supplier: serializeSupplier(after?.[0] ?? supplier),
      archived: wanted,
      changed: true,
    })
  } catch (err) {
    console.error("[admin/suppliers/:id/archive error]", err instanceof Error ? err.message : err)
    return res.status(500).json({ message: "خطا در تغییر وضعیت بایگانی تامین‌کننده." })
  }
}
