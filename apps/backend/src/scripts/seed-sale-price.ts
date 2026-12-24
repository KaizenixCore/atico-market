import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, ModuleRegistrationName } from "@medusajs/framework/utils"

const TARGET_HANDLE = "samsung-tv-55-4k"
const BASE_PRICE_IRR = 32900000
const SALE_PRICE_IRR = 26500000

/**
 * Create one real sale price (PriceList type=sale) for the Samsung TV.
 * Pattern from apps/backend/src/api/admin/sale-prices/route.ts.
 * Idempotent — skips if a price list with title `sale:<variant_id>` already exists.
 */
export default async function seedSalePrice({ container }: { container: MedusaContainer }) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const productModuleService = container.resolve(ModuleRegistrationName.PRODUCT)
  const pricingModuleService = container.resolve(ModuleRegistrationName.PRICING)

  // Find product by handle
  const allProducts = await query.graph({ entity: "product", fields: ["id", "handle"] })
  const product = allProducts.data.find((p: any) => p.handle === TARGET_HANDLE)
  if (!product) {
    logger.error(`Product not found: ${TARGET_HANDLE}`)
    return
  }

  const variants = await productModuleService.listProductVariants({ product_id: product.id }, { take: 1 })
  const variant = variants[0]
  if (!variant) {
    logger.error(`No variant for ${TARGET_HANDLE}`)
    return
  }

  const priceListTitle = `sale:${variant.id}`

  // Idempotency: skip if already exists (title is not filterable; use raw query)
  const existingResult = await query.graph({
    entity: "price_list",
    fields: ["id"],
    filters: { title: priceListTitle, type: "sale" },
  })
  if (existingResult.data.length > 0) {
    logger.info(`Sale price already exists for ${TARGET_HANDLE}: ${priceListTitle}`)
    return
  }

  // Resolve price_set_id from product_variant_price_set link
  const linkRes = await query.graph({
    entity: "product_variant_price_set",
    fields: ["price_set_id"],
    filters: { variant_id: variant.id },
  })
  const priceSetId = linkRes.data[0]?.price_set_id as string | undefined
  if (!priceSetId) {
    logger.error(`No price_set_id for variant ${variant.id}`)
    return
  }

  const startsAt = new Date(Date.now() - 86400000).toISOString() // yesterday
  const endsAt = new Date(Date.now() + 30 * 86400000).toISOString() // +30 days

  await pricingModuleService.createPriceLists([
    {
      title: priceListTitle,
      description: `Sale price for ${TARGET_HANDLE}`,
      type: "sale",
      status: "active",
      starts_at: startsAt,
      ends_at: endsAt,
      prices: [{ price_set_id: priceSetId, currency_code: "irr", amount: SALE_PRICE_IRR }],
    },
  ])

  // Persist percent in metadata
  const prod = await productModuleService.retrieveProduct(product.id, {})
  const metadata = { ...(prod.metadata as Record<string, unknown> || {}) }
  const percents = (metadata.sale_percents as Record<string, number>) || {}
  percents[variant.id] = Math.round((1 - SALE_PRICE_IRR / BASE_PRICE_IRR) * 100)
  metadata.sale_percents = percents
  await productModuleService.updateProducts(product.id, { metadata })

  logger.info(`Sale price created: ${priceListTitle} = ${SALE_PRICE_IRR} IRR (starts ${startsAt})`)
}