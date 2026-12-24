import { MedusaContainer } from "@medusajs/framework/types"
import {
  ContainerRegistrationKeys,
  ModuleRegistrationName,
  ProductStatus,
} from "@medusajs/framework/utils"
import { createProductCategoriesWorkflow, createProductsWorkflow } from "@medusajs/medusa/core-flows"
import ProductModule from "@medusajs/medusa/product"
import { PRODUCT_ATTRIBUTES_MODULE } from "../modules/product-attributes"
import ProductAttributesModule from "../modules/product-attributes"

/**
 * Seed test data for the Facet API (D.1.5 phase).
 *
 * Creates:
 *  - 4 attributes (screen size, image quality, capacity, fridge type)
 *  - their values (with real IDs)
 *  - 6 published products (3 TVs in tv-audio-video, 3 fridges in refrigerators-freezers)
 *  - links products <-> attributes via all 3 mechanisms:
 *      (a) metadata.attribute_values = { "<attr_id>": ["<value_id>"] }
 *      (b) metadata.attribute_map = full structure with real id + hex
 *      (c) M2M link table row per (product, attribute)
 *
 * Idempotent — safe to run multiple times.
 */
export default async function seedFacetTestData({ container }: { container: MedusaContainer }) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const link = container.resolve(ContainerRegistrationKeys.LINK)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const productAttributeService = container.resolve(PRODUCT_ATTRIBUTES_MODULE)
  const productModuleService = container.resolve(ModuleRegistrationName.PRODUCT)

  // Resolve linkables (same pattern as link/route.ts)
  const PRODUCT = (ProductModule.linkable.product as any).toJSON()
  const PRODUCT_SN = PRODUCT.serviceName
  const PRODUCT_FIELD = PRODUCT.linkable
  const ATTR = (ProductAttributesModule.linkable.productAttribute as any).toJSON()
  const ATTR_SN = ATTR.serviceName
  const ATTR_FIELD = ATTR.linkable

  // ── 1. Ensure attributes ──
  const attrs = [
    { name: "اندازه صفحه", slug: "screen-size", display_type: "text", sort_order: 1 },
    { name: "کیفیت تصویر", slug: "image-quality", display_type: "text", sort_order: 2 },
    { name: "ظرفیت", slug: "capacity", display_type: "text", sort_order: 1 },
    { name: "نوع یخچال", slug: "fridge-type", display_type: "text", sort_order: 2 },
  ]

  const attrIds: Record<string, string> = {}
  for (const a of attrs) {
    const existing = await productAttributeService.listProductAttributes(
      { slug: a.slug },
      { take: 1 }
    )
    if (existing.length > 0) {
      attrIds[a.slug] = existing[0].id
      logger.info(`Attribute exists: ${a.name} (${a.slug}) = ${existing[0].id}`)
    } else {
      const created = await productAttributeService.createProductAttributes([a])
      attrIds[a.slug] = created[0].id
      logger.info(`Attribute created: ${a.name} (${a.slug}) = ${created[0].id}`)
    }
  }

  // ── 2. Ensure attribute values ──
  const valuesDefs = {
    "screen-size": [
      { value: "۳۲ اینچ", slug: "32-inch" },
      { value: "۴۳ اینچ", slug: "43-inch" },
      { value: "۵۵ اینچ", slug: "55-inch" },
      { value: "۶۵ اینچ", slug: "65-inch" },
    ],
    "image-quality": [
      { value: "Full HD", slug: "full-hd" },
      { value: "4K", slug: "4k" },
      { value: "8K", slug: "8k" },
    ],
    capacity: [
      { value: "۱۸ فوت", slug: "18-feet" },
      { value: "۲۲ فوت", slug: "22-feet" },
      { value: "۲۶ فوت", slug: "26-feet" },
    ],
    "fridge-type": [
      { value: "ساید بای ساید", slug: "side-by-side" },
      { value: "دوقلو", slug: "twin" },
      { value: "تک‌درب", slug: "single-door" },
    ],
  }

  const valueIdsByAttr: Record<string, Record<string, string>> = {}
  for (const [attrSlug, defs] of Object.entries(valuesDefs)) {
    const attrId = attrIds[attrSlug]
    valueIdsByAttr[attrSlug] = {}
    for (const v of defs) {
      const existing = await productAttributeService.listProductAttributeValues(
        { attribute_id: attrId, slug: v.slug },
        { take: 1 }
      )
      if (existing.length > 0) {
        valueIdsByAttr[attrSlug][v.slug] = existing[0].id
        logger.info(`Value exists: ${v.value} (${v.slug}) = ${existing[0].id}`)
      } else {
        const created = await productAttributeService.createProductAttributeValues([
          { ...v, attribute_id: attrId },
        ])
        valueIdsByAttr[attrSlug][v.slug] = created[0].id
        logger.info(`Value created: ${v.value} (${v.slug}) = ${created[0].id}`)
      }
    }
  }

  // ── 3. Categories ──
  // Resolve category IDs by handle (only active, deleted_at IS NULL)
  const allCats = await query.graph({ entity: "product_category", fields: ["id", "handle", "parent_category_id"] })
  const activeCats = allCats.data.filter((c: any) => c.handle)
  const tvCategoryId = activeCats.find((c: any) => c.handle === "tv-audio-video")?.id
  const majorAppliancesId = activeCats.find((c: any) => c.handle === "major-appliances")?.id

  // Ensure "یخچال و فریزر" category exists (handle: refrigerators-freezers, parent: major-appliances)
  let fridgeCategoryId = activeCats.find((c: any) => c.handle === "refrigerators-freezers")?.id
  if (!fridgeCategoryId) {
    const { result: catResult } = await createProductCategoriesWorkflow(container).run({
      input: {
        product_categories: [
          {
            name: "یخچال و فریزر",
            handle: "refrigerators-freezers",
            parent_category_id: majorAppliancesId,
            is_active: true,
            is_internal: false,
            rank: 0,
          },
        ],
      },
    })
    fridgeCategoryId = catResult[0].id
    logger.info(`Category created: یخچال و فریزر (refrigerators-freezers) = ${fridgeCategoryId}`)
  } else {
    logger.info(`Category exists: یخچال و فریزر (refrigerators-freezers) = ${fridgeCategoryId}`)
  }
  if (!tvCategoryId || !fridgeCategoryId) {
    throw new Error("Missing required category (tv-audio-video or refrigerators-freezers)")
  }

  // ── 4. Define products ──
  // 3 TVs: two 55-inch, one 65-inch (facet count 2 and 1)
  const productsDef = [
    {
      title: "تلویزیون سامسونگ ۵۵ اینچ 4K",
      handle: "samsung-tv-55-4k",
      thumbnail: undefined,
      category_id: tvCategoryId,
      price_irr: 32900000,
      attrs: [
        { attrSlug: "screen-size", valueSlug: "55-inch" },
        { attrSlug: "image-quality", valueSlug: "4k" },
      ],
    },
    {
      title: "تلویزیون ال‌جی ۵۵ اینچ 4K",
      handle: "lg-tv-55-4k",
      thumbnail: undefined,
      category_id: tvCategoryId,
      price_irr: 29900000,
      attrs: [
        { attrSlug: "screen-size", valueSlug: "55-inch" },
        { attrSlug: "image-quality", valueSlug: "4k" },
      ],
    },
    {
      title: "تلویزیون سونی ۶۵ اینچ 8K",
      handle: "sony-tv-65-8k",
      thumbnail: undefined,
      category_id: tvCategoryId,
      price_irr: 88900000,
      attrs: [
        { attrSlug: "screen-size", valueSlug: "65-inch" },
        { attrSlug: "image-quality", valueSlug: "8k" },
      ],
    },
    // 3 fridges
    {
      title: "یخچال ساید بای ساید سامسونگ ۲۶ فوت",
      handle: "samsung-fridge-side-26",
      thumbnail: undefined,
      category_id: fridgeCategoryId,
      price_irr: 56900000,
      attrs: [
        { attrSlug: "capacity", valueSlug: "26-feet" },
        { attrSlug: "fridge-type", valueSlug: "side-by-side" },
      ],
    },
    {
      title: "یخچال دوقلوی ال‌جی ۲۲ فوت",
      handle: "lg-fridge-twin-22",
      thumbnail: undefined,
      category_id: fridgeCategoryId,
      price_irr: 42900000,
      attrs: [
        { attrSlug: "capacity", valueSlug: "22-feet" },
        { attrSlug: "fridge-type", valueSlug: "twin" },
      ],
    },
    {
      title: "یخچال تک‌درب مایدیا ۱۸ فوت",
      handle: "midea-fridge-single-18",
      thumbnail: undefined,
      category_id: fridgeCategoryId,
      price_irr: 12900000,
      attrs: [
        { attrSlug: "capacity", valueSlug: "18-feet" },
        { attrSlug: "fridge-type", valueSlug: "single-door" },
      ],
    },
  ]

  // ── 5. Create or update products ──
  let createdProducts = 0
  let createdLinks = 0
  const productIds: Record<string, string> = {}

  for (const def of productsDef) {
    // Check if product already exists (filter in JS to avoid MikroORM criteria issue)
    const allProducts = await query.graph({ entity: "product", fields: ["id", "handle"] })
    const existing = allProducts.data.find((p: any) => p.handle === def.handle)
    let productId: string

    if (existing) {
      productId = existing.id
      logger.info(`Product exists: ${def.title} = ${productId}`)
    } else {
      // Create product using createProductsWorkflow (tested pattern from initial-data-seed.ts)
      const { result } = await createProductsWorkflow(container).run({
        input: {
          products: [
            {
              title: def.title,
              handle: def.handle,
              status: ProductStatus.PUBLISHED,
              thumbnail: def.thumbnail,
              category_ids: [def.category_id],
              options: [{ title: "نوع", values: ["پیش‌فرض"] }],
              variants: [
                {
                  title: "پیش‌فرض",
                  manage_inventory: true,
                  allow_backorder: false,
                  prices: [
                    { currency_code: "irr", amount: def.price_irr },
                  ],
                },
              ],
            },
          ],
        },
      })
      productId = result[0].id
      createdProducts++
      logger.info(`Product created: ${def.title} = ${productId}`)
    }
    productIds[def.handle] = productId

    // Build attribute_values (a) + attribute_map (b)
    const attributeValues: Record<string, string[]> = {}
    const attributeMap: Record<string, unknown> = {}

    for (const { attrSlug, valueSlug } of def.attrs) {
      const attrId = attrIds[attrSlug]
      const valueId = valueIdsByAttr[attrSlug][valueSlug]
      if (!attrId || !valueId) {
        logger.warn(`Missing attr/value for ${attrSlug}/${valueSlug}`)
        continue
      }

      // (a)
      if (!attributeValues[attrId]) attributeValues[attrId] = []
      attributeValues[attrId].push(valueId)

      // (b) — fetch attr + value for display
      const attrRec = await productAttributeService.retrieveProductAttribute(attrId, {})
      const valList = await productAttributeService.listProductAttributeValues(
        { id: valueId },
        { take: 1 }
      )
      const valRec = valList[0]
      if (!valRec) {
        logger.warn(`Value not found for id ${valueId}`)
        continue
      }
      const optionTitle = attrRec.name
      attributeMap[optionTitle] = {
        attribute_id: attrId,
        option_title: optionTitle,
        display_type: attrRec.display_type,
        values: {
          [valRec.value]: { id: valRec.id, hex: valRec.color_hex || "" },
        },
      }
    }

    // Update product metadata with attribute_values + attribute_map
    // Also set category_ids to ensure product is linked to the (possibly new) active category
    await productModuleService.updateProducts(
      { id: productId },
      {
        category_ids: [def.category_id],
        metadata: {
          attribute_values: attributeValues,
          attribute_map: attributeMap,
        },
      }
    )
    logger.info(`Updated product ${productId} metadata + category`)

    // (c) M2M link rows for each attribute
    for (const { attrSlug } of def.attrs) {
      const attrId = attrIds[attrSlug]
      // Check existing link to avoid duplicates
      const existingLinks = await link.list({
        [PRODUCT_SN]: { [PRODUCT_FIELD]: productId },
        [ATTR_SN]: { [ATTR_FIELD]: undefined },
      })
      const existingAttrIds = existingLinks.map((l: any) => l[ATTR_FIELD] as string)
      if (!existingAttrIds.includes(attrId)) {
        await link.create({
          [PRODUCT_SN]: { [PRODUCT_FIELD]: productId },
          [ATTR_SN]: { [ATTR_FIELD]: attrId },
        })
        createdLinks++
        logger.info(`M2M link created for ${productId} <-> ${attrId}`)
      }
    }
  }

  // ── Summary ──
  logger.info("=== SEED COMPLETE ===")
  logger.info(`Attributes ensured: ${Object.keys(attrIds).length}`)
  logger.info(`Products created: ${createdProducts}`)
  logger.info(`M2M links created: ${createdLinks}`)
  logger.info(`Product handles: ${Object.keys(productIds).join(", ")}`)
}