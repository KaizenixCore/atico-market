import { MedusaService } from "@medusajs/framework/utils"
import ProductCost from "./models/product-cost"

class ProductCostService extends MedusaService({
  ProductCost,
}) {}

export default ProductCostService
