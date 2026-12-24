/**
 * G29 §1 — pure, deterministic pagination helpers.
 *
 * Bug being fixed (G29 step 1, proven live on 6 pages / 41 products):
 * the old inline window builder in `DataTable.tsx` clamped each slot with
 * `Math.min(pageIndex - 2 + i, totalPages - 1)` and therefore emitted the
 * SAME page number several times near the end of the list
 * (page 6 rendered `۶ ۶ ۶ ۶ ۵ ۴` and React got duplicate keys).
 *
 * Everything here is pure so it can be unit-tested without a DOM
 * (see `__tests__/pagination.unit.test.ts`).
 */

/** One rendered slot of the pager. `page` is a 1-based page number. */
export type PageWindowItem =
  | { type: 'page'; page: number }
  | { type: 'gap'; key: 'gap-start' | 'gap-end' }

/**
 * Total number of pages, always derived from the SERVER total count —
 * never from the length of the currently loaded array.
 * Returns 0 when there is nothing to page through (pager renders nothing).
 */
export function getTotalPages(totalCount: number, pageSize: number): number {
  if (!Number.isFinite(totalCount) || totalCount <= 0) return 0
  const size = Number.isFinite(pageSize) && pageSize > 0 ? Math.floor(pageSize) : 1
  return Math.max(1, Math.ceil(totalCount / size))
}

/** Safe clamp: negative, NaN, float or past-the-end indexes never crash. */
export function clampPageIndex(pageIndex: number, pageCount: number): number {
  if (pageCount <= 0) return 0
  if (!Number.isFinite(pageIndex)) return 0
  const idx = Math.floor(pageIndex)
  if (idx < 0) return 0
  if (idx > pageCount - 1) return pageCount - 1
  return idx
}

/**
 * Fixed-size sliding window of page indexes (0-based).
 * Guarantees: no duplicates, ascending, contiguous, always contains
 * `pageIndex`, exactly `min(maxButtons, pageCount)` entries and every
 * entry inside `[0, pageCount - 1]`. Empty array when `pageCount <= 0`.
 */
export function getPageWindow(pageIndex: number, pageCount: number, maxButtons = 5): number[] {
  if (pageCount <= 0) return []
  const size = Math.min(maxButtons, pageCount)
  let start = pageIndex - Math.floor(size / 2)
  if (start < 0) start = 0
  if (start + size > pageCount) start = pageCount - size
  return Array.from({ length: size }, (_, i) => start + i)
}

/**
 * Pager slots ready to render: the sliding window plus «first page» and
 * «last page» anchors, with a single `…` wherever pages are skipped.
 *
 * Rules (deterministic, dedupe through a `Set`, then sorted):
 *  - pageCount <= 0                → [] (no pager at all)
 *  - pageCount <= maxButtons       → every page, no gaps
 *  - anchor 1    only when the gap to the window is ≥ 1 fully hidden page
 *    (so page 6 of 6 renders `۲ ۳ ۴ ۵ ۶`, not `۱ … ۵ ۶`)
 *  - anchor last only when the gap after the window is ≥ 1 hidden page
 *  - gap keys are stable: `gap-end` before the last-page anchor,
 *    `gap-start` for any gap inside/before the window
 */
export function buildPageItems(pageIndex: number, pageCount: number, maxButtons = 5): PageWindowItem[] {
  if (pageCount <= 0) return []
  const idx = clampPageIndex(pageIndex, pageCount)
  const window = getPageWindow(idx, pageCount, maxButtons)
  if (window.length === 0) return []

  const pages = new Set<number>(window.map((i) => i + 1))
  const firstWindowPage = window[0] + 1
  const lastWindowPage = window[window.length - 1] + 1
  if (firstWindowPage >= 3) pages.add(1)
  if (lastWindowPage <= pageCount - 2) pages.add(pageCount)

  const sorted = [...pages].sort((a, b) => a - b)
  const items: PageWindowItem[] = []
  sorted.forEach((page, i) => {
    if (i > 0 && page - sorted[i - 1] > 1) {
      items.push({ type: 'gap', key: page === pageCount ? 'gap-end' : 'gap-start' })
    }
    items.push({ type: 'page', page })
  })
  return items
}

/**
 * G29 §6 — parse a `?page=` query value into a safe 0-based index.
 * Persian digits are tolerated, anything invalid (negative, non-numeric,
 * beyond the end) clamps to a valid page instead of crashing.
 */
export function parsePageParam(raw: string | null | undefined, pageCount: number): number {
  if (raw == null || raw === '') return 0
  const ascii = String(raw).replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
  const n = Number.parseInt(ascii, 10)
  if (!Number.isFinite(n)) return 0
  return clampPageIndex(n - 1, pageCount <= 0 ? 1 : pageCount)
}

/** G29 §6 — 1-based page string for the URL (never 0, never NaN). */
export function toPageParam(pageIndex: number): string {
  return String(Math.max(0, Math.floor(pageIndex)) + 1)
}
