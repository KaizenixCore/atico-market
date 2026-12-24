import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { BRAND_MODULE } from "../../../../../modules/brand"

/**
 * G34 — POST /admin/brands/:id/restore
 *
 * Inverse of the soft DELETE: sets deleted_at = NULL so the brand becomes
 * visible again in the «فعال» tab, the public brand list and — when it had a
 * slug — the storefront /brands/:slug page. Idempotent: restoring a live
 * brand returns 404 (it is not in the deleted set).
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const brandService = req.scope.resolve(BRAND_MODULE)
  const { id } = req.params as { id?: string }

  if (!id) {
    return res.status(400).json({ message: "شناسه برند الزامی است" })
  }

  try {
    const found = await brandService.listBrands({ id }, { take: 1, withDeleted: true })
    const brand = Array.isArray(found) && found.length > 0 ? found[0] : null
    if (!brand || brand.deleted_at === null) {
      return res.status(404).json({ message: "این برند در حالت حذف‌شده نیست" })
    }
    await brandService.restoreBrands([id])
    res.json({ id, name: brand.name, restored: true })
  } catch (err) {
    console.error("[admin/brands/:id/restore error]", err instanceof Error ? err.message : err)
    return res.status(500).json({ message: "خطا در بازیابی برند." })
  }
}