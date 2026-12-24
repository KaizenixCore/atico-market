import { MedusaRequest, MedusaResponse, refetchEntities } from "@medusajs/framework/http"
import { ContainerRegistrationKeys, ModuleRegistrationName } from "@medusajs/framework/utils"

/**
 * G30 — POST /admin/products/:id/restore
 *
 * Inverse of the (soft) DELETE /admin/products/:id endpoint: sets
 * deleted_at = NULL on the product so it becomes visible again in the admin
 * "Active" tab and in the storefront.
 *
 * Rules (G30 ticket):
 *  - ONLY deleted_at is touched on the product row — no other field is updated.
 *  - If the original soft delete cascaded to the product's variant rows, those
 *    variant rows are restored the same way (soft-delete inverse).
 *  - There is NO hard delete anywhere in this flow.
 *  - Idempotent: restoring a live product returns 400; restoring a product
 *    that does not exist returns 404.
 *
 * Auth: protected by the default /admin auth (same as the sibling routes
 * [id]/related and [id]/sale-price).
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const productId = req.params.id as string
  if (!productId) {
    return res.status(400).json({ message: "id is required" })
  }

  const logger = req.scope.resolve(ContainerRegistrationKeys.LOGGER)
  const productModuleService = req.scope.resolve(ModuleRegistrationName.PRODUCT)

  try {
    const { data } = await refetchEntities({
      entity: "product",
      idOrFilter: { id: productId },
      scope: req.scope,
      fields: ["id", "deleted_at"],
      withDeleted: true,
    })
    const product = Array.isArray(data) ? data[0] : data
    if (!product) {
      return res.status(404).json({ message: "محصول یافت نشد" })
    }
    if (product.deleted_at === null) {
      return res.status(400).json({ message: "این محصول در حالت حذف‌شده نیست" })
    }

    await productModuleService.restoreProducts([productId])

    // The admin soft delete cascades product -> variants (both carry deleted_at),
    // so restore the product's soft-deleted variant rows too.
    if (typeof (productModuleService as any).restoreProductVariants === "function") {
      const variantResult = await refetchEntities({
        entity: "variants",
        idOrFilter: { product_id: productId },
        scope: req.scope,
        fields: ["id", "deleted_at"],
        withDeleted: true,
      })
      const variantIds = (variantResult.data || [])
        .filter((v: any) => v && v.deleted_at !== null)
        .map((v: any) => v.id)
      if (variantIds.length > 0) {
        await (productModuleService as any).restoreProductVariants(variantIds)
      }
    }

    return res.json({ id: productId, restored: true })
  } catch (error: any) {
    logger.error(`[admin products/:id/restore error] ${error?.stack || error}`)
    return res.status(500).json({ message: error?.message || "Unknown error" })
  }
}