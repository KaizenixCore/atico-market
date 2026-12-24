import { z } from "zod"
import { linkSchema } from "../media"

/**
 * Inspiring Banners (promo_dual -> inspiring_banners) block schema.
 *
 * A curated 2-up / 3-up set of full-bleed banner cards, each with its own
 * image, title/subtitle, CTA and scrim strength. Rendered from the CMS —
 * no hardcoded strings in the storefront beyond these schema defaults.
 *
 * R6-D1 LESSON — every nested object carries a FULL-SHAPE default (`cta`,
 * `image`, `scrim`, `text_align`), never `{}`, so the publish path can never
 * strip/zero a nested key. `alt` is REQUIRED (accessibility + SEO); the admin
 * rejects an empty alt with a clear Persian message and the store resolver
 * drops items whose alt is missing.
 */

export const bannerScrimSchema = z.enum(["auto", "dark", "light"])
export type BannerScrim = z.infer<typeof bannerScrimSchema>

/**
 * G14 — banner CTA link.
 *
 * `label` is DEPRECATED for banners (G12 made the whole card the link and the
 * admin UI has no label input), but `linkSchema.label` is `min(1)`. A payload
 * that still carried the deprecated `label: ""` — exactly what the admin sends
 * when a banner is added — therefore failed validation, and the item was then
 * dropped SILENTLY by `resolveInspiringBanners`. That is how a 3rd banner
 * disappeared between «ذخیرهٔ پیش‌نویس» and the next hard refresh.
 *
 * Banners accept an optional label; `href` stays required and validated.
 */
export const bannerLinkSchema = linkSchema.extend({
  label: z.string().default(""),
})

export const defaultBannerCta = {
  label: "مشاهده و خرید",
  href: "/store",
  newTab: false,
} satisfies z.infer<typeof bannerLinkSchema>

/** Image fields. url may be empty → the R5 neutral placeholder is used. */
export const bannerImageSchema = z.object({
  url: z.string().default(""),
  /** Required on save (admin) and on render (item dropped otherwise). */
  alt: z.string().min(1, "متن جایگزین (alt) بنر الزامی است"),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
})

export const inspiringBannerItemSchema = z.object({
  id: z.string().min(1),
  /**
   * @deprecated G12 — titles are no longer rendered (image-only banner cards).
   * Kept optional so existing saved items round-trip through the schema
   * whitelist without being stripped on the next publish.
   */
  title: z.string().default(""),
  /** @deprecated G12 — kept for backward compat (not rendered). */
  subtitle: z.string().default(""),
  /** G12 — only `href`/`newTab` are consumed (the whole banner is the link). `label` is deprecated → optional (G14). */
  cta: bannerLinkSchema.default(defaultBannerCta),
  image: bannerImageSchema,
  /** @deprecated G12 — scrim removed from the storefront; kept for backward compat. */
  scrim: bannerScrimSchema.default("auto"),
  /** @deprecated G12 — text overlay removed. */
  text_align: z.enum(["start", "center"]).default("start"),
  /** @deprecated G12 — button overlay removed. */
  ctaVariant: z.enum(["primary", "navy"]).default("primary"),
  isActive: z.boolean().default(true),
  sort_order: z.number().int().default(0),
})

export type InspiringBannerItem = z.infer<typeof inspiringBannerItemSchema>

export const inspiringBannersSettingsSchema = z.object({
  title: z.string().default("بنرهای الهام‌بخش"),
  subtitle: z.string().default(""),
  layout: z.enum(["2-up", "3-up"]).default("2-up"),
})

export type InspiringBannersSettings = z.infer<typeof inspiringBannersSettingsSchema>

export const inspiringBannersBlockSchema = z.object({
  settings: inspiringBannersSettingsSchema,
  items: z.array(inspiringBannerItemSchema).default([]),
})

export type InspiringBannersBlock = z.infer<typeof inspiringBannersBlockSchema>

export const defaultInspiringBannersBlock: InspiringBannersBlock = {
  settings: { title: "بنرهای الهام‌بخش", subtitle: "", layout: "2-up" },
  items: [
    {
      id: "banner-kitchen",
      title: "",
      subtitle: "",
      cta: { label: "مشاهده و خرید", href: "/categories/cooking-appliances", newTab: false },
      image: { url: "", alt: "آشپزخانه" },
      scrim: "auto",
      text_align: "start",
      ctaVariant: "primary",
      isActive: true,
      sort_order: 0,
    },
    {
      id: "banner-smart-home",
      title: "",
      subtitle: "",
      cta: { label: "مشاهده و خرید", href: "/store", newTab: false },
      image: { url: "", alt: "خانه هوشمند" },
      scrim: "auto",
      text_align: "start",
      ctaVariant: "navy",
      isActive: true,
      sort_order: 1,
    },
  ],
}

/** Human labels for every field the write-path validator can reject (G14). */
const BANNER_FIELD_LABELS: Record<string, string> = {
  id: "شناسه",
  "cta.href": "مقصد (href)",
  "cta.label": "متن دکمه",
  cta: "دکمه (cta)",
  "image.alt": "متن جایگزین (alt)",
  "image.url": "آدرس تصویر",
  image: "تصویر",
  isActive: "وضعیت فعال",
  sort_order: "ترتیب",
  scrim: "پردهٔ رنگی (scrim)",
  text_align: "ترازبندی متن",
  ctaVariant: "سبک دکمه",
}

/** G14 — machine-readable reasons a banner payload was rejected. */
export type InspiringBannersValidation =
  | { ok: true; block: InspiringBannersBlock }
  | { ok: false; issues: string[] }

/**
 * G14 — STRICT validation for the ADMIN WRITE path.
 *
 * `resolveInspiringBanners` is deliberately tolerant (a broken stored row must
 * never blank the live section) and DROPS invalid items. On a write that
 * tolerance is a silent no-op: the admin pressed save, saw «ذخیره شد», and the
 * banner was gone after refresh. This validator returns the exact per-item, per
 * field reasons instead, so the route can answer 400 with a message the user
 * can act on.
 */
export function validateInspiringBanners(raw: unknown): InspiringBannersValidation {
  const block = (raw || {}) as { items?: unknown; settings?: unknown }
  if (!Array.isArray(block.items)) {
    return { ok: false, issues: ["ساختار بخش نامعتبر است: فیلد items باید آرایه باشد"] }
  }

  const issues: string[] = []
  const items: InspiringBannerItem[] = []

  block.items.forEach((rawItem, index) => {
    const parsed = inspiringBannerItemSchema.safeParse(rawItem)
    if (parsed.success) {
      items.push(parsed.data)
      return
    }
    const label =
      ((rawItem as { image?: { alt?: string } } | null)?.image?.alt || "").trim() ||
      `بنر ${index + 1}`
    for (const issue of parsed.error.issues) {
      const field = issue.path.join(".")
      issues.push(`${label} — ${BANNER_FIELD_LABELS[field] || field}: ${issue.message}`)
    }
  })

  if (issues.length > 0) return { ok: false, issues }

  const settings = inspiringBannersSettingsSchema.safeParse(block.settings)
  return {
    ok: true,
    block: {
      settings: settings.success ? settings.data : defaultInspiringBannersBlock.settings,
      items,
    },
  }
}

/**
 * Shared resolver (admin GET + store GET). Valid items survive; invalid ones
 * (missing id/alt/href) are dropped — LOUDLY since G14, because a silent drop on
 * the write path is indistinguishable from data loss for the admin. The write
 * path must use `validateInspiringBanners` instead (it 400s with the reasons).
 */
export function resolveInspiringBanners(raw: unknown): InspiringBannersBlock {
  const block = (raw || {}) as { items?: unknown[]; settings?: unknown }
  const arr = Array.isArray(block.items) ? block.items : []

  const items: InspiringBannerItem[] = []
  arr.forEach((rawItem, index) => {
    const parsed = inspiringBannerItemSchema.safeParse(rawItem)
    if (parsed.success) {
      items.push(parsed.data)
      return
    }
    const id = (rawItem as { id?: string } | null)?.id ?? "بدون شناسه"
    const reasons = parsed.error.issues
      .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
      .join("; ")
    console.warn(
      `[inspiring-banners] dropped invalid item #${index + 1} (id=${id}) — ${reasons}`
    )
  })

  const settings = inspiringBannersSettingsSchema.safeParse(block.settings).success
    ? inspiringBannersSettingsSchema.parse(block.settings)
    : defaultInspiringBannersBlock.settings

  return { settings, items }
}