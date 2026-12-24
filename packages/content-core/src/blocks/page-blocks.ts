import { z } from "zod"
import { mediaSchema, linkSchema } from "../media"

/**
 * CM2-P2 (Gate 2B) — single source of truth for the CMS *page* block schema.
 *
 * SECURITY model (non-negotiable): pages are STRUCTURED DATA rendered through
 * a fixed whitelist. Every design knob is a closed enum here — there is never
 * a free-form CSS/class/HTML field in this schema. The storefront maps each
 * enum to Tailwind classes IT controls; the admin editor drives the same
 * enums; save-time validation lives in the backend around `pageBlockSchema`.
 *
 * Legacy tolerance: every optional field has a `.default()` so pre-existing
 * rows (which only carry { id, type, data }) normalize cleanly. Unknown block
 * types are streamed through untouched by `normalizePageBlocks` (renderers
 * skip them safely); save-time strictness is enforced separately.
 */

// ─── shared option enums (used by EVERY block) ──────────────────────────────
export const alignSchema = z.enum(["start", "center", "end"])
export const backgroundSchema = z.enum(["none", "subtle", "brand", "dark"])
export const paddingSchema = z.enum(["none", "sm", "md", "lg"])
export const widthSchema = z.enum(["narrow", "normal", "wide", "full"])
export const motionSchema = z.enum(["none", "fade", "slide-up"])

export type Align = z.infer<typeof alignSchema>
export type Background = z.infer<typeof backgroundSchema>
export type Padding = z.infer<typeof paddingSchema>
export type Width = z.infer<typeof widthSchema>
export type Motion = z.infer<typeof motionSchema>

/** Options common to every block; TYPES make an invalid combination unrepresentable. */
export const optionsShape = {
  align: alignSchema.default("start"),
  background: backgroundSchema.default("none"),
  padding: paddingSchema.default("none"),
  width: widthSchema.default("normal"),
  motion: motionSchema.default("none"),
}
export const blockOptionsSchema = z.object(optionsShape)
export type BlockOptions = z.infer<typeof blockOptionsSchema>

// ─── heading ────────────────────────────────────────────────────────────────
export const headingBlockSchema = z.object({
  id: z.string().min(1),
  ...optionsShape,
  type: z.literal("heading"),
  data: z.object({
    text: z.string().default(""),
    level: z.coerce.number().int().min(1).max(3).default(2),
    align: alignSchema.default("start"),
  }),
})
export type HeadingBlock = z.infer<typeof headingBlockSchema>

// ─── rich_text (TipTap structured output; never raw HTML) ──────────────────
export const richTextBlockSchema = z.object({
  id: z.string().min(1),
  ...optionsShape,
  type: z.literal("rich_text"),
  data: z.object({
    /** Plain prose — rendered via React (escaped). TipTap emits marks, not HTML. */
    text: z.string().default(""),
  }),
})
export type RichTextBlock = z.infer<typeof richTextBlockSchema>

// ─── image ──────────────────────────────────────────────────────────────────
export const imageBlockSchema = z.object({
  id: z.string().min(1),
  ...optionsShape,
  type: z.literal("image"),
  data: z.object({
    url: z.string().default(""),
    alt: z.string().default(""),
    caption: z.string().default(""),
    widthPreset: z.enum(["full", "wide", "normal"]).default("wide"),
    rounded: z.boolean().default(true),
  }),
})
export type ImageBlock = z.infer<typeof imageBlockSchema>

// ─── gallery ────────────────────────────────────────────────────────────────
export const galleryItemSchema = z.object({
  url: z.string().min(1, "آدرس تصویر الزامی است"),
  alt: z.string().default(""),
})
export const galleryBlockSchema = z.object({
  id: z.string().min(1),
  ...optionsShape,
  type: z.literal("gallery"),
  data: z.object({
    items: z.array(galleryItemSchema).default([]),
    columns: z.union([z.literal(2), z.literal(3), z.literal(4)]).default(3),
    lightbox: z.boolean().default(false),
  }),
})
export type GalleryBlock = z.infer<typeof galleryBlockSchema>

// ─── video_embed (host allowlist ONLY; server validates videoId) ────────────
export const videoHostSchema = z.enum(["youtube", "vimeo", "aparat"])
export const videoEmbedBlockSchema = z.object({
  id: z.string().min(1),
  ...optionsShape,
  type: z.literal("video_embed"),
  data: z.object({
    host: videoHostSchema,
    videoId: z.string().min(1, "شناسه ویدیو الزامی است"),
    title: z.string().default(""),
  }),
})
export type VideoEmbedBlock = z.infer<typeof videoEmbedBlockSchema>// ─── feature_cards ──────────────────────────────────────────────────────────
/** Whitelisted lucide icon names the editor may pick (NO free-form classes). */
export const LUCIDE_ICON_NAMES = [
  "truck", "shield-check", "badge-check", "headphones", "refresh-cw", "credit-card",
  "sparkles", "zap", "heart", "star", "home", "wrench", "layers", "trending-up",
  "gift", "wallet", "users", "settings", "package", "shopping-cart", "thumbs-up",
  "book-open", "clock", "map-pin",
] as const
export const lucideIconNameSchema = z.enum(LUCIDE_ICON_NAMES)

export const featureCardItemSchema = z.object({
  /** icon OR image — never both, enforced by the editor UI + this union. */
  media: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("icon"), name: lucideIconNameSchema }),
    z.object({ kind: z.literal("image"), url: z.string().min(1), alt: z.string().default("") }),
  ]),
  title: z.string().default(""),
  text: z.string().default(""),
  href: z.string().default(""),
})
export const featureCardsBlockSchema = z.object({
  id: z.string().min(1),
  ...optionsShape,
  type: z.literal("feature_cards"),
  data: z.object({
    perRow: z.union([z.literal(2), z.literal(3), z.literal(4)]).default(3),
    items: z.array(featureCardItemSchema).default([]),
  }),
})
export type FeatureCardsBlock = z.infer<typeof featureCardsBlockSchema>

// ─── callout ────────────────────────────────────────────────────────────────
export const calloutToneSchema = z.enum(["info", "success", "warning", "danger"])
export const calloutBlockSchema = z.object({
  id: z.string().min(1),
  ...optionsShape,
  type: z.literal("callout"),
  data: z.object({
    tone: calloutToneSchema.default("info"),
    title: z.string().default(""),
    text: z.string().default(""),
    showIcon: z.boolean().default(true),
  }),
})
export type CalloutBlock = z.infer<typeof calloutBlockSchema>

// ─── stats ──────────────────────────────────────────────────────────────────
export const statItemSchema = z.object({
  number: z.string().default(""),
  label: z.string().default(""),
})
export const statsBlockSchema = z.object({
  id: z.string().min(1),
  ...optionsShape,
  type: z.literal("stats"),
  data: z.object({
    perRow: z.union([z.literal(2), z.literal(3), z.literal(4)]).default(4),
    items: z.array(statItemSchema).default([]),
  }),
})
export type StatsBlock = z.infer<typeof statsBlockSchema>

// ─── steps ──────────────────────────────────────────────────────────────────
export const stepItemSchema = z.object({
  title: z.string().default(""),
  text: z.string().default(""),
})
export const stepsBlockSchema = z.object({
  id: z.string().min(1),
  ...optionsShape,
  type: z.literal("steps"),
  data: z.object({
    orientation: z.enum(["vertical", "horizontal"]).default("vertical"),
    items: z.array(stepItemSchema).default([]),
  }),
})
export type StepsBlock = z.infer<typeof stepsBlockSchema>

// ─── quote ──────────────────────────────────────────────────────────────────
export const quoteBlockSchema = z.object({
  id: z.string().min(1),
  ...optionsShape,
  type: z.literal("quote"),
  data: z.object({
    style: z.enum(["bordered", "large"]).default("bordered"),
    text: z.string().default(""),
    attribution: z.string().default(""),
  }),
})
export type QuoteBlock = z.infer<typeof quoteBlockSchema>

// ─── cta (matches the legacy rows: { label, href, variant } + newTab) ──────
export const ctaVariantSchema = z.enum(["primary", "secondary"])
export const ctaBlockSchema = z.object({
  id: z.string().min(1),
  ...optionsShape,
  type: z.literal("cta"),
  data: z.object({
    label: z.string().default(""),
    href: z.string().default("/"),
    variant: ctaVariantSchema.default("primary"),
    newTab: z.boolean().default(false),
  }),
})
export type CtaBlock = z.infer<typeof ctaBlockSchema>

// ─── table (plain strings only; no HTML cells) ─────────────────────────────
export const tableBlockSchema = z.object({
  id: z.string().min(1),
  ...optionsShape,
  type: z.literal("table"),
  data: z.object({
    headers: z.array(z.string()).default([]),
    rows: z.array(z.array(z.string())).default([]),
    striped: z.boolean().default(false),
  }),
})
export type TableBlock = z.infer<typeof tableBlockSchema>

// ─── code_block (display-only; React escapes the text) ─────────────────────
export const codeLanguageSchema = z.enum(["none", "bash", "json", "ts", "text"])
export const codeBlockSchema = z.object({
  id: z.string().min(1),
  ...optionsShape,
  type: z.literal("code_block"),
  data: z.object({
    language: codeLanguageSchema.default("none"),
    code: z.string().default(""),
  }),
})
export type CodeBlock = z.infer<typeof codeBlockSchema>

// ─── divider ────────────────────────────────────────────────────────────────
export const dividerBlockSchema = z.object({
  id: z.string().min(1),
  ...optionsShape,
  type: z.literal("divider"),
  data: z.object({
    style: z.enum(["thin", "thick", "dotted"]).default("thin"),
    spacing: z.enum(["sm", "md", "lg"]).default("md"),
  }),
})
export type DividerBlock = z.infer<typeof dividerBlockSchema>

// ─── spacer ─────────────────────────────────────────────────────────────────
export const spacerBlockSchema = z.object({
  id: z.string().min(1),
  ...optionsShape,
  type: z.literal("spacer"),
  data: z.object({
    size: z.enum(["sm", "md", "lg", "xl"]).default("md"),
  }),
})
export type SpacerBlock = z.infer<typeof spacerBlockSchema>// ─── accordion (what FAQ actually uses) ─────────────────────────────────────
export const accordionItemSchema = z.object({
  question: z.string().default(""),
  answer: z.string().default(""),
})
export const accordionBlockSchema = z.object({
  id: z.string().min(1),
  ...optionsShape,
  type: z.literal("accordion"),
  data: z.object({
    style: z.enum(["plain", "bordered"]).default("bordered"),
    items: z.array(accordionItemSchema).default([]),
  }),
})
export type AccordionBlock = z.infer<typeof accordionBlockSchema>

// ─── hero (page hero — distinct name from the homepage hero section) ────────
export const pageHeroBlockSchema = z.object({
  id: z.string().min(1),
  ...optionsShape,
  type: z.literal("hero"),
  data: z.object({
    variant: z.enum(["center", "split-image-right", "split-image-left", "cover"]).default("center"),
    gradient: z.enum(["none", "warm", "cool"]).default("warm"),
    title: z.string().default(""),
    subtitle: z.string().default(""),
    image: mediaSchema.optional(),
    cta: linkSchema.optional(),
  }),
})
export type PageHeroBlock = z.infer<typeof pageHeroBlockSchema>

// ─── columns (2|3) — sub-blocks are a closed subset ─────────────────────────
export const columnItemSchema = z.object({
  id: z.string().min(1),
  type: z.enum(["heading", "rich_text", "image", "cta"]),
  data: z.union([
    headingBlockSchema.shape.data,
    richTextBlockSchema.shape.data,
    imageBlockSchema.shape.data,
    ctaBlockSchema.shape.data,
  ]),
})
export type ColumnItem = z.infer<typeof columnItemSchema>
export const columnsBlockSchema = z.object({
  id: z.string().min(1),
  ...optionsShape,
  type: z.literal("columns"),
  data: z.object({
    count: z.union([z.literal(2), z.literal(3)]).default(2),
    items: z.array(columnItemSchema).default([]),
  }),
})
export type ColumnsBlock = z.infer<typeof columnsBlockSchema>

// ─── custom_html (sandboxed iframe — the only raw-HTML path) ────────────────
export const customHtmlBlockSchema = z.object({
  id: z.string().min(1),
  ...optionsShape,
  type: z.literal("custom_html"),
  data: z.object({
    html: z.string().default(""),
    height: z.coerce.number().int().min(80).max(1200).default(320),
    title: z.string().default(""),
  }),
})
export type CustomHtmlBlock = z.infer<typeof customHtmlBlockSchema>

// ─── react_component (admin-authored TSX compiled ONCE on the server) ────────
// Gate 3A — the ONLY block whose `data` carries code. Unlike custom_html (raw
// HTML in a sandboxed iframe), this block is compiled at SAVE time on the
// backend (esbuild) and rendered as a real React component inside the
// storefront's own React tree — no iframe, no browser-side compilation.
//
// Field ownership (non-negotiable):
//   - `source`            — written by the ADMIN (the single source of truth
//                           the editor edits and re-sends);
//   - `compiled_*` (js/css/at) + `compile_error` + `compiler_version` — written
//                           ONLY by the server on every save. Whatever the
//                           client sends in these fields is DISCARDED/overwritten
//                           on the write path (see react-block-compiler.ts).
//
// Constraint that the SOURCE must satisfy (backend-enforced):
//   - must contain `export default function ...` (the compiled value becomes the
//     block component); imports are stripped server-side and checked against
//     REACT_COMPONENT_IMPORT_ALLOWLIST — the runtime scope is injected, so
//     nothing outside REACT_COMPONENT_SCOPE can be referenced.
export const REACT_COMPONENT_MAX_SOURCE = 200_000

/** Exact allowlist passed to `new Function` in the storefront renderer. */
export const REACT_COMPONENT_SCOPE = [
  "React",
  "useState",
  "useEffect",
  "useMemo",
  "useRef",
  "useCallback",
  "Link",
  "Image",
  "clsx",
] as const
export type ReactComponentScope = (typeof REACT_COMPONENT_SCOPE)[number]

/** Package names an authored import line MAY reference.
 *  Scope-backed ids are STRIPPED before compile (the injected scope provides the
 *  bare identifier); bundled ids are tree-shaken INTO `compiled_js` by esbuild at
 *  save time (see REACT_COMPONENT_BUNDLED_IMPORTS). Relative imports (`../x`,
 *  `./x`) and anything else are rejected with a Persian error. */
export const REACT_COMPONENT_IMPORT_ALLOWLIST = [
  "react",
  "next/link",
  "next/image",
  "clsx",
  "lucide-react",
] as const

/** Allow-listed ids the runtime SCOPE already injects as bare identifiers.
 *  Their import lines are erased server-side, so no `require` is emitted for them. */
export const REACT_COMPONENT_SCOPE_BACKED_IMPORTS = [
  "react",
  "next/link",
  "next/image",
  "clsx",
] as const

/** Allow-listed ids that are BUNDLED (tree-shaken) into `compiled_js`.
 *  `lucide-react` is resolved from the STOREFRONT's node_modules at save time, so
 *  only the icons actually referenced end up in the output (~5 KB for one icon). */
export const REACT_COMPONENT_BUNDLED_IMPORTS = ["lucide-react"] as const

/** Module ids that MUST stay external while bundling (never inlined). Kept
 *  external so a bundled dependency can never drag in a SECOND copy of React. */
export const REACT_COMPONENT_BUNDLE_EXTERNALS = [
  "react",
  "react-dom",
  "next/link",
  "next/image",
  "clsx",
] as const

/** Module ids the storefront's require-shim is allowed to serve to bundled code.
 *  `react` resolves to the storefront's OWN React instance (single React). */
export const REACT_COMPONENT_REQUIRE_ALLOWLIST = ["react"] as const

// ─── iframe policy (G6 / B1) ────────────────────────────────────────────────
// The blanket iframe ban is replaced by a DOMAIN allowlist: an authored
// <iframe src="…"> is accepted ONLY when the host is one of these (exact match,
// case-insensitive) and MUST be https. Every other host — and every iframe whose
// src is not a static string — makes the save fail with a Persian 400.
export const REACT_COMPONENT_IFRAME_ALLOWED_HOSTS = [
  "aparat.com",
  "www.aparat.com",
  "youtube.com",
  "www.youtube.com",
] as const

/** Attributes the compiler FORCES onto every allowed iframe (injected when the
 *  authored tag does not already carry them — never overwritten if present). */
export const REACT_COMPONENT_IFRAME_FORCED_ATTRS: ReadonlyArray<readonly [string, string]> = [
  ["sandbox", "allow-scripts allow-same-origin allow-presentation"],
  ["referrerpolicy", "strict-origin-when-cross-origin"],
  ["loading", "lazy"],
]

export const reactComponentBlockSchema = z.object({
  id: z.string().min(1),
  ...optionsShape,
  type: z.literal("react_component"),
  data: z.object({
    source: z.string().max(REACT_COMPONENT_MAX_SOURCE).default(""),
    compiled_js: z.string().optional(),
    compiled_css: z.string().optional(),
    compiled_at: z.string().optional(),
    compile_error: z.string().nullable().optional(),
    compiler_version: z.string().optional(),
  }),
})
export type ReactComponentBlock = z.infer<typeof reactComponentBlockSchema>

// ─── discriminated union + lookup + normalizer ──────────────────────────────
export const pageBlockList = [
  pageHeroBlockSchema,
  headingBlockSchema,
  richTextBlockSchema,
  imageBlockSchema,
  galleryBlockSchema,
  videoEmbedBlockSchema,
  featureCardsBlockSchema,
  accordionBlockSchema,
  calloutBlockSchema,
  statsBlockSchema,
  stepsBlockSchema,
  quoteBlockSchema,
  ctaBlockSchema,
  tableBlockSchema,
  codeBlockSchema,
  dividerBlockSchema,
  spacerBlockSchema,
  columnsBlockSchema,
  customHtmlBlockSchema,
  reactComponentBlockSchema,
] as const

export const pageBlockSchema = z.discriminatedUnion("type", pageBlockList)
export type PageBlock = z.infer<typeof pageBlockSchema>
export type PageBlockType = PageBlock["type"]

export const PAGE_BLOCK_TYPES = pageBlockList.map((s) =>
  (s.shape as { type: z.ZodLiteral<string> }).type.value
) as readonly PageBlockType[]

const byType = Object.fromEntries(
  pageBlockList.map((s) => [(s.shape as { type: z.ZodLiteral<string> }).type.value, s])
) as Record<string, z.ZodType>

/** Lookup a page block schema by type (undefined for unknown/legacy types). */
export function getPageBlockSchema(type: string): z.ZodType | undefined {
  return byType[type]
}

/**
 * Normalize a raw page body array.
 *
 * Known types → parsed (defaults filled, invalid values dropped to defaults).
 * Unknown/legacy types → streamed through UNCHANGED so old published rows keep
 * rendering exactly as before (storefront renderers skip what they don't know).
 * Save-time strictness (reject unknown types/enum values with a clear error) is
 * a separate, stricter path applied in the backend on write.
 */
export function normalizePageBlocks(raw: unknown): PageBlock[] {
  if (!Array.isArray(raw)) return []
  const out: PageBlock[] = []
  for (const block of raw) {
    if (!block || typeof block !== "object") continue
    const parsed = pageBlockSchema.safeParse(block)
    if (parsed.success) out.push(parsed.data)
    else out.push(block as PageBlock)
  }
  return out
}

/** A ready-to-insert default block for the editor palette (or undefined). */
export function defaultPageBlock(type: string): PageBlock | undefined {
  const schema = getPageBlockSchema(type)
  if (!schema) return undefined
  const parsed = schema.safeParse({ id: "new", type, data: {} })
  return parsed.success ? (parsed.data as PageBlock) : undefined
}