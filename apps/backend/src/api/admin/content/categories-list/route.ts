import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ModuleRegistrationName } from "@medusajs/framework/utils"

/**
 * GET /admin/content/categories-list — read-only lookup for the category
 * dropdown in the admin. SELECTs id/name/handle from the real product_category
 * catalog; performs NO writes on the catalog (L2).
 */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const productModuleService = (req.scope as any).resolve(ModuleRegistrationName.PRODUCT)
  const cats = await productModuleService.listProductCategories(
    { is_internal: false },
    { take: 500, select: ["id", "name", "handle", "parent_category_id"] }
  )

  res.json({
    categories: (cats || []).map((c: any) => ({
      id: c.id,
      name: c.name,
      handle: c.handle,
      parent_category_id: c.parent_category_id,
    })),
  })
}