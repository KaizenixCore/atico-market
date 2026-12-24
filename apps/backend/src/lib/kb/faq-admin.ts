import { createHash } from "crypto"

export const KB_MODULE = "kb"
export const FAQ_CATEGORIES = ["skin", "hair", "usage", "shipping", "return", "payment", "general"]

export function normalizeText(s: string): string {
  return String(s ?? "")
    .replace(/ي/g, "ی").replace(/ك/g, "ک")
    .replace(/\u200c/g, " ")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
}

export function toFaqDto(d: any) {
  return {
    id: d.id,
    question: d.title ?? "",
    answer: d.body ?? "",
    active: d.status === "published",
    sort_order: Number(d.metadata?.sort_order ?? 0),
    category: d.metadata?.category ?? "general",
    created_at: d.created_at,
    updated_at: d.updated_at,
  }
}

export function buildFaqFields(
  question: string, answer: string, active: boolean,
  sortOrder: number, prevMetadata: Record<string, unknown> | null
) {
  const q = question.trim()
  const a = answer.trim()
  return {
    title: q,
    body: a,
    fa: [{ question: q, answer: a }],
    search_text: normalizeText(`${q} ${a}`),
    content_hash: createHash("sha256")
      .update(JSON.stringify({ q: normalizeText(q), a: normalizeText(a) }))
      .digest("hex"),
    status: active ? "published" : "draft",
    published_at: active ? new Date() : null,
    metadata: { ...(prevMetadata ?? {}), kind: "faq", sort_order: sortOrder },
  }
}

export function validateFaqBody(b: any, partial: boolean): string | null {
  for (const k of ["question", "answer"]) {
    if (b[k] === undefined) { if (!partial) return `${k} الزامی است`; continue }
    if (typeof b[k] !== "string" || !b[k].trim()) return `${k} نباید خالی باشد`
    if (b[k].length > 5000) return `${k} بیش از حد طولانی است`
  }
  if (b.active !== undefined && typeof b.active !== "boolean") return "active باید boolean باشد"
  if (b.sort_order !== undefined && !Number.isInteger(b.sort_order)) return "sort_order باید عدد صحیح باشد"
  if (b.category !== undefined && !FAQ_CATEGORIES.includes(b.category)) return "category نامعتبر است"
  return null
}

import { Pool } from "pg"

/**
 * K4 —DB pool used only by the KB admin service for bulk writes.
 * Uses the same raw-Pool convention as G49 customer bulk routes.
 */
const kbDbPool = new Pool({
  connectionString: process.env.DATABASE_URL || "",
  max: 2,
})

/**
 * Resolve which ids point to live manual KB documents.
 * Returns manual ids (safe to mutate) and skipped ids (product source or
 * missing). Enforced server-side — never trust the client's `source`.
 */
export async function resolveManualIds(
  ids: string[]
): Promise<{ manual: string[]; skipped: string[] }> {
  if (!ids.length) return { manual: [], skipped: [] }
  const res = await kbDbPool.query(
    `SELECT id, source FROM kb_document WHERE id = ANY($1::text[])`,
    [ids]
  )
  const sourceById = new Map(
    (res.rows ?? []).map((r: any) => [r.id, r.source])
  )
  const manual: string[] = []
  const skipped: string[] = []
  for (const id of ids) {
    const src = sourceById.get(id)
    if (src === "manual") manual.push(id)
    else skipped.push(id)
  }
  return { manual, skipped }
}

/**
 * Activate/deactivate many manual FAQs (status = published/draft).
 * Only source='manual' rows are touched; product rows are never affected.
 * Returns the number of rows actually updated.
 */
export async function bulkUpdateActive(
  ids: string[],
  isActive: boolean
): Promise<number> {
  if (!ids.length) return 0
  const status = isActive ? "published" : "draft"
  const res = await kbDbPool.query(
    `UPDATE kb_document
       SET status = $1, updated_at = now()
     WHERE id = ANY($2::text[]) AND source = 'manual'
     RETURNING id`,
    [status, ids]
  )
  return Number(res.rowCount ?? 0)
}

/**
 * Soft-delete many manual FAQs (deleted_at = now()).
 * Only source='manual' rows are touched; product rows are never affected.
 * Returns the number of rows actually deleted.
 */
export async function bulkDelete(ids: string[]): Promise<number> {
  if (!ids.length) return 0
  const res = await kbDbPool.query(
    `UPDATE kb_document
       SET deleted_at = now(), updated_at = now()
     WHERE id = ANY($1::text[]) AND source = 'manual' AND deleted_at IS NULL
     RETURNING id`,
    [ids]
  )
  return Number(res.rowCount ?? 0)
}
