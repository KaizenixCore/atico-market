import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, ModuleRegistrationName } from "@medusajs/framework/utils"

// ──────────────────────────────────────────────────────────────────────────
// E2-3 — Real sale PriceLists for a subset of demo products.
// Official pricing module only (createPriceLists) — no raw SQL.
// Idempotent: skips if a price_list titled `sale:demo:<handle>` already exists.
// Discounts vary 5%–20%, at least 3 products per category, spread across
// the 4 demo categories. The storefront discount badge reads
// calculated_price.price_list_type === "sale" (+ original vs calculated), so
// /store/filtered-products must also resolve these sale prices (done there).
// ──────────────────────────────────────────────────────────────────────────

// handle → discount percent
const SALE_DEFS: Record<string, number> = {
  // ماشین لباسشویی (5)
  "demo-uw-8120": 10,
  "demo-lg-f5": 15,
  "demo-samsung-ww90": 12,
  "demo-bosch-wat": 8,
  "demo-uw-1460": 18,
  // یخچال و فریزر (4)
  "demo-samsung-rs26": 7,
  "demo-lg-gr28": 10,
  "demo-bosch-ksv": 12,
  "demo-univa-fr450": 15,
  // تلویزیون (4)
  "demo-samsung-qn65": 10,
  "demo-lg-oled75": 20,
  "demo-bosch-tv65": 14,
  "demo-univa-tv50": 6,
  // ماشین ظرفشویی (3)
  "demo-bosch-sms58": 9,
  "demo-samsung-dw80": 12,
  "demo-lg-dfw12": 15,
}

export default async function seedDemoSalePrices({ container }: { container: MedusaContainer }) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const productModuleService = container.resolve(ModuleRegistrationName.PRODUCT)
  const pricingModuleService = container.resolve(ModuleRegistrationName.PRICING)

  const allProducts = await productModuleService.listProducts(
    {},
    { take: 100000, select: ["id", "handle"] }
  )
  const byHandle = new Map<string, string>()
  ;(allProducts || []).forEach((p: any) => byHandle.set(p.handle, p.id))

  let created = 0
  let skipped = 0

  for (const [handle, discountPercent] of Object.entries(SALE_DEFS)) {
    const productId = byHandle.get(handle)
    if (!productId) {
      logger.warn(`Product not found: ${handle} — skipping`)
      continue
    }

    // find live variant + its base price
    const variants = await productModuleService.listProductVariants({ product_id: productId }, { take: 1 })
    const variant = variants?.[0]
    if (!variant) {
      logger.warn(`No variant for ${handle} — skipping`)
      continue
    }

    const title = `sale:demo:${handle}`
    const existing = await query.graph({
      entity: "price_list",
      fields: ["id"],
      filters: { title, type: "sale" },
    })
    if (existing.data.length > 0) {
      logger.info(`Sale price list exists: ${title} — skipping`)
      skipped++
      continue
    }

    const linkRes = await query.graph({
      entity: "product_variant_price_set",
      fields: ["price_set_id"],
      filters: { variant_id: variant.id },
    })
    const priceSetId = linkRes.data[0]?.price_set_id as string | undefined
    if (!priceSetId) {
      logger.warn(`No price_set for ${handle} — skipping`)
      continue
    }

    const baseRes = await query.graph({
      entity: "price",
      fields: ["amount"],
      filters: { price_set_id: priceSetId, currency_code: "irr", price_list_id: null },
    })
    const baseAmount = Number(baseRes.data[0]?.amount)
    if (!baseAmount) {
      logger.warn(`No base price for ${handle} — skipping`)
      continue
    }

    const saleAmount = Math.round(baseAmount * (1 - discountPercent / 100))
    const startsAt = new Date(Date.now() - 86400000).toISOString()
    const endsAt = new Date(Date.now() + 30 * 86400000).toISOString()

    await pricingModuleService.createPriceLists([
      {
        title,
        description: `Sale ${discountPercent}% for ${handle}`,
        type: "sale",
        status: "active",
        starts_at: startsAt,
        ends_at: endsAt,
        prices: [{ price_set_id: priceSetId, currency_code: "irr", amount: saleAmount }],
      },
    ])
    created++
    logger.info(`Sale price list created: ${title} → ${saleAmount} IRR (${discountPercent}%)`)
  }

  logger.info("=== SEED DEMO SALE PRICES COMPLETE ===")
  logger.info(`Created: ${created} | Skipped (already exist): ${skipped}`)
}