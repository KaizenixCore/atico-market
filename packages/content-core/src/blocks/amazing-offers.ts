import { z } from "zod"

/**
 * Amazing Offers (S4) block schema — a product-grid homepage section.
 *
 * Reusable-section-template pattern (see `registry.ts` + `helpers.ts`): the
 * schema only holds SETTINGS + product selection policy; the storefront
 * resolves actual products at render time from the presentation API.
 *
 *   - `selection_mode = "auto"`   → storefront picks products with an active
 *                                  sale price list, sorted by highest discount
 *                                  %, capped at `max_items`.
 *   - `selection_mode = "manual"` → storefront uses `manual_product_ids` in
 *                                  the given order (capped at `max_items`).
 *   - `sale_ends_at` drives the client countdown; when the countdown reaches
 *     zero the whole section hides on the storefront.
 */
export const amazingOffersPromoSchema = z.object({
  /** Small orange eyebrow label (e.g. «فرصت محدود»). */
  eyebrow: z.string().default("فرصت محدود"),
  /** First heading line (white). */
  heading_1: z.string().default("پیشنهادهای"),
  /** Second heading line (rendered orange). */
  heading_2: z.string().default("شگفت‌انگیز"),
  /** Promo subtitle. */
  subtitle: z.string().default("تخفیف‌های ویژه را از دست ندهید"),
  /** Explicit promo image (media library). Empty → fall back to #1 offer image. */
  image_url: z.string().default(""),
  /** CTA button text. */
  cta_label: z.string().default("مشاهده همه پیشنهادها"),
  /** CTA target — existing store listing with the on_sale filter (single source of truth). */
  cta_href: z.string().default("/store?on_sale=true"),
})

export const defaultAmazingOffersPromo = {
  eyebrow: "فرصت محدود",
  heading_1: "پیشنهادهای",
  heading_2: "شگفت‌انگیز",
  subtitle: "تخفیف‌های ویژه را از دست ندهید",
  image_url: "",
  cta_label: "مشاهده همه پیشنهادها",
  cta_href: "/store?on_sale=true",
} satisfies z.infer<typeof amazingOffersPromoSchema>

export const amazingOffersSettingsSchema = z.object({
  title: z.string().default("پیشنهادهای شگفت‌انگیز"),
  subtitle: z.string().default(""),
  /** ISO date the offer ends. Storefront hides the section once expired. */
  sale_ends_at: z.string().default(""),
  selection_mode: z.enum(["auto", "manual"]).default("auto"),
  manual_product_ids: z.array(z.string()).default([]),
  /** Max products rendered (desktop grid ≤ 5). */
  max_items: z.number().int().min(1).max(12).default(5),
  is_enabled: z.boolean().default(true),
  /** Promo panel content + CTA (Item 2 / Item 3). */
  promo: amazingOffersPromoSchema.default(defaultAmazingOffersPromo),
})

export type AmazingOffersSettings = z.infer<typeof amazingOffersSettingsSchema>

export const amazingOffersBlockSchema = z.object({
  settings: amazingOffersSettingsSchema,
})

export type AmazingOffersBlock = z.infer<typeof amazingOffersBlockSchema>

export const defaultAmazingOffersBlock: AmazingOffersBlock = {
  settings: {
    title: "پیشنهادهای شگفت‌انگیز",
    subtitle: "",
    sale_ends_at: "",
    selection_mode: "auto",
    manual_product_ids: [],
    max_items: 5,
    is_enabled: true,
    promo: defaultAmazingOffersPromo,
  },
}

/**
 * Shared resolver (admin GET + store GET). Aligns empty/invalid payloads to
 * the canonical default so the admin form and the storefront render agree —
 * the same F8.5 contract as `resolveHero` / `resolveCategories`.
 */
export function resolveAmazingOffers(raw: unknown): AmazingOffersBlock {
  const block = (raw || {}) as { settings?: unknown }
  const parsed = amazingOffersBlockSchema.safeParse({ settings: block.settings })
  if (parsed.success) return parsed.data
  return defaultAmazingOffersBlock
}