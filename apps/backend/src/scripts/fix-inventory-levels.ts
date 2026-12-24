import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, ModuleRegistrationName } from "@medusajs/framework/utils"
import { Pool } from "pg"

const LOCATION_ID = "sloc_01KV6S42M9XARRTKVESCFVF7Q9"
const dbPool = new Pool({
  connectionString: process.env.DATABASE_URL || "postgres://atico:atico_pass@localhost/medusa-my-medusa-store",
  max: 1,
})

/** Target inventory per handle. */
const TARGETS: Record<string, number> = {
  "samsung-tv-55-4k": 12,
  "lg-tv-55-4k": 45,
  "sony-tv-65-8k": 7,
  "samsung-fridge-side-26": 20,
  "lg-fridge-twin-22": 3,
  "midea-fridge-single-18": 0,
}

/**
 * Fix inventory levels for the 6 seeded products.
 * For each product's live variant, ensure an inventory_item exists, is
 * linked to the variant, and has an inventory_level at the default location
 * with the target stocked_quantity. Also sets manage_inventory = true.
 * Idempotent.
 */
export default async function fixInventoryLevels({ container }: { container: MedusaContainer }) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const productModuleService = container.resolve(ModuleRegistrationName.PRODUCT)
  const inventoryModuleService = container.resolve(ModuleRegistrationName.INVENTORY)

  const allProducts = await query.graph({ entity: "product", fields: ["id", "handle"] })
  let fixed = 0

  for (const [handle, qty] of Object.entries(TARGETS)) {
    const product = allProducts.data.find((p: any) => p.handle === handle)
    if (!product) {
      logger.warn(`Product not found: ${handle}`)
      continue
    }

    // Get live variant
    const variants = await productModuleService.listProductVariants(
      { product_id: product.id },
      { take: 1 }
    )
    const variant = variants[0]
    if (!variant) {
      logger.warn(`No variant for ${handle}`)
      continue
    }

    // Ensure manage_inventory = true
    await productModuleService.updateProductVariants(
      { id: variant.id },
      { manage_inventory: true, allow_backorder: false }
    )

    // Find existing inventory_item link for this variant (raw SQL — query.graph
    // fails on this entity's variant_id filter due to MikroORM criteria issue)
    const linkRes = await dbPool.query(
      `SELECT inventory_item_id FROM product_variant_inventory_item
       WHERE variant_id = $1 AND deleted_at IS NULL LIMIT 1`,
      [variant.id]
    )

    let inventoryItemId: string
    if (linkRes.rows.length > 0) {
      inventoryItemId = linkRes.rows[0].inventory_item_id
    } else {
      // Look for an existing inventory_item with this sku (avoid duplicate)
      const existingItem = await dbPool.query(
        `SELECT id FROM inventory_item WHERE sku = $1 AND deleted_at IS NULL LIMIT 1`,
        [variant.sku || variant.id]
      )
      if (existingItem.rows.length > 0) {
        inventoryItemId = existingItem.rows[0].id
        // Link it to the variant
        await dbPool.query(
          `INSERT INTO product_variant_inventory_item (id, variant_id, inventory_item_id)
           VALUES ($1, $2, $3)`,
          [`pvii_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`, variant.id, inventoryItemId]
        )
        logger.info(`Linked existing inventory_item ${inventoryItemId} to ${handle}`)
      } else {
        // Create inventory item + link to variant
        const created = await inventoryModuleService.createInventoryItems([
          { sku: variant.sku || variant.id },
        ])
        inventoryItemId = created[0].id
        await dbPool.query(
          `INSERT INTO product_variant_inventory_item (id, variant_id, inventory_item_id)
           VALUES ($1, $2, $3)`,
          [`pvii_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`, variant.id, inventoryItemId]
        )
        logger.info(`Created inventory_item ${inventoryItemId} for ${handle}`)
      }
    }

    // Ensure inventory_level at default location with target qty
    const levels = await inventoryModuleService.listInventoryLevels(
      { inventory_item_id: inventoryItemId, location_id: LOCATION_ID },
      { take: 1 }
    )
    if (levels.length > 0) {
      await inventoryModuleService.updateInventoryLevels([
        { inventory_item_id: inventoryItemId, location_id: LOCATION_ID, stocked_quantity: qty },
      ])
      logger.info(`Updated level ${qty} for ${handle}`)
    } else {
      await inventoryModuleService.createInventoryLevels(
        { inventory_item_id: inventoryItemId, location_id: LOCATION_ID, stocked_quantity: qty },
        {}
      )
      logger.info(`Created level ${qty} for ${handle}`)
    }
    fixed++
  }

  await dbPool.end()
  logger.info("=== FIX INVENTORY COMPLETE ===")
  logger.info(`Products fixed: ${fixed}`)
}
