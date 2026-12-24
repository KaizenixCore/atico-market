import { MedusaService } from "@medusajs/framework/utils"
import RelatedProductSetting from "./models/related-product-setting"
import RelatedProductLink from "./models/related-product-link"

/**
 * C5.3 related-products service.
 *
 * Persists two independent concepts:
 *   - RelatedProductSetting: one effective mode (automatic/manual/hybrid) per
 *     source product; absence of a row means effective `automatic`.
 *   - RelatedProductLink: ordered, directional source -> target manual links.
 *
 * Cross-module referential integrity is intentionally NOT enforced with a
 * direct SQL foreign key to Medusa core `product` (no verified safe precedent
 * in this repo for custom-module → core-product FKs with soft delete).
 * Instead, source/target products are validated through the Product module
 * service at each API boundary and missing/deleted targets are filtered at
 * read time. See the module README comments in the API routes.
 */
class RelatedProductsService extends MedusaService({
  RelatedProductSetting,
  RelatedProductLink,
}) {}

export default RelatedProductsService