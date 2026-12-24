import { MedusaContainer } from "@medusajs/framework/types"
import {
  ContainerRegistrationKeys,
  ModuleRegistrationName,
} from "@medusajs/framework/utils"
import { deleteProductsWorkflow } from "@medusajs/medusa/core-flows"
import { SPEC_ATTRIBUTES_MODULE } from "../modules/spec-attributes"

// ──────────────────────────────────────────────────────────────────────────
// E1-c — Rollback for the DEMO catalog.
//
// Safe cleanup ONLY of records created by seed-demo-catalog.ts:
//  - finds all products whose handle starts with "demo-"
//  - soft-deletes them via the official deleteProductsWorkflow (cascades
//    variants / prices / sales-channel links)
//  - soft-deletes their product_spec_attribute_value rows (this custom table
//    is NOT auto-cascaded because product_id is a plain text field)
//  - does NOT touch spec attributes / groups (kept for reuse), does NOT touch
//    any non-demo product, uses only official services — no raw SQL.
// ──────────────────────────────────────────────────────────────────────────

export default async function unseedDemoCatalog({ container }: { container: MedusaContainer }) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const productModuleService = container.resolve(ModuleRegistrationName.PRODUCT)
  const specService = container.resolve(SPEC_ATTRIBUTES_MODULE) as any

  // 1) Find demo products
  const allProducts = await productModuleService.listProducts(
    {},
    { take: 100000, select: ["id", "handle"] }
  )
  const demoProducts = (allProducts || []).filter((p: any) =>
    typeof p.handle === "string" && p.handle.startsWith("demo-")
  )
  const demoIds = demoProducts.map((p: any) => p.id)

  if (demoIds.length === 0) {
    logger.info("No demo-* products found. Nothing to do.")
    return
  }
  logger.info(`Found ${demoIds.length} demo-* products to remove`)

  // 2) Soft-delete their product_spec_attribute_value rows (custom table, not auto-cascaded)
  let removedSpecRows = 0
  for (const id of demoIds) {
    const rows = await specService.listProductSpecAttributeValues({ product_id: id })
    if (rows && rows.length > 0) {
      await specService.softDeleteProductSpecAttributeValues(rows.map((r: any) => r.id))
      removedSpecRows += rows.length
    }
  }
  logger.info(`Soft-deleted ${removedSpecRows} product_spec_attribute_value rows`)

  // 3) Soft-delete products via official workflow (cascades variants + prices + SC links)
  await deleteProductsWorkflow(container).run({ input: { ids: demoIds } })
  logger.info(`Soft-deleted ${demoIds.length} products via deleteProductsWorkflow`)

  logger.info("=== UNSEED DEMO CATALOG COMPLETE ===")
  logger.info(`Products removed: ${demoIds.length} | Spec-value rows removed: ${removedSpecRows}`)
}