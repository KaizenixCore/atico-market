import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { BRAND_MODULE } from "../../../../../modules/brand"
import { Pool } from "pg"

/**
 * G34 — DELETE /admin/brands/:id/permanent
 *
 * Irreversible HARD delete, allowed ONLY for a brand that is ALREADY
 * soft-deleted («حذف‌شده‌ها» tab) — a live brand can never be purged straight
 * from the فعال tab, mirroring the G31 products safety layer.
 *
 * Note: products reference brands by NAME (metadata.brand is a string, no FK),
 * so there is no order/referencing-row lock — after a purge the brand simply
 * stops appearing while product metadata keeps the plain name string.
 */
const dbPool = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    "postgres://atico:atico_pass@localhost/medusa-my-medusa-store",
  max: 2,
})

export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const brandService = req.scope.resolve(BRAND_MODULE)
  const { id } = req.params as { id?: string }

  if (!id) {
    return res.status(400).json({ message: "شناسه برند الزامی است" })
  }

  try {
    // 1) must exist AND already be soft-deleted (safety layer — never purge live)
    const found = await brandService.listBrands({ id }, { take: 1, withDeleted: true })
    const brand = Array.isArray(found) && found.length > 0 ? found[0] : null
    if (!brand) {
      return res.status(404).json({ message: "برند یافت نشد" })
    }
    if (brand.deleted_at === null) {
      return res.status(400).json({
        type: "not_soft_deleted",
        message:
          "حذف دائمی فقط برای برندهای «حذف‌شده» ممکن است. ابتدا برند را حذف کنید تا به تب حذف‌شده‌ها برود.",
      })
    }

    // 2) irreversible purge (guarded by the soft-deleted check above)
    const { rowCount } = await dbPool.query(
      `DELETE FROM brand WHERE id = $1 AND deleted_at IS NOT NULL`,
      [id]
    )
    if (!rowCount) {
      return res.status(404).json({ message: "برند یافت نشد" })
    }

    return res.json({ id, name: brand.name, permanent: true })
  } catch (error) {
    console.error(
      "[admin/brands/:id/permanent error]",
      error instanceof Error ? error.message : error
    )
    return res.status(500).json({ message: "خطا در حذف دائمی برند." })
  }
}