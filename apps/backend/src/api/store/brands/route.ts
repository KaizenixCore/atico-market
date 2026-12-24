import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { BRAND_MODULE } from "../../../modules/brand"

/**
 * GET /store/brands → public list of ACTIVE brands (deleted rows excluded).
 *
 * Powers the storefront /brands index. Only brands with a latin-kebab slug
 * get a dedicated page, so a slug is included in the payload; clients show a
 * plain card (no link) when slug is null. is_active=false hides the brand
 * everywhere on the storefront.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const brandService = req.scope.resolve(BRAND_MODULE)
  const brands = await brandService.listBrands(
    { is_active: true },
    { order: { name: "ASC" } }
  )
  res.json({
    brands: brands || [],
  })
}