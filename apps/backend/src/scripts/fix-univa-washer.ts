import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, ModuleRegistrationName } from "@medusajs/framework/utils"
import { linkProductsToSalesChannelWorkflow } from "@medusajs/medusa/core-flows"

// ──────────────────────────────────────────────────────────────────────────
// E2-1 — Fix the real univa-washing-machine-8kg product:
//   (a) remove the wrong "ماشین ظرفشویی" (dishwashers) category link and add
//       the correct "ماشین لباسشویی" (washing-machines) category link
//       (parent "لوازم خانگی بزرگ" / major-appliances is kept).
//   (b) link it to the Default Sales Channel so it is reachable through the
//       storefront catalog (currently it has NO sales-channel link).
// Uses only official product module + sales-channel workflow. No raw SQL.
// ──────────────────────────────────────────────────────────────────────────

const WASHER_HANDLE = "univa-washing-machine-8kg"
const CATEGORY_IDS = {
  washingMachines: "pcat_01KZBB518TN0NN42NXGKMPCNB4", // ماشین لباسشویی
  majorAppliances: "pcat_01KV6S42SC8C2R8R1ZTCP1KR8V", // لوازم خانگی بزرگ (parent, keep)
}
const SALES_CHANNEL_ID = "sc_01KV6S42G25VF0QA43M01NRKQ5"

export default async function fixUnivaWasher({ container }: { container: MedusaContainer }) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const productModuleService = container.resolve(ModuleRegistrationName.PRODUCT)

  const found = await productModuleService.listProducts(
    { handle: WASHER_HANDLE },
    { take: 1, select: ["id", "handle"] }
  )
  const product = found?.[0]
  if (!product) {
    logger.error(`Product not found: ${WASHER_HANDLE}`)
    return
  }

  // (a) replace category set: washing-machines + major-appliances
  await productModuleService.updateProducts(product.id, {
    category_ids: [CATEGORY_IDS.washingMachines, CATEGORY_IDS.majorAppliances],
  })
  logger.info(`Updated categories for ${WASHER_HANDLE}: washing-machines + major-appliances`)

  // (b) link to Default Sales Channel (idempotent workflow 'add')
  await linkProductsToSalesChannelWorkflow(container).run({
    input: { id: SALES_CHANNEL_ID, add: [product.id], remove: [] },
  })
  logger.info(`Linked ${WASHER_HANDLE} to Default Sales Channel`)

  logger.info("=== E2-1 UNIVA WASHER FIX COMPLETE ===")
}