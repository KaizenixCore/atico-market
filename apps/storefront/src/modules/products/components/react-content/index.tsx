import type { ProductReactField, ProductReactScope } from "@atico/content-core"
import { ReactComponentBlock } from "@modules/pages/components/ReactComponentBlock"
import { cssHash, scopeBlockCss } from "@modules/pages/components/ContentBlocks"

/** G36-E — the ONLY data the admin code may read about the product: text and
 *  arrays only. NO price / inventory / PII / internal ids — a broken or hostile
 *  component can never expose sensitive catalog data through this prop. */
export type ProductReactProductProp = {
  title: string
  specifications: Array<{ group: string; specs: Array<{ label: string; value: string }> }>
  highlights: Array<{ icon?: string; label: string }>
  features: Array<{ label: string; value?: string }>
}

/** Which product section the code belongs to (drives the data attr + width rule). */
export type ProductReactSection = "warranty" | "description"

/**
 * G36-D — runtime for the admin-authored «کد (React TSX)» body of the two
 * PRODUCT content fields (`metadata.description_react` / `metadata.warranty_react`).
 *
 * Pipeline is byte-for-byte the CMS one (no fork, no iframe, no browser-side
 * compilation):
 *   - the TSX was compiled ONCE on the backend at SAVE time (esbuild + tailwind,
 *     the very same `compileReactComponentBlocks` the `react_component` page
 *     block uses — never compiled while rendering a PDP request);
 *   - the block's own utility CSS is injected ONCE, scoped to
 *     `[data-block="react_component"]` (the shared `scopeBlockCss`), exactly like
 *     `renderPageBody` does for pages;
 *   - `ReactComponentBlock` provides the injected scope (React/useState/…/clsx),
 *     the SSR safety probe (`SsrProbe`) and `BlockErrorBoundary`, so ONE broken
 *     component can never white-screen the PDP — it degrades to the inline-styled
 *     error box instead.
 *
 * Precedence (enforced by the callers, one mode at a time): code → blocks → text.
 *
 * G36-E — `scope` decides how much of the section the code owns:
 *   - "slot" (DEFAULT, backwards compatible) — today's behaviour: code fills
 *     only the inner slot. warranty slot → the HARD 168px frame ("card");
 *     description slot → the fluid anti-overflow column ("fluid").
 *   - "section" — code owns the WHOLE card/tab. The storefront keeps only the
 *     outer frame (commitment-card) / tab panel (product-tabs); the code
 *     rebuilds title/badges/specs from the safe `product` prop.
 *
 * CONFINEMENT — every frame keeps `isolate` (own stacking context),
 * `transform: translateZ(0)` (containing block for fixed/absolute descendants),
 * `min-w-0 max-w-full overflow-x-hidden` and the hardcoded descendant width cap
 * — a page-level horizontal scroll or position:fixed escape is impossible by
 * construction. "slot" frames ADDITIONALLY keep `contain: layout paint` and the
 * 168px height cap (warranty) / fluid column (description). "section" frames
 * (G36-G) switch `contain` to `"layout"` (no paint = no clipping at free
 * height; fixed descendants stay trapped by translateZ+isolate). The DESCRIPTION
 * section has NO height policy, so page scrolling from it keeps working (the old
 * overscroll:contain + overflowY:auto trap is gone). The WARRANTY section
 * (G36-H) is hard-locked to the purchase column — no fixed number: its card is a
 * `h-full min-h-0 overflow-hidden flex flex-col` item of the `items-stretch` row
 * and this frame is `flex-1 min-h-0 overflow-y-auto` with NO max-height, so the
 * card can never exceed the other column and long code scrolls internally; on
 * < md the card stacks below the purchase card and the lock dissolves naturally.
 *
 * SECURITY (read before reusing this field): it is for the TRUSTED ADMIN only —
 * never for end-user input. The compiled component runs in the VISITOR's browser
 * inside the storefront's own React tree, with full page access (`window`,
 * `document`, `fetch`, `localStorage` and `document.cookie` are reachable
 * globals — there is no iframe and no sandbox), so authored code must always be
 * read and approved by the admin before saving.
 */

/** Does this metadata value carry a renderable, compiled body? */
export function hasProductReactBody(value: unknown): boolean {
  if (!value || typeof value !== "object") return false
  const f = value as ProductReactField
  return (
    typeof f.source === "string" &&
    f.source.trim() !== "" &&
    typeof f.compiled_js === "string" &&
    f.compiled_js !== ""
  )
}

/** G36-E — the persisted scope, defaulting to "slot" for every legacy product. */
export function productReactScope(field?: ProductReactField | null): ProductReactScope {
  return field && (field as { scope?: unknown }).scope === "section" ? "section" : "slot"
}

/** G36-E — build the safe `product` prop from a StoreProduct-like object.
 *  Only the four text/array fields reach the component; everything else
 *  (prices, stock, ids, …) is dropped before it ever leaves the storefront. */
export function buildProductReactProductProp(
  product?: { title?: string | null; metadata?: Record<string, unknown> | null } | null
): ProductReactProductProp | undefined {
  if (!product) return undefined
  const meta = product.metadata || {}
  const asArr = <T,>(v: unknown): T[] | null =>
    Array.isArray(v) ? (v as T[]) : null
  const str = (v: unknown): string => (typeof v === "string" ? v : "")

  const specifications = asArr<{ group?: unknown; specs?: unknown }>(meta.specifications)
  const specsFlat = asArr<{ label?: unknown; value?: unknown }>(meta.specs)

  const specGroups: ProductReactProductProp["specifications"] = Array.isArray(specifications)
    ? specifications
        .filter((g) => g && Array.isArray(g.specs))
        .map((g) => ({
          group:
            typeof g.group === "string" && g.group.trim() !== "" ? g.group : "مشخصات کلی",
          specs: (g.specs as Array<{ label?: unknown; value?: unknown }>)
            .filter((s) => s && typeof s.label === "string" && s.label !== "")
            .map((s) => ({ label: str(s.label), value: str(s.value) })),
        }))
    : Array.isArray(specsFlat) && specsFlat.length > 0
      ? [
          {
            group: "مشخصات کلی",
            specs: specsFlat
              .filter((s) => s && typeof s.label === "string" && s.label !== "")
              .map((s) => ({ label: str(s.label), value: str(s.value) })),
          },
        ]
      : []

  const highlights: ProductReactProductProp["highlights"] = (
    asArr<{ icon?: unknown; label?: unknown }>(meta.highlights) || []
  )
    .filter((h) => h && typeof h.label === "string" && h.label !== "")
    .map((h) => ({ icon: str(h.icon) || undefined, label: str(h.label) }))

  const features: ProductReactProductProp["features"] = (
    asArr<{ label?: unknown; value?: unknown }>(meta.key_features || meta.features) || []
  )
    .filter((f) => f && typeof f.label === "string" && f.label !== "")
    .map((f) => ({ label: str(f.label), value: str(f.value) || undefined }))

  return {
    title: str(product.title),
    specifications: specGroups,
    highlights,
    features,
  }
}

/** Per-frame descendant width cap — hardcoded, non-authorable (no authored
 *  selector can target `[data-product-react]`: the attribute lives on the
 *  storefront-owned wrapper, never on the block's own root). */
const WIDTH_CAP_RULE = (section: ProductReactSection) =>
  `[data-product-react="${section}"] [data-block="react_component"] *{max-width:100% !important;}`

export function ProductReactContent({
  field,
  blockId,
  countryCode = "",
  product,
  scope: scopeProp,
  section = "description",
}: {
  field?: ProductReactField | null
  blockId: string
  countryCode?: string
  /** G36-E — safe read-only product data (title/specs/highlights/features). */
  product?: ProductReactProductProp
  /** G36-E — explicit scope; defaults to the persisted value (legacy → "slot"). */
  scope?: ProductReactScope
  section?: ProductReactSection
}) {
  const source = typeof field?.source === "string" ? field.source.trim() : ""
  const compiledJs = typeof field?.compiled_js === "string" ? field.compiled_js : ""
  if (!source || !compiledJs) return null

  const scope = scopeProp || productReactScope(field)
  const sectionMode = scope === "section"

  const css = typeof field?.compiled_css === "string" ? field.compiled_css : ""
  const styleTags = css ? (
    <style
      data-block-css={cssHash(css)}
      dangerouslySetInnerHTML={{ __html: scopeBlockCss(css) }}
    />
  ) : null

  const block = (
    <ReactComponentBlock
      blockId={blockId}
      compiledJs={compiledJs}
      countryCode={countryCode}
      product={product}
    />
  )

  if (sectionMode) {
    // G36-E section — code owns the WHOLE card/tab.
    //
    // G36-G — BUG 1 (description): `overscrollBehavior: contain` +
    // `overflowY: auto` trapped the mouse wheel INSIDE the section so the page
    // could never scroll from it. The section frame therefore uses NO
    // overscroll override (→ auto/chain) and NO height policy; `contain:
    // "layout paint"` → `"layout"` (paint would CLIP content at free height)
    // while the containing-block behaviour that traps position:fixed
    // descendants is kept by `transform: translateZ(0)` + `isolation` + the
    // descendant width cap.
    //
    // G40 — the warranty section now renders INSIDE the purchase card: content
    // height by definition, no h-full / flex-1 / equal-height contract. The
    // warranty frame therefore shares the description's NO-height-policy class:
    // normal flow, no max-height, no overflow-y, no overscroll override, no
    // flex lock. Only the SECURITY-related containment stays: `contain: layout`
    // (traps fixed descendants), `isolation`, `transform: translateZ(0)`,
    // `overflow-x: hidden` + `min-w-0 max-w-full` + the descendant width cap.
    const sectionFrameClass =
      "relative isolate w-full min-w-0 max-w-full overflow-x-hidden break-words"
    return (
      <>
        {styleTags}
        <style>{WIDTH_CAP_RULE(section)}</style>
        <div
          data-product-react={section}
          className={sectionFrameClass}
          style={{
            contain: "layout",
            overflowX: "hidden",
            transform: "translateZ(0)",
          }}
        >
          {block}
        </div>
      </>
    )
  }

  if (section === "warranty") {
    // G36-D slot (warranty) — the HARD 168px frame; the card can never grow.
    return (
      <>
        {styleTags}
        {/* The hard cap is a HARDCODED frame rule — authored code can never
            remove or override it (no authorable selector can target it). */}
        <style>{WIDTH_CAP_RULE("warranty")}</style>
        <div
          data-product-react="warranty"
          className="relative isolate flex h-full w-full min-w-0 max-w-full flex-col overflow-x-hidden break-words"
          style={{
            contain: "layout",
            overflowX: "hidden",
            transform: "translateZ(0)",
          }}
        >
          {block}
        </div>
      </>
    )
  }

  // G36-D slot (description) — the fluid, anti-overflow column.
  return (
    <>
      {styleTags}
      <div
        data-product-react="description"
        className="w-full min-w-0 max-w-full overflow-hidden break-words"
      >
        {block}
      </div>
    </>
  )
}
