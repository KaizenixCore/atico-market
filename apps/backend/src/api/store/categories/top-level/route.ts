import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ModuleRegistrationName } from "@medusajs/framework/utils"

/**
 * GET /store/categories/top-level — the top-level (root) product categories,
 * used to build the Best Sellers category tabs. Read-only, publishable key.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  try {
    const productModule = req.scope.resolve(ModuleRegistrationName.PRODUCT) as any
    const cats = await productModule.listProductCategories(
      { is_internal: false },
      { take: 500, select: ["id", "name", "handle", "parent_category_id"], order: { name: "ASC" as const } }
    )
    res.json({
      // Only ROOT categories (parent_category_id null). Selecting the field is
      // required — it's not returned otherwise.
      categories: (cats || [])
        .filter((c: any) => !c.parent_category_id)
        .map((c: any) => ({ id: c.id, name: c.name, handle: c.handle })),
    })
  } catch (e: any) {
    res.status(500).json({ message: "خطا در خواندن دسته‌بندی‌ها", error: e?.message })
  }
}