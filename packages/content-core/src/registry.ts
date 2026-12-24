import { z } from "zod"
import { heroBlockSchema, defaultHeroBlock } from "./blocks/hero"
import { categoriesBlockSchema, defaultCategoriesBlock } from "./blocks/categories"
import {
  amazingOffersBlockSchema,
  defaultAmazingOffersBlock,
  resolveAmazingOffers,
} from "./blocks/amazing-offers"
import { defineSectionBlock } from "./helpers"
import {
  inspiringBannersBlockSchema,
  defaultInspiringBannersBlock,
  resolveInspiringBanners,
} from "./blocks/inspiring-banners"
import {
  bestSellersBlockSchema,
  defaultBestSellersBlock,
  resolveBestSellers,
} from "./blocks/best-sellers"
import {
  shopByRoomBlockSchema,
  defaultShopByRoomBlock,
  resolveShopByRoom,
} from "./blocks/shop-by-room"
import {
  newArrivalsBlockSchema,
  defaultNewArrivalsBlock,
  resolveNewArrivals,
} from "./blocks/new-arrivals"
import {
  brandsBlockSchema,
  defaultBrandsBlock,
  resolveBrands,
} from "./blocks/brands"

export const HOMEPAGE_SECTION_KEYS = [
  "hero",
  "trust_bar",
  "categories",
  "amazing_offers",
  "promo_dual",
  "inspiring_banners",
  "best_sellers",
  "shop_by_room",
  "new_arrivals",
  "brands",
  "magazine",
  "reviews",
] as const

export type HomepageSectionKey = (typeof HOMEPAGE_SECTION_KEYS)[number]

export const homepageSectionKeySchema = z.enum(HOMEPAGE_SECTION_KEYS)

export interface BlockDefinition<TSchema extends z.ZodType = z.ZodType> {
  type: string
  version: number
  schema: TSchema
  defaults: z.infer<TSchema>
  label: string
}

const definitions: Record<string, BlockDefinition> = {
  hero: {
    type: "hero",
    version: 1,
    schema: heroBlockSchema,
    defaults: defaultHeroBlock,
    label: "اسلایدر Hero",
  },
  categories: {
    type: "categories",
    version: 1,
    schema: categoriesBlockSchema,
    defaults: defaultCategoriesBlock,
    label: "دسته‌بندی محصولات",
  },
  // S4 — Amazing Offers via the reusable section template.
  amazing_offers: defineSectionBlock({
    type: "amazing_offers",
    version: 1,
    schema: amazingOffersBlockSchema,
    defaults: defaultAmazingOffersBlock,
    label: "پیشنهادهای شگفت‌انگیز",
    resolve: resolveAmazingOffers,
  }),
  // R7 — Inspiring Banners (rebuild of the hardcoded promo_dual section).
  inspiring_banners: defineSectionBlock({
    type: "inspiring_banners",
    version: 1,
    schema: inspiringBannersBlockSchema,
    defaults: defaultInspiringBannersBlock,
    label: "بنرهای الهام‌بخش",
    resolve: resolveInspiringBanners,
  }),
  // BS10 — automatic best sellers (sales-ranked, admin-managed settings).
    best_sellers: defineSectionBlock({
    type: "best_sellers",
    version: 1,
    schema: bestSellersBlockSchema,
    defaults: defaultBestSellersBlock,
    label: "پرفروش‌ترین‌های آتیکو",
    resolve: resolveBestSellers,
  }),
  // F4 — Shop By Room (grid of room cards). Reuse the same section template.
  shop_by_room: {
    type: "shop_by_room",
    version: 1,
    schema: shopByRoomBlockSchema,
    defaults: defaultShopByRoomBlock,
    label: "خرید بر اساس فضای خانه",
  },
  // CM3-4 — Atico's New Arrivals (settings-only, automatic, newest-first).
  new_arrivals: defineSectionBlock({
    type: "new_arrivals",
    version: 1,
    schema: newArrivalsBlockSchema,
    defaults: defaultNewArrivalsBlock,
    label: "تازه‌های آتیکو",
    resolve: resolveNewArrivals,
  }),
  // G45 — «برندها» (settings-only: auto = all active brands by sort_order,
  // manual = picked ids in drag & drop order; the store route joins the list
  // live from the brand module, so nothing here can go stale).
  brands: defineSectionBlock({
    type: "brands",
    version: 1,
    schema: brandsBlockSchema,
    defaults: defaultBrandsBlock,
    label: "برندها",
    resolve: resolveBrands,
  }),
}

export const registry = definitions

/** Lookup a block schema by type. Returns undefined if unknown. */
export function getBlockSchema(type: string): z.ZodType | undefined {
  return definitions[type]?.schema
}

export function getBlockDefaults<D>(type: string): D | undefined {
  return definitions[type]?.defaults as D | undefined
}

export function isKnownBlock(type: string): boolean {
  return Boolean(definitions[type])
}

/** Reusable template — the resolver used by the store home slot for a section. */
export function resolveSectionBlock(type: string, raw: unknown): unknown {
  const def = definitions[type]
  if (!def) return raw
  return (def as any).resolve ? (def as any).resolve(raw) : raw
}