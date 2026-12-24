import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, ModuleRegistrationName } from "@medusajs/framework/utils"

const LOCATION_ID = "sloc_01KV6S42M9XARRTKVESCFVF7Q9"

/** inventory per handle (quantity). 0 = out of stock test. */
const INVENTORY: Record<string, number> = {
  "samsung-tv-55-4k": 12,
  "lg-tv-55-4k": 0,
  "sony-tv-65-8k": 3,
  "samsung-fridge-side-26": 45,
  "lg-fridge-twin-22": 7,
  "midea-fridge-single-18": 20,
}

/** badge per handle. */
const BADGES: Record<string, { mode: "manual" | "none" | "auto"; manual?: { key: string; label: string; color: string } }> = {
  "lg-tv-55-4k": { mode: "manual", manual: { key: "bestseller", label: "پرفروش", color: "#f59e0b" } },
  "sony-tv-65-8k": { mode: "none" },
  // rest default to auto
}

/**
 * Set inventory levels and badge metadata for the 6 seeded products.
 * Idempotent.
 */
export default async function enrichProductsVariety({ container }: { container: MedusaContainer }) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const productModuleService = container.resolve(ModuleRegistrationName.PRODUCT)
  const inventoryModuleService = container.resolve(ModuleRegistrationName.INVENTORY)

  const allProducts = await query.graph({ entity: "product", fields: ["id", "handle"] })
  let inventorySet = 0

  for (const [handle, qty] of Object.entries(INVENTORY)) {
    const product = allProducts.data.find((p: any) => p.handle === handle)
    if (!product) {
      logger.warn(`Product not found: ${handle}`)
      continue
    }

    // Get first variant
    const variants = await productModuleService.listProductVariants({ product_id: product.id }, { take: 1 })
    const variant = variants[0]
    if (!variant) continue

      // Link variant -> inventory item if not present
      const invLinks = await query.graph({
        entity: "product_variant_inventory_item",
        fields: ["inventory_item_id", "variant_id"],
        filters: { variant_id: variant.id },
      })

      if (invLinks.data.length === 0) {
        // Create inventory item + level
        const created = await inventoryModuleService.createInventoryItems([
          { sku: variant.sku || variant.id },
        ])
        const inventoryItemId: string = created[0].id
        await inventoryModuleService.createInventoryLevels(
          { inventory_item_id: inventoryItemId, location_id: LOCATION_ID, stocked_quantity: qty },
          {}
        )
        await productModuleService.updateProductVariants(
          { id: variant.id },
          { manage_inventory: true, allow_backorder: false }
        )
        logger.info(`Created inventory ${qty} for ${handle}`)
      } else {
        // Update existing inventory level stocked_quantity
        const itemId: string = invLinks.data[0].inventory_item_id
        const levels = await inventoryModuleService.listInventoryLevels({
          inventory_item_id: itemId,
          location_id: LOCATION_ID,
        }, { take: 1 })
        if (levels.length > 0) {
          await inventoryModuleService.updateInventoryLevels([
            { inventory_item_id: itemId, location_id: LOCATION_ID, stocked_quantity: qty },
          ])
          logger.info(`Updated inventory ${qty} for ${handle}`)
        } else {
          await inventoryModuleService.createInventoryLevels(
            { inventory_item_id: itemId, location_id: LOCATION_ID, stocked_quantity: qty },
            {}
          )
          logger.info(`Created level ${qty} for ${handle}`)
        }
      }
    inventorySet++

    // Badge metadata (merge, don't clobber)
    const prod = await productModuleService.retrieveProduct(product.id, {})
    const metadata = { ...(prod.metadata as Record<string, unknown> || {}) }
    const badge = BADGES[handle]
    if (badge) {
      metadata.badge = badge
    } else {
      metadata.badge = { mode: "auto" }
    }
    await productModuleService.updateProducts(product.id, { metadata })
  }

  logger.info("=== ENRICH VARIETY COMPLETE ===")
  logger.info(`Inventory levels set: ${inventorySet}`)
  logger.info(`Badge: lg-tv=manual(pرفروش), sony=none, others=auto`)
}