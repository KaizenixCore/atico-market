/**
 * G48 — article table of contents extracted from the SAME block array the body
 * renders, so anchors and headings stay in sync without touching ContentBlocks.
 *
 * Index rule (critical): every level-2/3 heading block consumes an index
 * (`toc-N`) in document order — even when its text is empty and it is omitted
 * from the visible list — because `TocAnchorSync` numbers the rendered
 * `h2/h3[data-block="heading"]` elements positionally on the client.
 */
export type TocItem = { id: string; text: string; level: 2 | 3 }

export function extractToc(blocks: Array<Record<string, unknown>> | null | undefined): TocItem[] {
  if (!Array.isArray(blocks)) return []
  const out: TocItem[] = []
  let n = 0

  for (const block of blocks) {
    if (!block || typeof block !== "object") continue
    if ((block as { type?: unknown }).type !== "heading") continue

    const data = (block as { data?: Record<string, unknown> }).data
    const level = Number(data?.level ?? 2)
    if (level !== 2 && level !== 3) continue

    n += 1
    const text = typeof data?.text === "string" ? data.text.trim() : ""
    if (!text) continue

    out.push({ id: `toc-${n}`, text, level: level as 2 | 3 })
  }

  return out
}