// ──────────────────────────────────────────────────────────────────────────
// URL contract adapter between the legacy listing keys (used by the current
// UI /ir/store + category pages) and the canonical E3 contract.
//
// query-params.ts stays untouched (project rule). This file is a thin, pure
// translation layer so old links keep working while the internal state is the
// canonical E3 shape.
//
// Mapping:
//   legacy  →  E3
//   sortBy  →  sort        (created_at ↔ newest; price_asc/price_desc unchanged)
//   page    →  page        (pass-through)
//   per_page→  per_page    (pass-through)
//   attrs   →  attrs       (pass-through, comma string)
//   in_stock/on_sale/q     (pass-through)
//   price_min/price_max → min_price/max_price   (rename only)
//   brand   →  brand[]     (single legacy value ↔ single-element E3 array)
// ──────────────────────────────────────────────────────────────────────────

export type E3Params = {
  page?: string
  per_page?: string
  sort?: string
  brand?: string[]
  attrs?: string
  min_price?: string
  max_price?: string
  in_stock?: string
  on_sale?: string
  q?: string
}

function read(
  input: URLSearchParams | Record<string, string>,
  key: string
): string | undefined {
  if (input instanceof URLSearchParams) {
    const v = input.get(key)
    return v === null ? undefined : v
  }
  const rec = input as Record<string, string>
  return rec[key] === undefined ? undefined : rec[key]
}

/** Forward: legacy keys → canonical E3 params. */
export function legacyToE3(input: URLSearchParams | Record<string, string>): E3Params {
  const v = (k: string) => read(input, k)
  const out: E3Params = {}

  if (v("page") !== undefined) out.page = v("page")
  if (v("per_page") !== undefined) out.per_page = v("per_page")
  if (v("attrs") !== undefined) out.attrs = v("attrs")
  if (v("in_stock") !== undefined) out.in_stock = v("in_stock")
  if (v("on_sale") !== undefined) out.on_sale = v("on_sale")
  if (v("q") !== undefined) out.q = v("q")

  // price rename (value untouched)
  if (v("price_min") !== undefined) out.min_price = v("price_min")
  if (v("price_max") !== undefined) out.max_price = v("price_max")

  // sort key+value: created_at ↔ newest; best_sellers/price_* pass through;
  // unknown/missing → newest (no crash)
  const s = v("sortBy")
  out.sort =
    s === "price_asc" || s === "price_desc" || s === "best_sellers" ? s : "newest"

  // brand: legacy single value → single-element E3 array (empty → [])
  const b = v("brand")
  out.brand = b ? [b] : []

  return out
}

/** Reverse: canonical E3 params → legacy keys (Record<string,string>). */
export function e3ToLegacy(e3: E3Params): Record<string, string> {
  const out: Record<string, string> = {}

  if (e3.page !== undefined) out.page = e3.page
  if (e3.per_page !== undefined) out.per_page = e3.per_page
  if (e3.attrs !== undefined) out.attrs = e3.attrs
  if (e3.in_stock !== undefined) out.in_stock = e3.in_stock
  if (e3.on_sale !== undefined) out.on_sale = e3.on_sale
  if (e3.q !== undefined) out.q = e3.q

  // price rename (value untouched)
  if (e3.min_price !== undefined) out.price_min = e3.min_price
  if (e3.max_price !== undefined) out.price_max = e3.max_price

  // sort key+value: newest ↔ created_at; best_sellers/price_* unchanged
  const s = e3.sort
  out.sortBy =
    s === "price_asc" || s === "price_desc" || s === "best_sellers" ? s : "created_at"

  // brand: take ONLY the first E3 element (never throw on extra items)
  out.brand = e3.brand && e3.brand.length > 0 ? e3.brand[0] : ""

  return out
}

/*
 * Mental tests for brand (per approved answer, behavior = single-select/radio):
 *   legacyToE3({ brand: "" })            → { brand: [] }
 *   legacyToE3({ brand: "سامسونگ" })      → { brand: ["سامسونگ"] }
 *   e3ToLegacy({ brand: ["سامسونگ","ال جی"] }) → { brand: "سامسونگ" }  // first only
 */
