import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { BRAND_MODULE } from "../../../../modules/brand"

/**
 * GET /store/brands/:slug → one ACTIVE brand by its latin-kebab slug.
 *
 * 200 → { brand } (name is what product.metadata.brand holds — the storefront
 *        scopes product listing/facets through the existing brand=NAME filter)
 * 404 → unknown slug OR the brand is deactivated (is_active=false) — the page
 *        applies the same "never leak that it exists" rule as CMS drafts.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const brandService = req.scope.resolve(BRAND_MODULE)
  const { slug } = req.params as { slug?: string }

  if (!slug) {
    return res.status(400).json({ message: "slug الزامی است" })
  }

  const brands = await brandService.listBrands(
    { slug, is_active: true },
    { take: 1 }
  )
  const brand = Array.isArray(brands) && brands.length > 0 ? brands[0] : null

  if (!brand) {
    return res.status(404).json({ message: "برند یافت نشد" })
  }

  res.json({ brand })
}