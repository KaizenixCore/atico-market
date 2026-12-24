import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, ModuleRegistrationName } from "@medusajs/framework/utils"
import { BRAND_MODULE } from "../modules/brand"

/**
 * Enrich the 6 seeded products with images, rich content metadata, and brands.
 * Idempotent — merges metadata, never overwrites unknown keys.
 */
export default async function enrichProductsContent({ container }: { container: MedusaContainer }) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const productModuleService = container.resolve(ModuleRegistrationName.PRODUCT)
  const brandService = container.resolve(BRAND_MODULE)

  // Per-handle content
  const content: Record<string, any> = {
    "samsung-tv-55-4k": {
      images: ["/images/pexels/19-pexels-photo-6487954.jpeg", "/images/pexels/20-pexels-photo-6487954.jpeg", "/images/pexels/21-pexels-photo-6487954.jpeg"],
      thumbnail: "/images/pexels/19-pexels-photo-6487954.jpeg",
      brand: "سامسونگ",
      model: "55CU8000",
      type_label: "تلویزیون هوشمند",
    },
    "lg-tv-55-4k": {
      images: ["/images/pexels/20-pexels-photo-6487954.jpeg", "/images/pexels/18-pexels-photo-6487954.jpeg"],
      thumbnail: "/images/pexels/20-pexels-photo-6487954.jpeg",
      brand: "ال‌جی",
      model: "55UR8000",
      type_label: "تلویزیون هوشمند",
    },
    "sony-tv-65-8k": {
      images: ["/images/pexels/21-pexels-photo-6487954.jpeg", "/images/pexels/18-pexels-photo-6487954.jpeg", "/images/pexels/19-pexels-photo-6487954.jpeg"],
      thumbnail: "/images/pexels/21-pexels-photo-6487954.jpeg",
      model: "XR65Z9J",
      type_label: "تلویزیون 8K",
      // no brand → empty-state test
    },
    "samsung-fridge-side-26": {
      images: ["/images/pexels/28-pexels-photo-7031761.jpeg", "/images/pexels/29-pexels-photo-7031761.jpeg"],
      thumbnail: "/images/pexels/28-pexels-photo-7031761.jpeg",
      brand: "سامسونگ",
      model: "RS27T5200",
      type_label: "یخچال ساید بای ساید",
    },
    "lg-fridge-twin-22": {
      images: ["/images/pexels/29-pexels-photo-7031761.jpeg", "/images/pexels/28-pexels-photo-7031761.jpeg"],
      thumbnail: "/images/pexels/29-pexels-photo-7031761.jpeg",
      brand: "ال‌جی",
      model: "GC-B247",
      type_label: "یخچال دوقلو",
    },
    "midea-fridge-single-18": {
      images: ["/images/pexels/01-pexels-photo-12292644.jpeg", "/images/pexels/03-pexels-photo-12292645.jpeg"],
      thumbnail: "/images/pexels/01-pexels-photo-12292644.jpeg",
      brand: "ال‌جی",
      model: "MDR-18",
      type_label: "یخچال تک‌درب",
    },
  }

  // Shared rich metadata
  const rich = {
    highlight_features: [
      { icon: "Zap", label: "کیفیت تصویر عالی" },
      { icon: "Wifi", label: "اتصال هوشمند" },
      { icon: "Shield", label: "گارانتی معتبر" },
    ],
    key_features: [
      "طراحی مدرن و باریک",
      "صفحه‌نمایش با کنتراست بالا",
      "پردازنده قدرتمند",
      "پورت‌های HDMI متعدد",
      "مصرف انرژی بهینه",
    ],
    specifications: [
      {
        group: "عمومی",
        specs: [
          { label: "سال ساخت", value: "۲۰۲۵" },
        ],
      },
    ],
    warranty_text: "۱۸ ماه گارانتی شرکتی",
    pros: ["کیفیت تصویر عالی", "طراحی زیبا", "تکنولوژی روز"],
    cons: ["ریموت ساده"],
    faq: [
      { question: "آیا گارانتی دارد؟", answer: "بله، ۱۸ ماه گارانتی شرکتی." },
      { question: "ارسال چقدر طول می‌کشد؟", answer: "ارسال به سراسر کشور ۲ تا ۵ روز کاری." },
      { question: "آیا امکان نصب دارد؟", answer: "بله، نصب رایگان توسط تکنسین انجام می‌شود." },
    ],
  }

  // Ensure brands exist
  const brandNames = Array.from(
    new Set(Object.values(content).map((c) => c.brand).filter(Boolean))
  ) as string[]
  for (const name of brandNames) {
    const existing = await brandService.listBrands({ name }, { take: 1 })
    if (existing.length === 0) {
      const created = await brandService.createBrands([
        { name, logo_url: "/images/pexels/03-pexels-photo-12292645.jpeg", description: `برند ${name}` },
      ])
      logger.info(`Brand created: ${name} = ${created[0].id}`)
    }
  }

  // Load all seed products
  const allProducts = await query.graph({ entity: "product", fields: ["id", "handle"] })
  let updated = 0
  let totalImages = 0

  for (const handle of Object.keys(content)) {
    const product = allProducts.data.find((p: any) => p.handle === handle)
    if (!product) {
      logger.warn(`Product not found for handle: ${handle}`)
      continue
    }
    const c = content[handle]
    const existingProduct = await productModuleService.retrieveProduct(product.id, {})
    const metadata = { ...(existingProduct.metadata as Record<string, unknown> || {}) }

    // Merge rich content + product-specific fields
    Object.assign(metadata, rich)
    if (c.model) metadata.model = c.model
    if (c.type_label) metadata.product_type_label = c.type_label
    if (c.brand) {
      metadata.brand = c.brand
      metadata.brand_name = c.brand
      metadata.brand_logo_url = "/images/pexels/03-pexels-photo-12292645.jpeg"
    }

    // Update images + thumbnail + metadata
    await productModuleService.updateProducts(product.id, {
      thumbnail: c.thumbnail,
      images: c.images.map((url: string) => ({ url })),
      metadata,
    })
    updated++
    totalImages += c.images.length
    logger.info(`Enriched product: ${handle}`)
  }

  logger.info("=== ENRICH CONTENT COMPLETE ===")
  logger.info(`Products updated: ${updated}`)
  logger.info(`Total gallery images: ${totalImages}`)
  logger.info(`Brands ensured: ${brandNames.length}`)
}