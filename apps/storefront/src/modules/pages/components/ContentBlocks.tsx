import type { ReactNode } from "react"
import {
  Info,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ShieldCheck,
  Truck,
  BadgeCheck,
  Headphones,
  RefreshCw,
  CreditCard,
  Sparkles,
  Zap,
  Heart,
  Star,
  Home,
  Wrench,
  Layers,
  TrendingUp,
  Gift,
  Wallet,
  Users,
  Settings,
  Package,
  ShoppingCart,
  ThumbsUp,
  BookOpen,
  Clock,
  MapPin,
  type LucideIcon,
} from "lucide-react"
import type { CmsPageBlock } from "@lib/data/pages"
import { ReactComponentBlock } from "./ReactComponentBlock"

/**
 * G36 — the SINGLE storefront entry point for rendering structured content
 * blocks. Used by:
 *   - CMS pages (variant="page")      — full vocabulary incl. custom_html /
 *     react_component, byte-for-byte identical DOM to the old PageBlockRenderer;
 *   - product «توضیحات کامل» (variant="description") — structured subset only;
 *   - product «متن گارانتی» (variant="compact")    — confined subset only.
 *
 * SECURITY (non-negotiable): the body is STRUCTURED DATA, never code. Every
 * block is rendered by ONE hardcoded, whitelisted component below. For product
 * variants (`description` / `compact`) the red line is enforced HERE too, not
 * just by the backend: `custom_html` and `react_component` are filtered out
 * regardless of what `allow` says, and the type set is further restricted by
 * the caller-supplied allowlist. There is no HTML/JS injection surface:
 *   - rich_text / heading / callout store plain text (React escapes it);
 *   - image / image_text / feature_list render data-built elements only;
 *   - cta hrefs are scheme-allowlisted by `resolveHref`;
 *   - custom_html is the ONLY block allowed to carry raw HTML, and it renders
 *     inside a sandboxed <iframe> (never in a product field).
 */

export type ContentBlocksVariant = "page" | "description" | "compact"

export type ContentBlock = CmsPageBlock

type BlockProps = {
  data: Record<string, unknown>
  variant: ContentBlocksVariant
  countryCode: string
}

const asString = (value: unknown): string =>
  typeof value === "string" ? value : ""

const asNumber = (value: unknown, fallback: number): number =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback

/**
 * Internal links get the active `/{country}` prefix (so `/store` → `/ir/store`);
 * external, mail, tel, protocol-relative and in-page anchors pass through.
 * Any other scheme (javascript:, data:, …) is neutralized into an internal path.
 */
export function resolveHref(href: string, countryCode: string): string {
  const value = (href || "").trim()
  if (!value) return "#"
  if (value.startsWith("#")) return value
  if (/^(mailto|tel):/i.test(value)) return value
  if (/^https:\/\//i.test(value)) return value
  if (/^\/\//.test(value)) return value
  const path = value.replace(/^[a-z]+:/i, "").replace(/^\/+/, "")
  if (!path) return `/${countryCode}`
  return `/${countryCode}/${path}`
}

/**
 * Alignment → Tailwind class. An EXPLICIT object map — deliberately NOT a chain
 * of ternaries with an `else` fallback, because that is what let `end` silently
 * render right-aligned (any unrecognised value fell through to `text-right`).
 * `start` / `end` are the logical values the admin stores (the site is RTL, so
 * start = right and end = left); `right` / `left` are legacy spellings that must
 * keep rendering exactly as they do today.
 */
const ALIGN_CLASSES: Readonly<Record<string, string>> = {
  start: "text-right",
  right: "text-right",
  center: "text-center",
  end: "text-left",
  left: "text-left",
}
const DEFAULT_ALIGN_CLASS = "text-right"

/** Resolve a stored alignment value to its whitelisted Tailwind class. */
export function alignClass(value: unknown): string {
  return ALIGN_CLASSES[asString(value)] ?? DEFAULT_ALIGN_CLASS
}

function HeadingBlock({ data, variant }: BlockProps) {
  const text = asString(data.text).trim()
  if (!text) return null
  let level = Math.min(3, Math.max(1, asNumber(data.level, 2)))
  // Product fields are restricted to h2-h3 (G36-B/C).
  if (variant !== "page") level = Math.min(3, Math.max(2, level))
  const resolvedAlignClass = alignClass(data.align)
  const sizeClass =
    variant === "page"
      ? level === 1
        ? "text-3xl sm:text-4xl"
        : level === 2
          ? "text-2xl"
          : "text-xl"
      : variant === "compact"
        ? "text-sm"
        : level === 2
          ? "text-base"
          : "text-sm"
  const className = `${sizeClass} ${
    level === 1 ? "font-black" : "font-bold"
  } text-slate-900 ${resolvedAlignClass}`

  if (level === 1) {
    return (
      <h1 className={className} data-block="heading">
        {text}
      </h1>
    )
  }
  if (level === 2) {
    return (
      <h2 className={className} data-block="heading">
        {text}
      </h2>
    )
  }
  return (
    <h3 className={className} data-block="heading">
      {text}
    </h3>
  )
}

function RichTextBlock({ data, variant }: BlockProps) {
  const text = asString(data.text)
  if (!text.trim()) return null
  const paragraphs = text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)

  const wrapperClass =
    variant === "compact"
      ? "space-y-1.5"
      : variant === "page"
        ? "space-y-3"
        : "space-y-2"
  const paragraphClass = variant === "page"
    ? "text-sm leading-8 text-slate-600 sm:text-base"
    : variant === "compact"
      ? "text-[11px] leading-6 text-gray-500 break-words whitespace-pre-line"
      : "text-xs leading-7 text-slate-600 md:text-[13px] break-words whitespace-pre-line"

  return (
    <div className={wrapperClass} data-block="rich_text">
      {paragraphs.map((paragraph, index) => (
        <p key={index} className={paragraphClass}>
          {paragraph.split("\n").map((line, lineIndex) => (
            <span key={lineIndex}>
              {lineIndex > 0 ? <br /> : null}
              {line}
            </span>
          ))}
        </p>
      ))}
    </div>
  )
}
function ImageBlock({ data, variant }: BlockProps) {
  const url = asString(data.url).trim()
  if (!url) return null
  const alt = asString(data.alt)
  const caption = asString(data.caption).trim()

  // G36-B: inside the product description the default `max-w-3xl` would blow
  // the half-page grid column — override to full-width-of-cell + auto height.
  const imageClass =
    variant === "page"
      ? "mx-auto h-auto w-full max-w-3xl rounded-2xl border border-slate-100 object-cover"
      : "mx-auto h-auto w-full max-w-full rounded-xl border border-slate-100 object-cover"
  const captionClass =
    variant === "page"
      ? "text-center text-xs text-slate-500"
      : "text-center text-[11px] text-slate-500"

  return (
    <figure className="space-y-2" data-block="image">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt={alt}
        loading="lazy"
        className={imageClass}
      />
      {caption ? (
        <figcaption className={captionClass}>
          {caption}
        </figcaption>
      ) : null}
    </figure>
  )
}

function GalleryBlock({ data }: BlockProps) {
  // G36-A drift fix: the admin/schema key is `items`; the old renderer only
  // read `images` (never saved) so galleries rendered nothing. `images` is
  // kept as a backward-compat fallback for any legacy payload.
  const raw = Array.isArray(data.items)
    ? data.items
    : Array.isArray(data.images)
      ? data.images
      : []
  const images = raw
    .filter(
      (item): item is Record<string, unknown> => !!item && typeof item === "object"
    )
    .map((item) => ({ url: asString(item.url).trim(), alt: asString(item.alt) }))
    .filter((item) => !!item.url)

  if (images.length === 0) return null
  const columns = Math.min(4, Math.max(2, asNumber(data.columns, 3)))

  return (
    <div className={`grid grid-cols-2 gap-3 sm:grid-cols-${columns}`} data-block="gallery">
      {images.map((image, index) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={index}
          src={image.url}
          alt={image.alt}
          loading="lazy"
          className="h-40 w-full rounded-xl border border-slate-100 object-cover"
        />
      ))}
    </div>
  )
}
function CtaBlock({ data, countryCode }: BlockProps) {
  const label = asString(data.label).trim()
  if (!label) return null
  const href = resolveHref(asString(data.href), countryCode)
  const variant = asString(data.variant)
  const className =
    variant === "secondary"
      ? "inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-6 py-3 text-sm font-bold text-slate-800 transition hover:border-orange-300 hover:text-orange-600"
      : "inline-flex items-center gap-2 rounded-2xl bg-orange-500 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-orange-500/20 transition hover:bg-orange-600"

  return (
    <div data-block="cta">
      <a
        href={href}
        className={className}
        {...(data.newTab === true
          ? { target: "_blank", rel: "noopener noreferrer" }
          : {})}
      >
        {label}
      </a>
    </div>
  )
}

function DividerBlock({ variant }: BlockProps) {
  const className =
    variant === "compact" ? "my-1 border-slate-200" : "border-slate-200"
  return <hr className={className} data-block="divider" />
}

function SpacerBlock({ data, variant }: BlockProps) {
  // Page variant keeps the historical `height`-driven behaviour untouched.
  // Product descriptions map the schema's `size` (sm|md) to small heights so
  // the spacing stays proportional inside a half-column card.
  if (variant === "compact") return null
  let height = Math.min(200, Math.max(8, asNumber(data.height, 40)))
  if (variant !== "page") {
    height =
      asString(data.size) === "sm" ? 16
        : asString(data.size) === "md" ? 40
        : 24
  }
  return <div style={{ height }} aria-hidden="true" data-block="spacer" />
}

/**
 * The ONLY block that carries raw HTML — rendered inside a sandboxed iframe so
 * it is fully isolated from the storefront DOM. NEVER allowed in a product
 * field (product variants filter it before this component is reached).
 */
function CustomHtmlBlock({ data }: BlockProps) {
  const html = asString(data.html)
  if (!html.trim()) return null
  const height = Math.min(1200, Math.max(80, asNumber(data.height, 320)))
  const title = asString(data.title) || "محتوای سفارشی"

  return (
    <div data-block="custom_html">
      <iframe
        title={title}
        srcDoc={html.slice(0, 20000)}
        sandbox="allow-scripts allow-forms allow-modals allow-popups allow-downloads"
        referrerPolicy="no-referrer"
        loading="lazy"
        style={{ height }}
        className="w-full rounded-2xl border border-slate-200 bg-white"
      />
    </div>
  )
}
/** G36 — whitelisted lucide icons for `feature_list` (mirrors LUCIDE_ICON_NAMES). */
const FEATURE_ICONS: Readonly<Record<string, LucideIcon>> = {
  truck: Truck,
  "shield-check": ShieldCheck,
  "badge-check": BadgeCheck,
  headphones: Headphones,
  "refresh-cw": RefreshCw,
  "credit-card": CreditCard,
  sparkles: Sparkles,
  zap: Zap,
  heart: Heart,
  star: Star,
  home: Home,
  wrench: Wrench,
  layers: Layers,
  "trending-up": TrendingUp,
  gift: Gift,
  wallet: Wallet,
  users: Users,
  settings: Settings,
  package: Package,
  "shopping-cart": ShoppingCart,
  "thumbs-up": ThumbsUp,
  "book-open": BookOpen,
  clock: Clock,
  "map-pin": MapPin,
}
const DEFAULT_FEATURE_ICON: LucideIcon = Star

/** Callout tones → Tailwind classes (closed enum, styled exclusively here). */
const CALLOUT_TONES: Readonly<Record<string, { box: string; badge: string; Icon: LucideIcon }>> = {
  info: {
    box: "rounded-xl border border-indigo-200 bg-indigo-50/40",
    badge: "flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-indigo-600",
    Icon: Info,
  },
  success: {
    box: "rounded-xl border border-emerald-200 bg-emerald-50/40",
    badge: "flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-600",
    Icon: CheckCircle2,
  },
  warning: {
    box: "rounded-xl border border-amber-200 bg-amber-50/40",
    badge: "flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-600",
    Icon: AlertTriangle,
  },
  danger: {
    box: "rounded-xl border border-rose-200 bg-rose-50/40",
    badge: "flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600",
    Icon: XCircle,
  },
}
const DEFAULT_CALLOUT_TONE = "info"

function CalloutBlock({ data, variant }: BlockProps) {
  const tone = asString(data.tone) || DEFAULT_CALLOUT_TONE
  const style = CALLOUT_TONES[tone] ?? CALLOUT_TONES[DEFAULT_CALLOUT_TONE]
  const title = asString(data.title).trim()
  const text = asString(data.text).trim()
  const showIcon = data.showIcon !== false
  if (!title && !text) return null

  const titleClass =
    variant === "compact"
      ? "text-[11px] font-bold text-slate-800 break-words"
      : "text-xs font-bold text-slate-800 break-words"
  const textClass =
    variant === "compact"
      ? "text-[11px] leading-5 text-slate-600 break-words"
      : "text-xs leading-6 text-slate-600 break-words"

  return (
    <div className={style.box} data-block="callout">
      <div className="flex w-full items-start gap-2 p-2.5">
        {showIcon ? (
          <span className={style.badge}>
            <style.Icon className="h-3.5 w-3.5" />
          </span>
        ) : null}
        <div className="min-w-0 flex-1">
          {title ? <p className={titleClass}>{title}</p> : null}
          {text ? <p className={textClass}>{text}</p> : null}
        </div>
      </div>
    </div>
  )
}

function FeatureListBlock({ data, variant }: BlockProps) {
  const items = Array.isArray(data.items)
    ? data.items.filter((it): it is Record<string, unknown> => !!it && typeof it === "object")
    : []
  if (items.length === 0) return null
  const perRow = variant === "compact" ? 1 : data.perRow === 1 ? 1 : 2
  const gridClass = perRow === 1 ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2"
  const labelClass =
    variant === "compact"
      ? "text-[11px] font-bold text-slate-800 break-words"
      : "text-xs font-bold text-slate-800 break-words"
  const textClass =
    variant === "compact"
      ? "text-[11px] leading-5 text-gray-500 break-words"
      : "text-[11px] leading-5 text-slate-500 break-words"

  return (
    <div className={`grid ${gridClass} gap-2`} data-block="feature_list">
      {items.map((item, index) => {
        const name = asString(item.icon)
        const Icon = FEATURE_ICONS[name] ?? DEFAULT_FEATURE_ICON
        const label = asString(item.label).trim()
        const text = asString(item.text).trim()
        return (
          <div key={index} className="flex items-start gap-2 rounded-lg bg-slate-50 px-2 py-2 min-w-0">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-orange-50 text-orange-500">
              <Icon className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0 flex-1">
              {label ? <p className={labelClass}>{label}</p> : null}
              {text ? <p className={textClass}>{text}</p> : null}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function ImageTextBlock({ data }: BlockProps) {
  const image =
    data.image && typeof data.image === "object"
      ? (data.image as Record<string, unknown>)
      : null
  const url = image ? asString(image.url).trim() : ""
  const text = asString(data.text).trim()
  if (!url && !text) return null
  const reverse = data.reverse === true

  return (
    <div className="grid items-center gap-4 md:grid-cols-2" data-block="image_text">
      <div className={`min-w-0 w-full ${reverse ? "md:order-2" : ""}`}>
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={url}
            alt={image ? asString(image.alt) : ""}
            loading="lazy"
            className="h-auto w-full rounded-xl border border-slate-100 object-cover"
          />
        ) : null}
      </div>
      <div className={`min-w-0 w-full ${reverse ? "md:order-1" : ""}`}>
        {text ? (
          <p className="break-words whitespace-pre-line text-xs leading-7 text-slate-600 md:text-[13px]">
            {text}
          </p>
        ) : null}
      </div>
    </div>
  )
}
/**
 * One block → JSX. `variant` picks the styling; the product variants ALSO
 * hard-block `custom_html` / `react_component` here (defence in depth — the
 * caller-side filter already removed them).
 */
function renderBlock(
  block: CmsPageBlock,
  index: number,
  countryCode: string,
  variant: ContentBlocksVariant
): ReactNode {
  if (!block || typeof block !== "object") return null
  if (
    variant !== "page" &&
    (block.type === "custom_html" || block.type === "react_component")
  ) {
    return null
  }
  const data =
    block.data && typeof block.data === "object"
      ? block.data
      : ({} as Record<string, unknown>)
  const key = typeof block.id === "string" && block.id ? block.id : `block-${index}`

  switch (block.type) {
    case "heading":
      return <HeadingBlock key={key} data={data} variant={variant} countryCode={countryCode} />
    case "rich_text":
      return <RichTextBlock key={key} data={data} variant={variant} countryCode={countryCode} />
    case "image":
      return <ImageBlock key={key} data={data} variant={variant} countryCode={countryCode} />
    case "gallery":
      return <GalleryBlock key={key} data={data} variant={variant} countryCode={countryCode} />
    case "cta":
    case "button":
      return <CtaBlock key={key} data={data} variant={variant} countryCode={countryCode} />
    case "callout":
      return <CalloutBlock key={key} data={data} variant={variant} countryCode={countryCode} />
    case "feature_list":
      return <FeatureListBlock key={key} data={data} variant={variant} countryCode={countryCode} />
    case "image_text":
      return <ImageTextBlock key={key} data={data} variant={variant} countryCode={countryCode} />
    case "divider":
      return <DividerBlock key={key} data={data} variant={variant} countryCode={countryCode} />
    case "spacer":
      return <SpacerBlock key={key} data={data} variant={variant} countryCode={countryCode} />
    case "custom_html":
      return <CustomHtmlBlock key={key} data={data} variant={variant} countryCode={countryCode} />
    case "react_component":
      // Gate 3A / G3 — admin-authored TSX compiled at save time by the
      // backend; rendered as a real React component (no iframe) with the
      // block's own Tailwind CSS injected once via styleTags above.
      return (
        <ReactComponentBlock
          key={key}
          blockId={key}
          compiledJs={asString(data.compiled_js)}
          countryCode={countryCode}
        />
      )
    default:
      // Unknown block type — skip safely (never throw, never render).
      return null
  }
}

/**
 * Page layout — byte-for-byte the historical PageBlockRenderer:
 *  - no react_component → one `content-container py-12 sm:py-16` wrapper of a
 *    `mx-auto max-w-3xl flex flex-col gap-6` column;
 *  - react_component present → ordinary blocks stay in the same column inside
 *    consecutive runs; each react_component escapes the chrome (full-bleed when
 *    its padding option is "none"), exactly as before.
 */
function renderPageBody(blocks: CmsPageBlock[], countryCode: string): ReactNode {
  // Gate 3A / G3 — react_component CSS is deduped AT PAGE LEVEL (server
  // component): identical `compiled_css` across any number of blocks injects
  // exactly ONE <style>. Hashing here — not in the client component via module
  // state — keeps SSR deterministic (module state would leak across requests).
  const blockStyles = new Map<string, string>()
  for (const block of blocks) {
    if (!block || typeof block !== "object" || block.type !== "react_component") continue
    const data =
      block.data && typeof block.data === "object"
        ? block.data
        : ({} as Record<string, unknown>)
    const css = typeof data.compiled_css === "string" ? data.compiled_css : ""
    if (css) blockStyles.set(cssHash(css), css)
  }

  const styleTags = Array.from(blockStyles.entries()).map(([hash, css]) => (
    <style
      key={`block-css-${hash}`}
      data-block-css={hash}
      dangerouslySetInnerHTML={{ __html: scopeBlockCss(css) }}
    />
  ))

  const hasReactBlock = blocks.some(
    (b) => b && typeof b === "object" && b.type === "react_component"
  )

  if (!hasReactBlock) {
    return (
      <div className="content-container py-12 sm:py-16">
        <div className="mx-auto flex max-w-3xl flex-col gap-6">
          {styleTags}
          {blocks.map((block, index) => renderBlock(block, index, countryCode, "page"))}
        </div>
      </div>
    )
  }

  const CMS_PADDING_CLASS = "content-container py-12 sm:py-16"

  const nodes: ReactNode[] = []
  let bucket: ReactNode[] = []
  const flush = (key: string) => {
    if (bucket.length === 0) return
    nodes.push(
      <div key={key} className={CMS_PADDING_CLASS}>
        <div className="mx-auto flex max-w-3xl flex-col gap-6">{bucket}</div>
      </div>
    )
    bucket = []
  }

  blocks.forEach((block, index) => {
    const isReact =
      !!block && typeof block === "object" && block.type === "react_component"
    const node = renderBlock(block, index, countryCode, "page")
    if (!isReact) {
      bucket.push(node)
      return
    }
    flush(`group-${index}`)
    if (block.padding === "none") {
      nodes.push(node)
    } else {
      nodes.push(
        <div key={`react-pad-${index}`} className={CMS_PADDING_CLASS}>
          {node}
        </div>
      )
    }
  })
  flush("group-end")

  return (
    <>
      {styleTags}
      {nodes}
    </>
  )
}
/** Product bodies — confined, anti-overflow, variant-styled. */
function renderProductBody(
  blocks: CmsPageBlock[],
  variant: Exclude<ContentBlocksVariant, "page">,
  countryCode: string
): ReactNode {
  const wrapperClass =
    variant === "compact"
      ? "w-full max-w-full space-y-1.5 overflow-hidden break-words text-[11px] leading-6"
      : "w-full min-w-0 space-y-3 overflow-hidden break-words"
  return (
    <div className={wrapperClass} data-content-variant={variant}>
      {blocks.map((block, index) => renderBlock(block, index, countryCode, variant))}
    </div>
  )
}

/**
 * The single storefront entry point for structured content blocks.
 *
 * `allow` is the caller-provided whitelist (product allowlists from
 * @atico/content-core). `variant="page"` ignores it entirely (CMS pages keep
 * the full vocabulary); product variants combine it with the hard red line
 * (custom_html / react_component always dropped).
 */
export function ContentBlocks({
  blocks,
  variant = "page",
  allow = null,
  countryCode = "",
}: {
  blocks: CmsPageBlock[]
  variant?: ContentBlocksVariant
  allow?: readonly string[] | null
  countryCode?: string
}) {
  if (!Array.isArray(blocks) || blocks.length === 0) return null

  if (variant === "page") {
    return renderPageBody(blocks, countryCode)
  }

  const filtered = blocks.filter((b) => {
    if (!b || typeof b !== "object") return false
    const t = b.type
    if (t === "custom_html" || t === "react_component") return false
    return !allow || allow.includes(t)
  })
  if (filtered.length === 0) return null

  return renderProductBody(filtered, variant, countryCode)
}

/** FNV-1a 32-bit — stable content hash used to dedupe identical block CSS.
 *  `>>> 0` keeps the result UNSIGNED: without it `toString(16)` can return a
 *  negative string like "-7771b428" (valid as a Map key, but an ugly/ambiguous
 *  attribute value and a trap for anything parsing it as hex). */
export function cssHash(input: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = (hash * 0x01000193) & 0xffffffff
  }
  return (hash >>> 0).toString(16).padStart(8, "0")
}

/**
 * Gate 3A / G11 — scope the injected block CSS so it can NEVER leak onto the page.
 * `compiled_css` is a raw Tailwind UTILITY sheet scoped to
 * `[data-block="react_component"]` (rationale in the original PageBlockRenderer).
 * @media / @supports are recursed; @keyframes / @font-face / @import are copied
 * verbatim; selector lists are parsed, not naively split.
 */
export function scopeBlockCss(css: string): string {
  const SCOPE = '[data-block="react_component"]'
  const out: string[] = []
  const n = css.length
  let i = 0

  const skipWs = () => {
    while (i < n && (css[i] === " " || css[i] === "\n" || css[i] === "\t" || css[i] === "\r")) i++
  }

  const closeBrace = (openIdx: number): number => {
    let depth = 1
    let j = openIdx + 1
    let inStr: string | null = null
    while (j < n) {
      const c = css[j]
      if (inStr) {
        if (c === "\\") { j += 2; continue }
        if (c === inStr) inStr = null
        j++
        continue
      }
      if (c === '"' || c === "'") { inStr = c; j++; continue }
      if (c === "\\") { j += 2; continue }
      if (c === "{") depth++
      else if (c === "}") { depth--; if (depth === 0) return j }
      j++
    }
    return -1
  }

  const splitSel = (raw: string): string[] => {
    const parts: string[] = []
    let start = 0
    let depth = 0
    let inStr: string | null = null
    for (let k = 0; k < raw.length; k++) {
      const c = raw[k]
      if (inStr) {
        if (c === "\\") { k++; continue }
        if (c === inStr) inStr = null
        continue
      }
      if (c === '"' || c === "'") { inStr = c; continue }
      if (c === "\\") { k++; continue }
      if (c === "(" || c === "[") depth++
      else if (c === ")" || c === "]") depth--
      else if (c === "," && depth === 0) { parts.push(raw.slice(start, k)); start = k + 1 }
    }
    parts.push(raw.slice(start))
    return parts.map((s) => s.trim()).filter(Boolean)
  }

  const scanPrelude = (from: number): { end: number; isBlock: boolean } => {
    let t = from
    let depth = 0
    let inStr: string | null = null
    while (t < n) {
      const c = css[t]
      if (inStr) {
        if (c === "\\") { t += 2; continue }
        if (c === inStr) inStr = null
        t++
        continue
      }
      if (c === '"' || c === "'") { inStr = c; t++; continue }
      if (c === "\\") { t += 2; continue }
      if (c === "(") depth++
      else if (c === ")") depth--
      else if (c === "{" && depth === 0) return { end: t, isBlock: true }
      else if (c === ";" && depth === 0) return { end: t, isBlock: false }
      t++
    }
    return { end: -1, isBlock: false }
  }

  while (i < n) {
    skipWs()
    if (i >= n) break

    if (css[i] === "@") {
      let j = i + 1
      while (j < n && /[A-Za-z0-9-]/.test(css[j])) j++
      const name = css.slice(i + 1, j)
      const { end, isBlock } = scanPrelude(j)
      if (end < 0) { out.push(css.slice(i)); break }

      if ((name === "media" || name === "supports") && isBlock) {
        const close = closeBrace(end)
        if (close < 0) { out.push(css.slice(i)); break }
        out.push(css.slice(i, end).trim() + "{" + scopeBlockCss(css.slice(end + 1, close)) + "}")
        i = close + 1
        continue
      }

      if (isBlock) {
        const close = closeBrace(end)
        if (close < 0) { out.push(css.slice(i)); break }
        out.push(css.slice(i, close + 1))
        i = close + 1
      } else {
        out.push(css.slice(i, end + 1))
        i = end + 1
      }
      continue
    }

    const open = css.indexOf("{", i)
    if (open < 0) { out.push(css.slice(i)); break }
    const close = closeBrace(open)
    if (close < 0) { out.push(css.slice(i)); break }
    const scoped = splitSel(css.slice(i, open))
      .map((s) => `${SCOPE} ${s}`)
      .join(", ")
    out.push(`${scoped} {${css.slice(open + 1, close)}}`)
    i = close + 1
  }
  return out.join("")
}

export default ContentBlocks
