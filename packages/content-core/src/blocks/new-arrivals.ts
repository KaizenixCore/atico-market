import { z } from "zod"

/**
 * Atico's New Arrivals (CM3-4) block schema.
 *
 * A SIMPLE settings-only section (unlike best-sellers it has NO tabs and NO
 * manual product picker — freshness must always reflect real inventory dates,
 * so it is fully AUTOMATIC: the storefront fetches the newest products from
 * the /store/new-arrivals backend route, sorted by product created_at DESC).
 *
 * Backward compatibility: older payloads without these fields resolve to the
 * canonical default (same F8.5 contract as the other section resolvers).
 */
export const newArrivalsSettingsSchema = z.object({
  title: z.string().default("تازه‌های آتیکو"),
  cta_label: z.string().default("مشاهده تازه‌ها"),
  cta_href: z.string().default("/store?sortBy=created_at"),
  /** Max products displayed (soft cap; the backend clamps at 12). */
  max_items: z.number().int().min(1).max(12).default(5),
  is_enabled: z.boolean().default(true),
})
export type NewArrivalsSettings = z.infer<typeof newArrivalsSettingsSchema>

export const newArrivalsBlockSchema = z.object({
  settings: newArrivalsSettingsSchema,
})
export type NewArrivalsBlock = z.infer<typeof newArrivalsBlockSchema>

export const defaultNewArrivalsBlock: NewArrivalsBlock = {
  settings: {
    title: "تازه‌های آتیکو",
    cta_label: "مشاهده تازه‌ها",
    cta_href: "/store?sortBy=created_at",
    max_items: 5,
    is_enabled: true,
  },
}

/** Shared resolver (admin GET + store GET) — aligns empty/invalid payloads to
 * the canonical default so the admin form and the storefront render agree. */
export function resolveNewArrivals(raw: unknown): NewArrivalsBlock {
  const block = (raw || {}) as { settings?: unknown }
  const parsed = newArrivalsBlockSchema.safeParse({ settings: block.settings })
  if (parsed.success) return parsed.data
  return defaultNewArrivalsBlock
}