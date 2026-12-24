/**
 * K1 — pure helpers for the knowledge base.
 *
 * Everything in this file is side-effect free and dependency free so it can be
 * unit tested without a database, a Medusa container or a module instance
 * (see src/lib/__tests__/kb-pure.unit.spec.ts).
 *
 * Mirrors the structure of src/lib/chat/pure.ts: the module service and the
 * future sync job import from here, never the other way round.
 */

/** A single FAQ entry. */
export interface KbFaEntry {
  question: string
  answer: string
}

/** The source kinds a knowledge document can come from. */
export type KbSource = "manual" | "product"

/** Editorial status of a knowledge document. */
export type KbStatus = "draft" | "published" | "archived"

/** Zero-width characters that must not break a hash. */
const ZERO_WIDTH = /[\u200B-\u200D\uFEFF]/g

/**
 * Normalize a Persian/Arabic string for hashing and searching:
 *   - Arabic yeh (ي U+064A) and Arabic kaf (ك U+0643) → Persian forms
 *     (ی U+06CC and ک U+06A9) so "کرم" and "كرم" hash identically.
 *   - Arabic/Persian digits → ASCII digits.
 *   - Remove zero-width characters.
 *   - Collapse all whitespace runs into a single space and trim.
 *
 * The returned value is the canonical form used for BOTH `content_hash` and
 * `search_text`, which guarantees that "the hash changed" and "the searchable
 * text changed" always agree.
 */
export function normalizeFa(input: string | null | undefined): string {
  if (input === null || input === undefined) {
    return ""
  }

  return String(input)
    .replace(ZERO_WIDTH, "")
    .replace(/ي/g, "ی") // ARABIC YEH -> FARSI YEH
    .replace(/ك/g, "ک") // ARABIC KAF -> KEHEH
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/\s+/g, " ")
    .trim()
}

/**
 * Normalize a list of strings: normalize each entry, drop the empties and
 * remove duplicates while preserving the original order.
 */
export function normalizeFaList(
  input: readonly string[] | null | undefined
): string[] {
  if (!input || !Array.isArray(input)) {
    return []
  }

  const seen = new Set<string>()
  const out: string[] = []

  for (const raw of input) {
    const value = normalizeFa(raw)
    if (!value || seen.has(value)) {
      continue
    }
    seen.add(value)
    out.push(value)
  }

  return out
}

/**
 * Normalize the FAQ payload. Accepts either an array of
 * `{ question, answer }` objects or a raw string (which is treated as one
 * entry with an empty question). Entries missing both fields are dropped.
 */
export function normalizeFaEntries(input: unknown): KbFaEntry[] {
  if (!input) {
    return []
  }

  if (typeof input === "string") {
    const answer = normalizeFa(input)
    return answer ? [{ question: "", answer }] : []
  }

  if (!Array.isArray(input)) {
    return []
  }

  const out: KbFaEntry[] = []

  for (const item of input) {
    if (!item || typeof item !== "object") {
      continue
    }

    const record = item as Record<string, unknown>
    const question = normalizeFa(record.question as string)
    const answer = normalizeFa(record.answer as string)

    if (!question && !answer) {
      continue
    }

    out.push({ question, answer })
  }

  return out
}

/**
 * Build the canonical `search_text` from every searchable field.
 *
 * Field order is fixed and meaningful: it makes the hash deterministic, so an
 * unchanged product always produces the same hash and is skipped by the sync.
 * Empty parts are dropped and the parts are joined with a single space.
 */
export function buildSearchText(parts: {
  title?: string | null
  body?: string | null
  brand?: string | null
  categories?: readonly string[] | null
  tags?: readonly string[] | null
  fa?: readonly KbFaEntry[] | null
  attributes?: Record<string, unknown> | null
}): string {
  const chunks: string[] = []

  const push = (value: string | null | undefined) => {
    const normalized = normalizeFa(value)
    if (normalized) {
      chunks.push(normalized)
    }
  }

  push(parts.title)
  push(parts.body)
  push(parts.brand)

  for (const category of normalizeFaList(parts.categories)) {
    push(category)
  }

  for (const tag of normalizeFaList(parts.tags)) {
    push(tag)
  }

  for (const entry of parts.fa ?? []) {
    push(entry.question)
    push(entry.answer)
  }

  if (parts.attributes) {
    for (const [key, value] of Object.entries(parts.attributes)) {
      const normalizedKey = normalizeFa(key)
      if (!normalizedKey) {
        continue
      }

      if (Array.isArray(value)) {
        for (const item of value) {
          const normalized = normalizeFa(item as string)
          if (normalized) {
            chunks.push(`${normalizedKey} ${normalized}`)
          }
        }
      } else {
        const normalized = normalizeFa(value as string)
        if (normalized) {
          chunks.push(`${normalizedKey} ${normalized}`)
        }
      }
    }
  }

  return chunks.join(" ").trim()
}

/**
 * Compute the content hash of a document payload.
 *
 * The hash covers the normalized `search_text` plus the source identity, so
 * that:
 *   - a product whose content did not change keeps its hash and is skipped;
 *   - two different products with the same text still get different hashes.
 *
 * The implementation uses the Web Crypto API (available in Node 18+ and in
 * the browser) instead of the `crypto` node module, so this file stays free
 * of platform-specific imports and remains directly unit testable.
 */
export async function computeContentHash(input: {
  source: KbSource | string
  sourceId?: string | null
  searchText: string
}): Promise<string> {
  const payload = [
    String(input.source ?? ""),
    String(input.sourceId ?? ""),
    normalizeFa(input.searchText),
  ].join("\u0000")

  const subtle =
    typeof globalThis.crypto !== "undefined"
      ? globalThis.crypto.subtle
      : undefined

  if (!subtle) {
    throw new Error(
      "Web Crypto API is not available — cannot compute content hash."
    )
  }

  const bytes = new TextEncoder().encode(payload)
  const digest = await subtle.digest("SHA-256", bytes)

  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
}
