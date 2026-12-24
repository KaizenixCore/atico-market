import { z } from "zod"

/**
 * Atico's «برندها» (Trusted Brands) homepage block — G45 + G45.1.
 *
 *   mode: "auto"   → every is_active brand, ordered by sort_order ASC then name
 *                    (resolved LIVE from the brand module on every read — the
 *                    section never snapshots brand rows).
 *   mode: "manual" → G45.1 custom items (free name/logo/link) in exact order.
 *                    `brand_ids` (legacy G45) is preserved for storage
 *                    compatibility but no longer used by the UI.
 *
 * Backward compatibility: every field has a default, so an older/partial/empty
 * payload resolves to the canonical default instead of throwing.
 */
export const manualBrandItemSchema = z.object({
  /** Client-generated uuid — stable identity for ordering edits. */
  id: z.string().default(""),
  name: z.string().default(""),
  logo_url: z.string().default(""),
  /** Latin-kebab slug → auto-link to /brands/{slug} when href is absent. */
  slug: z.string().nullable().default(null),
  /**
   * Explicit destination, wins over slug. Only internal paths ("/...") or
   * https:// URLs survive — anything else is rejected at resolve time.
   */
  href: z.string().nullable().default(null),
  is_active: z.boolean().default(true),
})
export type ManualBrandItem = z.infer<typeof manualBrandItemSchema>

export const brandsSettingsSchema = z.object({
  title: z.string().default("برندهایی که به آن‌ها اعتماد داریم"),
  /** auto = all active brands in global order; manual = custom items only. */
  mode: z.enum(["auto", "manual"]).default("auto"),
  /**
   * G45 legacy manual pick (brand ids + order). Kept so old payloads round-trip
   * without data loss; the G45.1 UI reads/writes `manual_items` instead.
   */
  brand_ids: z.array(z.string()).default([]),
  /** G45.1 — manual mode content, in exact display order. */
  manual_items: z.array(manualBrandItemSchema).default([]),
  /** Carousel cap (auto mode) — keeps the loop list bounded and the payload small. */
  max_items: z.number().int().min(1).max(100).default(20),
  is_enabled: z.boolean().default(true),
})
export type BrandsSettings = z.infer<typeof brandsSettingsSchema>

export const brandsBlockSchema = z.object({
  settings: brandsSettingsSchema,
})
export type BrandsBlock = z.infer<typeof brandsBlockSchema>

export const defaultBrandsBlock: BrandsBlock = {
  settings: {
    title: "برندهایی که به آن‌ها اعتماد داریم",
    mode: "auto",
    brand_ids: [],
    manual_items: [],
    max_items: 20,
    is_enabled: true,
  },
}

/** Shared resolver (admin GET + store GET) — aligns empty/invalid payloads to
 * the canonical default so the admin form and the storefront render agree. */
export function resolveBrands(raw: unknown): BrandsBlock {
  const block = (raw || {}) as { settings?: unknown }
  const parsed = brandsBlockSchema.safeParse({ settings: block.settings })
  if (parsed.success) return parsed.data
  return defaultBrandsBlock
}

/**
 * G45.1 — a manual item's destination may be:
 *   1. `href`  — explicit, wins.
 *   2. `slug`  — implicit /brands/{slug}.
 *   3. neither — NOT clickable (storefront renders a plain card).
 * Only internal paths ("/...", but never "//...") or https:// URLs are accepted;
 * javascript:, mailto:, http: or any other scheme → rejected (null).
 */
export function sanitizeBrandHref(value: unknown): string | null {
  if (typeof value !== "string") return null
  const s = value.trim()
  if (!s) return null
  if (s.startsWith("/")) return s.startsWith("//") ? null : s
  return /^https:\/\/[^\s]+$/i.test(s) ? s : null
}

/** Final click target of a manual (or auto) brand row. */
export function resolveBrandHref(href: unknown, slug: unknown): string | null {
  const h = sanitizeBrandHref(href)
  if (h) return h
  const s = typeof slug === "string" ? slug.trim() : ""
  return s ? `/brands/${s}` : null
}
