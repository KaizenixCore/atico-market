import { z } from "zod"
import { mediaSchema } from "../media"
import { lucideIconNameSchema, optionsShape } from "./page-blocks"

/**
 * G36 — PRODUCT block vocabulary (structured data ONLY, never code).
 *
 * Red line (non-negotiable): `custom_html` and `react_component` are FORBIDDEN
 * in every product field (description / warranty) — no product allowlist below
 * contains them, `sanitizeProductBlocks` rejects them explicitly, and the
 * storefront renderer hard-blocks them for non-`page` variants regardless.
 *
 * Two new block types live here (product-oriented; not in the CMS page palette):
 *   - `feature_list` — icon (shared LUCIDE whitelist) + label + text,
 *     1|2 column grid (1 column inside the compact warranty card).
 *   - `image_text`   — image + text side by side (rtl aware), stacks on mobile.
 *
 * The storefront renderer and the backend middleware both read this file's
 * allowlists as the single source of truth.
 */

// ─── feature_list ───────────────────────────────────────────────────────────
export const featureListItemSchema = z.object({
  /** Icon name from the shared LUCIDE whitelist (never free-form). */
  icon: lucideIconNameSchema,
  label: z.string().default(""),
  text: z.string().default(""),
})
export const featureListBlockSchema = z.object({
  id: z.string().min(1),
  ...optionsShape,
  type: z.literal("feature_list"),
  data: z.object({
    /** 1 column in the compact (warranty) card, 1|2 in the description. */
    perRow: z.union([z.literal(1), z.literal(2)]).default(2),
    items: z.array(featureListItemSchema).default([]),
  }),
})
export type FeatureListBlock = z.infer<typeof featureListBlockSchema>

// ─── image_text (image + prose; 2 columns on md+, stacks on mobile) ────────
export const imageTextBlockSchema = z.object({
  id: z.string().min(1),
  ...optionsShape,
  type: z.literal("image_text"),
  data: z.object({
    image: mediaSchema.optional(),
    text: z.string().default(""),
    /** Swap the visual order (text right, image left in RTL) on md+. */
    reverse: z.boolean().default(false),
  }),
})
export type ImageTextBlock = z.infer<typeof imageTextBlockSchema>

// ─── Product allowlists (single source of truth) ────────────────────────────
/** «توضیحات کامل» — rich_text, heading(h2-h3), image+caption, feature_list,
 *  callout(info|success), image_text, divider, spacer(sm|md). */
export const PRODUCT_DESCRIPTION_ALLOWLIST: readonly string[] = [
  "rich_text",
  "heading",
  "image",
  "feature_list",
  "callout",
  "image_text",
  "divider",
  "spacer",
]

/** «متن گارانتی» — deliberately small and confined: paragraph, icon+text
 *  (single column), callout(info|success), divider. NO image/gallery, NO
 *  image_text, NO spacer, NO cta/hero, NO code of any kind. */
export const PRODUCT_WARRANTY_ALLOWLIST: readonly string[] = [
  "rich_text",
  "feature_list",
  "callout",
  "divider",
]

/** Absolute red line — enforced by sanitizeProductBlocks AND the renderer. */
export const PRODUCT_FORBIDDEN_ALWAYS: readonly string[] = [
  "custom_html",
  "react_component",
]

export const PRODUCT_DESCRIPTION_MAX_BLOCKS = 40
export const PRODUCT_WARRANTY_MAX_BLOCKS = 6
/** Serialized cap per field (protects the product metadata JSONB + POST body). */
export const PRODUCT_BLOCKS_MAX_BYTES = 60_000
export const PRODUCT_WARRANTY_MAX_BYTES = 4_000

/**
 * Server-side (and admin submit-side) gate for product block arrays.
 *
 * WHITELIST-FIRST: a block whose `type` is outside `allowlist` — and especially
 * `custom_html` / `react_component` — REJECTS the whole payload with a Persian
 * error (never a silent partial save). Valid blocks are re-normalized to the
 * canonical `{ id, type, data }` shape so nothing but the whitelisted
 * vocabulary ever reaches the DB.
 */
export function sanitizeProductBlocks(
  raw: unknown,
  allowlist: readonly string[] = PRODUCT_DESCRIPTION_ALLOWLIST,
  opts?: { maxBlocks?: number }
): Record<string, unknown>[] {
  if (raw === undefined || raw === null) return []
  if (!Array.isArray(raw)) throw new Error("محتوای بلوکی باید یک آرایه باشد.")
  const maxBlocks = opts?.maxBlocks ?? PRODUCT_DESCRIPTION_MAX_BLOCKS
  if (raw.length > maxBlocks) {
    throw new Error(`حداکثر ${maxBlocks} بلوک در این فیلد مجاز است.`)
  }
  const out: Record<string, unknown>[] = []
  for (let i = 0; i < raw.length; i++) {
    const block = raw[i]
    if (!block || typeof block !== "object" || Array.isArray(block)) {
      throw new Error(`بلوک ${i + 1} نامعتبر است.`)
    }
    const b = block as Record<string, unknown>
    const type = b.type
    if (typeof type !== "string" || !/^[a-z_][a-z0-9_]*$/.test(type)) {
      throw new Error(`بلوک ${i + 1} باید نوع معتبر (حروف a-z و _) داشته باشد.`)
    }
    if (PRODUCT_FORBIDDEN_ALWAYS.includes(type)) {
      throw new Error("اجرای کد دلخواه (HTML/React) در فیلدهای محصول ممنوع است.")
    }
    if (!allowlist.includes(type)) {
      throw new Error(`نوع بلوک «${type}» در این فیلد مجاز نیست.`)
    }
    const dataObj =
      b.data && typeof b.data === "object" && !Array.isArray(b.data)
        ? b.data
        : ({} as Record<string, unknown>)
    const id =
      typeof b.id === "string" && b.id ? b.id : `b${i + 1}`
    // G36 — product fields only allow the info|success callout tones (the CMS
    // page vocabulary keeps the full 4-tone enum). Anything else is normalised
    // to the safe default INSTEAD of rejecting the whole payload — the tone is
    // a closed enum of styled boxes, never an injection surface.
    if (type === "callout") {
      const tone = (dataObj as Record<string, unknown>).tone
      if (typeof tone === "string") {
        ;(dataObj as Record<string, unknown>).tone =
          ["info", "success"].includes(tone) ? tone : "info"
      }
    }
    out.push({ id, type, data: JSON.parse(JSON.stringify(dataObj)) })
  }
  return out
}

/**
 * «توضیحات کامل» text derivation — the plain-text projection that keeps the
 * product `description` column populated (SEO meta, JSON-LD Product, search and
 * every legacy consumer). Empty/invalid blocks yield "" so the caller can keep
 * the legacy value untouched instead.
 */
export function flattenBlocksToPlainText(blocks: unknown): string {
  const parts: string[] = []
  const push = (v: unknown) => {
    const s = typeof v === "string" ? v.replace(/\s+/g, " ").trim() : ""
    if (s) parts.push(s)
  }
  for (const b of Array.isArray(blocks) ? blocks : []) {
    if (!b || typeof b !== "object") continue
    const d =
      b && typeof (b as Record<string, unknown>).data === "object"
        ? (b as Record<string, unknown>).data as Record<string, unknown>
        : {}
    switch ((b as Record<string, unknown>).type) {
      case "heading":
      case "rich_text":
        push(d.text)
        break
      case "image":
        push(d.caption)
        if (!parts.length) push(d.alt)
        break
      case "feature_list":
        for (const item of Array.isArray(d.items) ? d.items : []) {
          if (!item || typeof item !== "object") continue
          const it = item as Record<string, unknown>
          const label = typeof it.label === "string" ? it.label.trim() : ""
          const text = typeof it.text === "string" ? it.text.trim() : ""
          push(label ? `${label}${text ? " — " + text : ""}` : text)
        }
        break
      case "callout":
        push(d.title)
        push(d.text)
        break
      case "image_text":
        push(d.text)
        break
      default:
        break
    }
  }
  return parts.join("\n")
}

// ─── G36-D — «کد (React TSX)» for the two product fields ─────────────────────
/**
 * Purely ADDITIVE to the block vocabulary above: `PRODUCT_FORBIDDEN_ALWAYS`,
 * `sanitizeProductBlocks` and both allowlists stay byte-identical, so
 * `custom_html` / `react_component` can NEVER enter a product BLOCK array.
 *
 * The admin-authored TSX of «توضیحات کامل» / «متن گارانتی» lives in its OWN
 * metadata key — `metadata.description_react` / `metadata.warranty_react` —
 * and is compiled ONCE on the server at save time by the SAME compiler the CMS
 * pages use (`compileReactComponentBlocks`), then rendered by the SAME runtime
 * (`ReactComponentBlock`: SsrProbe + BlockErrorBoundary, no iframe).
 *
 * Field ownership (non-negotiable, mirrors the page block):
 *   - `source`  — written by the ADMIN (what the editor edits and re-sends);
 *   - `compiled_js` / `compiled_css` / `compiled_at` / `compiler_version` —
 *     written ONLY by the server on every save; anything a client sends in
 *     these fields is DISCARDED.
 *
 * SECURITY (read before reusing this field): it is for the TRUSTED ADMIN only,
 * never for end-user input. The compiled component runs in the VISITOR's
 * browser inside the storefront's own React tree — there is no iframe and no
 * sandbox, so `window` / `document` / `fetch` / `localStorage` /
 * `document.cookie` remain reachable globals. Authored code must always be
 * read and approved by the admin before saving.
 */

/** Caps for the admin-authored TSX of a product field. Deliberately MUCH lower
 *  than the CMS page caps (`REACT_COMPONENT_MAX_SOURCE = 200_000`): product
 *  `metadata` rides along in EVERY `/store/products` response (PDP, listings,
 *  related products, cart), so the page-sized caps would bloat the hot path. */
export const PRODUCT_DESCRIPTION_REACT_MAX_SOURCE = 40_000
export const PRODUCT_WARRANTY_REACT_MAX_SOURCE = 12_000
export const PRODUCT_DESCRIPTION_REACT_MAX_JS = 120_000
export const PRODUCT_WARRANTY_REACT_MAX_JS = 40_000
export const PRODUCT_DESCRIPTION_REACT_MAX_CSS = 60_000
export const PRODUCT_WARRANTY_REACT_MAX_CSS = 20_000
/** Hard height (px) of the code slot inside the compact warranty card. The
 *  wrapper scrolls internally; the card itself can never grow. */
export const PRODUCT_WARRANTY_REACT_MAX_HEIGHT_PX = 168

/** Which of the two product «کد» fields a payload belongs to. */
export type ProductReactFieldVariant = "description" | "warranty"

/**
 * G36-E — how much of the surrounding section the admin-authored code owns.
 *  - "slot"    (default, 100% backwards compatible) → today's behaviour: the
 *    code fills only the inner content slot (desc body / warranty slot) while
 *    the shell (card title, badges row / specs grid) stays storefront-owned.
 *  - "section" → the code takes over the WHOLE card/section (the storefront
 *    only keeps the outer frame / tab panel). Where the product page relies on
 *    the section's default parts (warranty badges, spec grid) the code MUST
 *    rebuild them from the safe `product` prop.
 */
export type ProductReactScope = "slot" | "section"

/** The cap triple of one variant (single source of truth for both sides). */
export function productReactCaps(variant: ProductReactFieldVariant): {
  maxSource: number
  maxJs: number
  maxCss: number
} {
  return variant === "warranty"
    ? {
        maxSource: PRODUCT_WARRANTY_REACT_MAX_SOURCE,
        maxJs: PRODUCT_WARRANTY_REACT_MAX_JS,
        maxCss: PRODUCT_WARRANTY_REACT_MAX_CSS,
      }
    : {
        maxSource: PRODUCT_DESCRIPTION_REACT_MAX_SOURCE,
        maxJs: PRODUCT_DESCRIPTION_REACT_MAX_JS,
        maxCss: PRODUCT_DESCRIPTION_REACT_MAX_CSS,
      }
}

/** Structural shape of one `metadata.*_react` value (no caps — see
 *  `makeProductReactFieldSchema` for the variant-aware version). */
export const productReactFieldSchema = z.object({
  source: z.string().default(""),
  compiled_js: z.string().optional(),
  compiled_css: z.string().optional(),
  compiled_at: z.string().optional(),
  compiler_version: z.string().optional(),
  /** G36-E — "slot" (default) | "section". Unknown values fall back to "slot". */
  scope: z.enum(["slot", "section"]).default("slot"),
})
export type ProductReactField = z.infer<typeof productReactFieldSchema>

/** Variant-aware schema — `source` capped, compile outputs optional. */
export function makeProductReactFieldSchema(variant: ProductReactFieldVariant) {
  const caps = productReactCaps(variant)
  return z.object({
    source: z
      .string()
      .max(caps.maxSource, `کد این بخش حداکثر ${caps.maxSource} کاراکتر است.`)
      .default(""),
    compiled_js: z.string().optional(),
    compiled_css: z.string().optional(),
    compiled_at: z.string().optional(),
    compiler_version: z.string().optional(),
    /** G36-E — "slot" (default) | "section". Unknown values fall back to "slot". */
    scope: z.enum(["slot", "section"]).default("slot"),
  })
}

/**
 * Write-path gate for one product «کد» field — the shared entry to the same
 * rules (the backend middleware enforces them again at the write boundary,
 * never trusting the panel):
 *   - `undefined` / `null`  → `null` (key absent → nothing to do, zero cost);
 *   - bad shape / bad type / over-cap `source` → throws a PERSIAN Error;
 *   - `compiled_js` / `compiled_css` / `compiled_at` / `compiler_version` are
 *     ALWAYS dropped from the returned object (server-owned on the write path).
 * The returned object therefore carries `source` only; the caller fills in the
 * compile outputs after running the compiler.
 */
/** The exact Persian message for a «کد» payload that cannot be read at all. */
export const PRODUCT_REACT_BAD_SHAPE_MESSAGE =
  "محتوای «کد» این بخش باید یک شیء با کلید source باشد."

/** G36-F — the ONE normalized shape of a «کد» field everywhere. */
export type ProductReactFieldValue = {
  source: string
  scope: ProductReactScope
}

/** scope → enum, with the legacy default (anything but "section" → "slot"). */
function productReactScopeOf(raw: Record<string, unknown>): ProductReactScope {
  return raw.scope === "section" ? "section" : "slot"
}

/**
 * G36-F — tolerant reader shared by EVERY entry point (admin adapter, admin
 * load, backend write gate). Before G36-F the write path only accepted a real
 * `{ source }` object, so the admin form — whose form value is the raw source
 * STRING — threw «محتوای «کد» این بخش باید یک شیء با کلید source باشد.» on
 * every save of a «کد» field.
 *
 * Accepted shapes (coerced, never silently dropped):
 *   1. `undefined` / `null`            → `null` (key absent → nothing to do);
 *   2. a raw source string             → `{ source: <string>, scope: "slot" }`
 *                                        (admin form value / older saves);
 *   3. the editor's synthetic block array
 *      `[{ id, type: "react_component", data: { source } }]`
 *                                      → `{ source, scope: "slot" }`;
 *   4. `{ source, scope? }`             → the canonical object, scope defaulted.
 *
 * Still STRICT (throws the exact legacy messages): numbers/booleans, arrays
 * without a `react_component` block carrying a string `source`, a non-string
 * `source`, and (in the caller) an over-cap `source`.
 */
export function readProductReactField(raw: unknown): ProductReactFieldValue | null {
  if (raw === undefined || raw === null) return null

  // (2) the admin form's raw source string — the G36-F regression.
  if (typeof raw === "string") return { source: raw, scope: "slot" }

  // (3) the synthetic single-block array the shared TSX editor emits.
  if (Array.isArray(raw)) {
    const block = raw.find(
      (b) => b && typeof b === "object" && (b as Record<string, unknown>).type === "react_component"
    ) as Record<string, unknown> | undefined
    const data =
      block && typeof block.data === "object" && block.data !== null
        ? (block.data as Record<string, unknown>)
        : null
    if (data && typeof data.source === "string") {
      return { source: data.source, scope: "slot" }
    }
    throw new Error(PRODUCT_REACT_BAD_SHAPE_MESSAGE)
  }

  if (typeof raw !== "object") throw new Error(PRODUCT_REACT_BAD_SHAPE_MESSAGE)

  // (4) the canonical object (legacy values simply have no `scope`).
  const obj = raw as Record<string, unknown>
  const source = obj.source
  if (source === undefined || source === null) {
    return { source: "", scope: productReactScopeOf(obj) }
  }
  if (typeof source !== "string") {
    throw new Error("مقدار source در «کد» این بخش باید متن باشد.")
  }
  return { source, scope: productReactScopeOf(obj) }
}

export function sanitizeProductReactField(
  raw: unknown,
  variant: ProductReactFieldVariant = "description"
): ProductReactFieldValue | null {
  const read = readProductReactField(raw)
  if (!read) return null
  const caps = productReactCaps(variant)
  if (read.source.length > caps.maxSource) {
    throw new Error(
      `کد این بخش حداکثر ${caps.maxSource} کاراکتر است (الان ${read.source.length}).`
    )
  }
  return read
}

/** Metadata key of each product «کد» field (single source of truth shared by
 *  the backend middleware, the admin form and the storefront renderer). */
export const PRODUCT_REACT_METADATA_KEYS: Record<
  ProductReactFieldVariant,
  string
> = {
  description: "description_react",
  warranty: "warranty_react",
}

/** Metadata key of the STRUCTURED-blocks field each «کد» field is mutually
 *  exclusive with (one mode at a time: ساده / بلوکی / کد). */
export const PRODUCT_REACT_BLOCKS_KEYS: Record<
  ProductReactFieldVariant,
  string
> = {
  description: "description_blocks",
  warranty: "warranty_blocks",
}

/** The exact Persian message the write path returns when a code field AND its
 *  structured-blocks field are both non-empty (a forbidden combination). */
export const PRODUCT_REACT_MODE_CONFLICT_MESSAGE =
  "در هر فیلد فقط یکی از حالت‌های «ساده»، «بلوکی» یا «کد» مجاز است؛ یکی از دو مقدار را خالی کنید."