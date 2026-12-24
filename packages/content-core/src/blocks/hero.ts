import { z } from "zod"
import { mediaSchema } from "../media"

/**
 * Hero (S1) block schema — the single source of truth for the homepage hero.
 *
 * G12 — the hero is now IMAGE-ONLY on the storefront: desktop image, mobile
 * image, alt text, one whole-image link (`cta1.href` + `cta1.newTab`) and the
 * active toggle. `title`/`subtitle`/`cta1.label`/`cta2`/`overlay` are kept in
 * the schema as DEPRECATED optional fields so existing saved rows round-trip
 * through the schema whitelist without being stripped on the next publish.
 * The shared `linkSchema` is intentionally NOT reused here (it requires a
 * non-empty `label`), hence the local `heroCtaSchema`.
 */
/**
 * G12 — slide link shape (image-only hero). `label` is no longer rendered;
 * the ENTIRE slide image links to `href`. This is a local shape so the shared
 * `linkSchema` (used by page blocks / FAQ CTA blocks) stays untouched.
 */
export const heroCtaSchema = z.object({
  /** @deprecated G12 — button label is not rendered anymore. */
  label: z.string().default(""),
  /** Whole-image destination (may be empty → the slide is not clickable). */
  href: z.string().default(""),
  newTab: z.boolean().default(false),
})

export type HeroCta = z.infer<typeof heroCtaSchema>

export const heroSlideSchema = z.object({
  id: z.string().min(1),
  /**
   * @deprecated G12 — titles are no longer rendered on the storefront
   * (image-only hero). Kept optional so existing saved slides round-trip
   * through the schema whitelist without being stripped on the next publish.
   */
  title: z.string().default(""),
  /** @deprecated G12 — kept for backward compat (not rendered). */
  subtitle: z.string().default(""),
  /** @deprecated G12 — only `href`/`newTab` are consumed (whole-image link). */
  cta1: heroCtaSchema,
  /** @deprecated G12 — secondary button removed from UI and storefront. */
  cta2: heroCtaSchema.nullable().default(null),
  image: mediaSchema,
  /**
   * @deprecated G12 — the hero overlay/scrim has been removed from the
   * storefront entirely; this number is ignored by the renderer. Kept in the
   * schema so publishing an old payload doesn't silently strip it.
   */
  overlay: z.number().min(0).max(1).default(0),
  /** گام 7.1 — فعال/غیرفعال اسلاید (افزودنی؛ پیش‌فرض true → سازگاری عقب‌رو). */
  isActive: z.boolean().default(true),
})

export type HeroSlide = z.infer<typeof heroSlideSchema>

/** Whole-hero settings (autoplay/loop/RTL/dots/arrows). */
export const heroSettingsSchema = z.object({
  autoplay: z.boolean().default(true),
  autoplayDuration: z.number().int().positive().default(5000),
  loop: z.boolean().default(true),
  rtl: z.boolean().default(true),
  transition: z.enum(["fade", "slide"]).default("slide"),
  showDots: z.boolean().default(true),
  showArrows: z.boolean().default(true),
})

export type HeroSettings = z.infer<typeof heroSettingsSchema>

/** Draft/published payload for the hero section. */
export const heroBlockSchema = z.object({
  settings: heroSettingsSchema,
  slides: z.array(heroSlideSchema),
})

export type HeroBlock = z.infer<typeof heroBlockSchema>

/**
 * F8.5 — single-source resolver shared by admin GET and store GET.
 * Aligns empty/invalid hero data to the canonical default (zero visual diff),
 * so admin editing and live rendering always agree.
 */
export function resolveHero(raw: unknown): HeroBlock {
  const block = (raw || {}) as { settings?: unknown; slides?: unknown[] }
  // G12 — per-slide tolerant parse (same strategy as resolveInspiringBanners):
  // invalid slides are DROPPED but the valid ones are preserved. Previously a
  // single invalid slide nuked the whole hero back to the defaults (silent data
  // loss on the next admin save/publish).
  if (Array.isArray(block.slides) && block.slides.length === 0) return defaultHeroBlock
  if (Array.isArray(block.slides) && block.slides.length > 0) {
    const settings = heroSettingsSchema.safeParse(block.settings).success
      ? heroSettingsSchema.parse(block.settings)
      : defaultHeroBlock.settings
    const slides: HeroSlide[] = []
    for (const s of block.slides) {
      const parsed = heroSlideSchema.safeParse(s)
      if (parsed.success) slides.push(parsed.data)
    }
    return slides.length > 0 ? { settings, slides } : defaultHeroBlock
  }
  const parsed = heroBlockSchema.safeParse(raw)
  if (parsed.success && parsed.data.slides.length > 0) return parsed.data
  return defaultHeroBlock
}

/** Default hero — image-only fallback used when the CMS returns nothing (store hydrate, E2). */
export const defaultHeroBlock: HeroBlock = {
  settings: {
    autoplay: true,
    autoplayDuration: 5000,
    loop: true,
    rtl: true,
    transition: "slide",
    showDots: true,
    showArrows: true,
  },
  slides: [
    {
      id: "hero-1",
      title: "",
      subtitle: "",
      cta1: { label: "", href: "/products", newTab: false },
      cta2: null,
      image: { url: "", alt: "خانه هوشمند" },
      overlay: 0,
      isActive: true,
    },
    {
      id: "hero-2",
      title: "",
      subtitle: "",
      cta1: { label: "", href: "/categories/kitchen", newTab: false },
      cta2: null,
      image: { url: "", alt: "آشپزخانه" },
      overlay: 0,
      isActive: true,
    },
    {
      id: "hero-3",
      title: "",
      subtitle: "",
      cta1: { label: "", href: "/categories/smart-home", newTab: false },
      cta2: null,
      image: { url: "", alt: "خانه هوشمند" },
      overlay: 0,
      isActive: true,
    },
    {
      id: "hero-4",
      title: "",
      subtitle: "",
      cta1: { label: "", href: "/brands", newTab: false },
      cta2: null,
      image: { url: "", alt: "برندهای معتبر" },
      overlay: 0,
      isActive: true,
    },
  ],
}