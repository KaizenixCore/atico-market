import { MedusaService } from "@medusajs/framework/utils"
import Supplier from "./models/supplier"
import SupplierPurchase from "./models/supplier-purchase"

class SupplierService extends MedusaService({
  Supplier,
  SupplierPurchase,
}) {}

export default SupplierService
