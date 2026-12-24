import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { BRAND_MODULE } from "../../../../modules/brand"
import { normalizeOnWrite } from "../../../../modules/modules/media-utils"
import { isUniqueViolation } from "../../../../modules/content/pages-utils"
import { normalizeBrandSlug } from "../route"

/**
 * PATCH /admin/brands/:id → update name/logo/description/slug/is_active.
 *
 * Any field may be partially updated. slug is optional; an empty string
 * clears it (no dedicated page). A duplicate live slug → 409.
 *
 * DELETE /admin/brands/:id → SOFT delete (deleted_at = now) — same as the
 * products flow G30: the row leaves the فعال tab and lands in «حذف‌شده‌ها».
 * The hard/irreversible purge lives in [id]/permanent and refuses brands
 * that are not already soft-deleted.
 */
export async function PATCH(req: MedusaRequest, res: MedusaResponse) {
  const brandService = req.scope.resolve(BRAND_MODULE)
  const { id } = req.params as { id?: string }
  const body = (req.body || {}) as Record<string, any>

  if (!id) {
    return res.status(400).json({ message: "شناسه برند الزامی است" })
  }

  normalizeOnWrite(body, { mediaKeys: ["logo_url", "logo", "banner"] })

  const data: Record<string, any> = {}

  if (typeof body.name === "string") {
    const name = body.name.trim()
    if (!name) {
      return res.status(400).json({ message: "نام برند نمی‌تواند خالی باشد" })
    }
    data.name = name
  }

  if (typeof body.logo_url === "string") data.logo_url = body.logo_url.trim() || null
  if (typeof body.description === "string") data.description = body.description.trim() || null
  if (typeof body.is_active === "boolean") data.is_active = body.is_active

  /** G45 — ترتیب نمایش در سکشن «برندها» (حالت خودکار) با clamp دفاعی. */
  if (body.sort_order !== undefined && body.sort_order !== null) {
    data.sort_order = Math.max(0, Math.floor(Number(body.sort_order) || 0))
  }

  if (body.slug !== undefined) {
    const { slug, error } = normalizeBrandSlug(body.slug)
    if (error) {
      return res.status(400).json({ message: error })
    }
    data.slug = slug || null
  }

  try {
    const updated = await brandService.updateBrands({ selector: { id }, data })
    const brand = Array.isArray(updated) ? updated[0] : null
    if (!brand) {
      return res.status(404).json({ message: "برند یافت نشد" })
    }
    res.json({ brand })
  } catch (err) {
    if (isUniqueViolation(err)) {
      return res.status(409).json({ message: "برند دیگری با این slug ثبت شده است؛ از slug دیگری استفاده کنید." })
    }
    console.error("[admin/brands/:id PATCH error]", err instanceof Error ? err.message : err)
    return res.status(500).json({ message: "خطا در ذخیره تغییرات برند." })
  }
}

export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const brandService = req.scope.resolve(BRAND_MODULE)
  const { id } = req.params as { id?: string }

  if (!id) {
    return res.status(400).json({ message: "شناسه برند الزامی است" })
  }

  try {
    const found = await brandService.listBrands({ id }, { take: 1 })
    const brand = Array.isArray(found) && found.length > 0 ? found[0] : null
    if (!brand) {
      return res.status(404).json({ message: "برند یافت نشد" })
    }
    await brandService.softDeleteBrands([id])
    res.json({ id, name: brand.name, soft: true })
  } catch (err) {
    console.error("[admin/brands/:id DELETE error]", err instanceof Error ? err.message : err)
    return res.status(500).json({ message: "خطا در حذف برند." })
  }
}