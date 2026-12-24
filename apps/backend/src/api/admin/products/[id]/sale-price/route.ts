import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys, ModuleRegistrationName } from "@medusajs/framework/utils"
import { getProductSaleInfo } from "../../../../../lib/price-sale-info"

/**
 * GET /admin/products/:id/sale-price
 *
 * Returns the LIVE sale info for a product's variants — the same source the
 * storefront reads (active sale price lists), so the admin "auto" badge and
 * the storefront discount badge can never disagree.
 *
 * Response:
 * {
 *   product_id,
 *   is_on_sale: bool,
 *   max_discount_percent: number,
 *   variants: [{ variant_id, base_amount, sale_amount,
 *                price_list_type, discount_percent }]
 * }
 *
 * Additive-only: no existing route is touched. Admin-auth protected by default.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const productId = req.params.id as string
  if (!productId) {
    return res.status(400).json({ message: "id is required" })
  }

  const logger = req.scope.resolve(ContainerRegistrationKeys.LOGGER)
  const productModuleService = req.scope.resolve(ModuleRegistrationName.PRODUCT)

  try {
    const found = await productModuleService.listProducts(
      { id: productId },
      { take: 1, select: ["id"] }
    )
    if (!found || found.length === 0) {
      return res.status(404).json({ message: "محصول یافت نشد" })
    }

    const saleInfo = await getProductSaleInfo(req.scope, productId)
    return res.json(saleInfo)
  } catch (error: any) {
    logger.error("[admin sale-price GET error]", error?.stack || error)
    return res.status(500).json({ message: error?.message || "Unknown error" })
  }
}