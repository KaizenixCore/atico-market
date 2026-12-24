import { MedusaService } from "@medusajs/framework/utils"
import ProductAttribute from "./models/product-attribute"
import ProductAttributeValue from "./models/product-attribute-value"

class ProductAttributeService extends MedusaService({
  ProductAttribute,
  ProductAttributeValue,
}) {}

export default ProductAttributeService