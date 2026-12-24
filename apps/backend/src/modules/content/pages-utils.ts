/**
 * Pages — shared backend helpers (slug parity, validation, reserved slugs).
 *
 * SLUG PARITY (non-negotiable for this module):
 * The admin UI previews the auto-slug with `generateSlug()` from
 * apps/admin/src/lib/slug-helper.ts. To guarantee the backend-stored slug
 * NEVER diverges from what the admin shows, this module mirrors that exact
 * algorithm (normalizeFa + PHRASE_DICT + FA_TO_LATIN transliteration +
 * kebab-case). We deliberately did NOT reuse the generic `slugify()` from
 * apps/admin/src/lib/utils.ts because it drops Persian characters entirely
 * (a Persian title would yield an empty/meaningless slug); slug-helper.ts's
 * transliteration is the purpose-built one the product already relies on.
 *
 * The phrase dictionary is small and product-attribute-specific, but it is
 * kept here verbatim so a title like «حداکثر دور خشک‌کن» resolves to the
 * same slug in the editor preview and in the DB. Admin always sends the
 * pre-generated slug; this backend copy is the fallback + validation layer.
 */

import { PAGE_BLOCK_TYPES, getPageBlockSchema } from "@atico/content-core"

// ── normalizeFa — exact mirror of apps/admin/src/lib/slug-helper.ts ───────
export function normalizeFa(value: string): string {
  return value
    // عربی → فارسی
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/ة/g, "ه")
    .replace(/أ|إ|آ/g, "ا")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ی")
    // حذف اعراب و تشدید
    .replace(/[\u064B-\u0652]/g, "")
    // ارقام فارسی و عربی → لاتین
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    // حذف نیم‌فاصله و فاصله‌ی مجازی
    .replace(/[\u200C\u200F]/g, "")
    .replace(/\s+/g, " ")
    .trim()
}

function squashed(text: string): string {
  return text.replace(/[\s\u200C\u200F]/g, "")
}

/** Exact mirror of apps/admin/src/lib/slug-helper.ts's PHRASE_DICT. */
const PHRASE_DICT: Record<string, string> = {
  "حداکثر دور خشک‌کن": "spin-speed",
  "دور خشک‌کن": "spin-speed",
  "جنس درام": "drum-material",
  "کشور برند": "brand-country",
}

function findPhraseSlug(normalized: string): string | null {
  const keys = Object.keys(PHRASE_DICT).sort((a, b) => b.length - a.length)
  for (const key of keys) {
    const normKey = normalizeFa(key)
    if (normKey === normalized || squashed(normKey) === squashed(normalized)) {
      return PHRASE_DICT[key]
    }
  }
  return null
}

/** Exact mirror of apps/admin/src/lib/slug-helper.ts's FA_TO_LATIN. */
const FA_TO_LATIN: Record<string, string> = {
  ا: "a",
  ب: "b",
  پ: "p",
  ت: "t",
  ث: "s",
  ج: "j",
  چ: "ch",
  ح: "h",
  خ: "kh",
  د: "d",
  ذ: "z",
  ر: "r",
  ز: "z",
  ژ: "zh",
  س: "s",
  ش: "sh",
  ص: "s",
  ض: "z",
  ط: "t",
  ظ: "z",
  ع: "a",
  غ: "gh",
  ف: "f",
  ق: "gh",
  ک: "k",
  گ: "g",
  ل: "l",
  م: "m",
  ن: "n",
  و: "v",
  ه: "h",
  ی: "y",
}

function transliterate(value: string): string {
  let out = ""
  for (const ch of value) {
    if (/[a-zA-Z0-9]/.test(ch)) {
      out += ch.toLowerCase()
      continue
    }
    out += FA_TO_LATIN[ch] || ""
  }
  return out
}

/**
 * Backend-side slug generator — byte-identical output to
 * `generateSlug()` in apps/admin/src/lib/slug-helper.ts (minus the
 * admin's empty fallback handling; we fall back to "page" here).
 */
export function slugifyTitle(input: string): string {
  const normalized = normalizeFa(input)
  if (!normalized) return "page"

  const phrase = findPhraseSlug(normalized)
  if (phrase) return phrase

  const result = transliterate(normalized)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")

  return result || "page"
}

/** URL-safe kebab-case slug (the only format we store). */
export function isValidSlug(value: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)
}

/**
 * Slugs that can never be used for a managed page because they collide with
 * static/dynamic storefront route segments (reserved by Next.js router
 * precedence) or app surfaces. Mirrors the storefront route tree:
 *   categories, products, store, collections, cart, order, account,
 *   checkout, login, api, admin, content, main, home (homepage).
 *
 * NOTE (Phase 3): `faq`, `rules` and `blog` are deliberately NOT reserved any
 * more — they are CMS-owned pages now. The static faq/rules template routes
 * were deleted in the same change (their content was ported into content_page
 * rows at the same slugs), and /blog never had a route. Next.js still gives a
 * real route precedence over the CMS catch-all, so if a static /blog or /faq
 * route is ever added it wins automatically — no change needed here.
 */
export const RESERVED_SLUGS: ReadonlySet<string> = new Set([
  "store",
  "cart",
  "collections",
  "categories",
  "products",
  "account",
  "order",
  "checkout",
  "login",
  "api",
  "admin",
  "content",
  "main",
  "home",
])

export function isReservedSlug(slug: string): boolean {
  return RESERVED_SLUGS.has(slug)
}

/** Allowed page statuses (draft | published | unpublished). */
export const PAGE_STATUSES: readonly string[] = ["draft", "published", "unpublished"]

export function isValidPageStatus(status: unknown): status is string {
  return typeof status === "string" && PAGE_STATUSES.includes(status)
}

// ─── Serialization / validation helpers for the Pages API routes ────────────

/**
 * API view of a page row (snake_case, matching the rest of the Medusa admin
 * API). draft/published bodies are normalized to arrays so clients get a
 * stable shape; booleans fall back to true (DB default).
 */
export function serializePage(row: any): Record<string, unknown> {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    status: row.status || "draft",
    draft_data:
      Array.isArray(row.draft_data) ? row.draft_data : row.draft_data || [],
    published_data:
      Array.isArray(row.published_data)
        ? row.published_data
        : row.published_data || null,
    show_header: row.show_header ?? true,
    show_footer: row.show_footer ?? true,
    seo: row.seo || null,
    published_at: row.published_at || null,
    created_by: row.created_by || null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }
}

/**
 * Legacy enum spellings older rows may still carry, mapped to the approved
 * logical values. The store is RTL, so a legacy "right" IS "start" and a legacy
 * "left" IS "end": meaning is preserved exactly, only the spelling is upgraded
 * on save so stored data converges on the single approved enum.
 *
 * Whitelist-first: any type or enum value NOT known here is still rejected with
 * a clear Persian error. This table only rescues the specific spellings we know
 * we shipped earlier (measured: 26 of 136 existing blocks carried align:"right").
 */
const LEGACY_ENUM_ALIASES: Record<string, Record<string, string>> = {
  align: { right: "start", left: "end" },
}

/** Upgrade known legacy spellings in-place-safe fashion (returns a new object). */
function upgradeLegacyBlock(raw: Record<string, unknown>): Record<string, unknown> {
  const apply = (target: Record<string, unknown>): Record<string, unknown> => {
    for (const [field, map] of Object.entries(LEGACY_ENUM_ALIASES)) {
      const value = target[field]
      if (typeof value === "string" && map[value]) target[field] = map[value]
    }
    return target
  }

  const block = apply({ ...raw })
  const data = block.data
  if (data && typeof data === "object" && !Array.isArray(data)) {
    block.data = apply({ ...(data as Record<string, unknown>) })
  }
  return block
}

type LooseIssue = {
  code?: string
  path?: Array<string | number>
  message?: string
  values?: unknown[]
  expected?: string
  minimum?: number
  maximum?: number
}

/**
 * Save-time validation of a page body — a JSON array of TYPED blocks.
 *
 * This is the security boundary: we only ever store STRUCTURED DATA conforming
 * to the shared whitelist in @atico/content-core. No raw code, no free-form CSS
 * or class strings, no arbitrary HTML outside the sandboxed custom_html block.
 *
 * Behaviour:
 *  - unknown block type            → rejected (Persian error, allowed types listed)
 *  - known type, invalid enum value → rejected (Persian error, allowed values listed)
 *  - known type, missing optional   → filled with schema defaults
 *  - legacy enum spelling (align "right"/"left") → upgraded, not rejected
 *  - unknown extra fields           → stripped by the schema (whitelist)
 *
 * Returns the NORMALIZED array (defaults applied) ready for storage. The READ
 * path stays deliberately lenient (see normalizePageBlocks) so existing rows
 * always keep rendering even if they predate a schema change.
 */
/** Persian labels for schema field paths — errors talk to editors, not devs. */
const FIELD_LABELS: Record<string, string> = {
  align: "چینش",
  background: "پس‌زمینه",
  padding: "فاصله داخلی",
  width: "عرض بلاک",
  motion: "انیمیشن",
  text: "متن",
  level: "سطح عنوان",
  url: "آدرس تصویر",
  alt: "متن جایگزین",
  caption: "توضیحات",
  widthPreset: "عرض تصویر",
  rounded: "گوشه‌های گرد",
  items: "آیتم‌ها",
  columns: "تعداد ستون",
  lightbox: "نمایش بزرگ‌نمایی",
  host: "سرویس ویدیو",
  videoId: "شناسه ویدیو",
  title: "عنوان",
  subtitle: "زیرعنوان",
  variant: "حالت نمایش",
  gradient: "گرادیان",
  image: "تصویر",
  cta: "دکمه",
  media: "آیکن یا تصویر",
  href: "پیوند",
  label: "برچسب",
  number: "عدد",
  value: "مقدار",
  tone: "لحن",
  style: "سبک",
  spacing: "فاصله",
  size: "اندازه",
  question: "پرسش",
  answer: "پاسخ",
  count: "تعداد",
  headers: "سرستونها",
  rows: "سطرها",
  quote: "نقل‌قول",
  attribution: "گوینده",
  language: "زبان",
  code: "کد",
  html: "کد HTML",
  height: "ارتفاع",
  kind: "نوع رسانه",
  name: "نام آیکن",
  newTab: "باز شدن در تب جدید",
}

/** Turn one zod issue into a precise, human Persian sentence. */
function describeIssue(issue: LooseIssue, index: number, type: string): string {
  const parts = (issue.path || []).filter((p) => p !== "data")
  const field =
    parts.length === 0
      ? "بلاک"
      : parts
          .map((p) =>
            typeof p === "number" ? `#${p + 1}` : FIELD_LABELS[p] || String(p)
          )
          .join(" → ")
  const head = `بلاک ${index + 1} (${type}) — «${field}»`

  if (issue.code === "invalid_value" && Array.isArray(issue.values)) {
    return `${head}: مقدار نامعتبر است. مقادیر مجاز: ${issue.values.join("، ")}`
  }
  if (issue.code === "invalid_type") {
    return `${head}: نوع مقدار نادرست است (انتظار: ${issue.expected || "نامشخص"}).`
  }
  if (issue.code === "too_small") {
    return `${head}: مقدار کمتر از حد مجاز است (حداقل ${issue.minimum}).`
  }
  if (issue.code === "too_big") {
    return `${head}: مقدار بیشتر از حد مجاز است (حداکثر ${issue.maximum}).`
  }
  return `${head}: ${issue.message || "مقدار نامعتبر است."}`
}

export function assertDraftBlocks(input: unknown): Array<Record<string, unknown>> {
  if (input === null || input === undefined) return []
  if (!Array.isArray(input)) {
    throw new Error("محتوای برگه باید یک آرایه از بلاک‌های ساخت‌یافته باشد.")
  }
  const allowed = (PAGE_BLOCK_TYPES as readonly string[]).join("، ")

  return input.map((raw, i) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      throw new Error(`بلاک ${i + 1} نامعتبر است: هر بلاک باید یک شیء باشد.`)
    }
    const block = raw as Record<string, unknown>
    const type = block.type
    if (typeof type !== "string" || !type) {
      throw new Error(`بلاک ${i + 1}: نوع بلاک مشخص نیست.`)
    }
    if (!(PAGE_BLOCK_TYPES as readonly string[]).includes(type)) {
      throw new Error(
        `بلاک ${i + 1}: نوع «${type}» مجاز نیست. انواع مجاز: ${allowed}`
      )
    }

    const candidate = upgradeLegacyBlock(block)
    if (!candidate.id || typeof candidate.id !== "string") {
      candidate.id = `b${i + 1}`
    }

    const schema = getPageBlockSchema(type)
    if (!schema) {
      throw new Error(`بلاک ${i + 1}: نوع «${type}» مجاز نیست.`)
    }

    const parsed = schema.safeParse(candidate)
    if (!parsed.success) {
      const issues = (parsed.error.issues || []) as LooseIssue[]
      throw new Error(
        issues.slice(0, 3).map((iss) => describeIssue(iss, i, type)).join(" | ")
      )
    }

    return parsed.data as Record<string, unknown>
  })
}

/** Only the known SEO keys survive — everything else is dropped on write. */
const SEO_KEYS = [
  "metaTitle",
  "metaDescription",
  "ogTitle",
  "ogDescription",
  "ogImage",
  "canonicalUrl",
  "noIndex",
  "jsonLdSchemaType",
]

export function sanitizeSeo(input: unknown): Record<string, unknown> | null {
  if (input === null || input === undefined) return null
  if (typeof input !== "object" || Array.isArray(input)) return null

  const out: Record<string, unknown> = {}
  for (const key of SEO_KEYS) {
    const value = (input as any)[key]
    if (value === undefined) continue
    if (typeof value === "string") {
      const trimmed = value.trim()
      if (trimmed) out[key] = trimmed.slice(0, 600)
    } else if (typeof value === "boolean") {
      out[key] = value
    }
  }
  return Object.keys(out).length > 0 ? out : null
}

/** Detect a Postgres unique-constraint violation (slug collision). */
export function isUniqueViolation(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err)
  return /duplicate key|23505|IDX_page_slug_uq/i.test(msg)
}