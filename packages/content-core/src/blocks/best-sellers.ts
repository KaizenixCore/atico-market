import { z } from "zod"

/**
 * Best Sellers (BS10/BS11) block schema.
 *
 * Two modes, both rendered by the SAME storefront carousel:
 *   - AUTO (default): automatic sales-ranked. The storefront/admin preview
 *     NEVER read a hand-picked product list in this mode. The ranking is
 *     computed server-side from real order line items (`order_item` ×
 *     `order_line_item`, units in the configured rolling window), with a
 *     newest-first backfill when a category has fewer than `max_items`
 *     products with sales history. Category tabs are derived from the DATA:
 *     a category only becomes a tab when it actually has qualifying
 *     best-selling products (the engine + a per-category link gate).
 *   - MANUAL: admin picks the products explicitly per tab (searchable picker,
 *     drag/arrow reorder). The sales ranking is bypassed entirely.
 *
 * Backward compatibility: older payloads without `mode`/`manual_tabs`
 * resolve to auto with empty manuals — existing published data keeps working.
 */
export const bestSellersManualTabSchema = z.object({
  /** Stable tab id (generated in the admin, persisted). */
  id: z.string().default(""),
  /** Tab display name. */
  name: z.string().default(""),
  /** Optional link to a real catalog category (tab anchor, no gating). */
  category_id: z.string().nullable().default(null),
  /** Explicit product ids in admin-chosen order (manual mode only). */
  product_ids: z.array(z.string()).default([]),
})

export type BestSellersManualTab = z.infer<typeof bestSellersManualTabSchema>

export const bestSellersSettingsSchema = z.object({
  title: z.string().default("پرفروش‌ترین‌های آتیکو"),
  subtitle: z.string().default(""),
  cta_label: z.string().default("مشاهده همه"),
  cta_href: z.string().default("/store?sortBy=best_sellers"),
  max_items: z.number().int().min(1).max(12).default(5),
  ranking_window_days: z.enum(["7", "30", "90"]).default("30"),
  /** Top-level product categories rendered as tabs, in display order (auto). */
  category_ids: z.array(z.string()).default([]),
  /**
   * auto | manual — BS11 hybrid. AUTO = sales ranking (default, backward
   * compatible); MANUAL = explicit admin-picked tabs (ranking bypassed).
   */
  mode: z.enum(["auto", "manual"]).default("auto"),
  /** Manual-mode tab definitions (ordered). */
  manual_tabs: z.array(bestSellersManualTabSchema).default([]),
  is_enabled: z.boolean().default(true),
})

export type BestSellersSettings = z.infer<typeof bestSellersSettingsSchema>

export const bestSellersBlockSchema = z.object({
  settings: bestSellersSettingsSchema,
})

export type BestSellersBlock = z.infer<typeof bestSellersBlockSchema>

export const defaultBestSellersBlock: BestSellersBlock = {
  settings: {
    title: "پرفروش‌ترین‌های آتیکو",
    subtitle: "",
    cta_label: "مشاهده همه",
    cta_href: "/store?sortBy=best_sellers",
    max_items: 5,
    ranking_window_days: "30",
    category_ids: [],
    mode: "auto",
    manual_tabs: [],
    is_enabled: true,
  },
}

/**
 * Shared resolver (admin GET + store GET). Aligns empty/invalid payloads to the
 * canonical default so the admin form and the storefront render agree — the
 * same F8.5 contract as the other section resolvers. Missing new fields
 * (mode/manual_tabs) fall back to auto/[] — old saved data keeps working.
 */
export function resolveBestSellers(raw: unknown): BestSellersBlock {
  const block = (raw || {}) as { settings?: unknown }
  const parsed = bestSellersBlockSchema.safeParse({ settings: block.settings })
  if (parsed.success) return parsed.data
  return defaultBestSellersBlock
}