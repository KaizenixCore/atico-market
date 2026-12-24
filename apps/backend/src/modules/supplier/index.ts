import SupplierService from "./service"
import { Module } from "@medusajs/framework/utils"

/** G60-A — registration key used by medusa-config.ts and req.scope.resolve(). */
export const SUPPLIER_MODULE = "supplier"

export default Module(SUPPLIER_MODULE, {
  service: SupplierService,
})
