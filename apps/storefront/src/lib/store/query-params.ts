// ──────────────────────────────────────────────────────────────────────────
// Shared URL query contract for listing pages (store / category / collection / brand)
//
// Single source of truth for reading (parse) and writing (serialize) the
// listing URL. Every listing page (store, category, collection, brand, …) uses
// this module so the URL stays bookmark/share-able, SSR re-hydrates state, and
// refresh preserves filters. Unknown keys are dropped (hard whitelist); invalid
// values fall back to defaults — never crash.
//
// Keys:
//   page      number                 default 1
//   per_page  12 | 24 | 48           default 12
//   sort      newest|price_asc|price_desc   default newest
//   brand     comma-separated, multi-value
//   attrs     comma-separated, multi-value (spec-value ids, same format the
//             /store/filtered-products endpoint accepts)
//   min_price / max_price  toman, number
//   in_stock / on_sale     bool
//   q         free-text search
//
// Pure, SSR-safe, no window/localStorage, no external deps.
// ──────────────────────────────────────────────────────────────────────────

export type SortOption = 'newest' | 'price_asc' | 'price_desc'
export type PerPageOption = 12 | 24 | 48

export interface StoreQuery {
  page: number
  per_page: PerPageOption
  sort: SortOption
  /** Multi-value (comma-separated in URL). The `attrs` field uses the same
   *  format the /store/filtered-products endpoint accepts: spec-value ids. */
  brand: string[]
  attrs: string[]
  min_price?: number
  max_price?: number
  in_stock: boolean
  on_sale: boolean
  q?: string
}

export const SORT_OPTIONS: SortOption[] = ['newest', 'price_asc', 'price_desc']
export const PER_PAGE_OPTIONS: PerPageOption[] = [12, 24, 48]

export const DEFAULT_QUERY: StoreQuery = {
  page: 1,
  per_page: 12,
  sort: 'newest',
  brand: [],
  attrs: [],
  in_stock: false,
  on_sale: false,
}

function splitCsv(raw: string | null): string[] {
  if (!raw) return []
  return raw
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean)
}

function tomanNumber(raw: string | null): number | undefined {
  if (raw === null || raw.trim() === '') return undefined
  const n = Number(raw)
  if (!Number.isFinite(n) || n < 0) return undefined
  return n
}

function parsePage(raw: string | null): number {
  if (raw === null || !/^\d+$/.test(raw.trim())) return 1
  return Math.max(1, parseInt(raw.trim(), 10))
}

function parsePerPage(raw: string | null): PerPageOption {
  if (raw === null) return 12
  const n = parseInt(raw.trim(), 10)
  return (PER_PAGE_OPTIONS as number[]).includes(n) ? (n as PerPageOption) : 12
}

function parseSort(raw: string | null): SortOption {
  return SORT_OPTIONS.includes(raw as SortOption) ? (raw as SortOption) : 'newest'
}

/**
 * Parse a URLSearchParams object into a fully-normalized StoreQuery.
 * Unknown keys are ignored; invalid values fall back to defaults.
 */
export function parse(sp: URLSearchParams): StoreQuery {
  return {
    page: parsePage(sp.get('page')),
    per_page: parsePerPage(sp.get('per_page')),
    sort: parseSort(sp.get('sort')),
    brand: splitCsv(sp.get('brand')),
    attrs: splitCsv(sp.get('attrs')),
    min_price: tomanNumber(sp.get('min_price')),
    max_price: tomanNumber(sp.get('max_price')),
    in_stock: sp.get('in_stock') === 'true',
    on_sale: sp.get('on_sale') === 'true',
    q: sp.get('q')?.trim() || undefined,
  }
}

/**
 * Serialize a StoreQuery into URLSearchParams. Defaults are omitted to keep
 * URLs clean (e.g. page=1 & per_page=12 & sort=newest are not emitted), but the
 * output round-trips through `parse` into the same query.
 */
export function serialize(q: Partial<StoreQuery>): URLSearchParams {
  const p = new URLSearchParams()
  if (q.page !== undefined && q.page !== null && q.page !== 1) p.set('page', String(q.page))
  if (q.per_page !== undefined && q.per_page !== 12) p.set('per_page', String(q.per_page))
  if (q.sort !== undefined && q.sort !== 'newest') p.set('sort', q.sort)
  if (q.brand && q.brand.length > 0) p.set('brand', q.brand.join(','))
  if (q.attrs && q.attrs.length > 0) p.set('attrs', q.attrs.join(','))
  if (q.min_price !== undefined) p.set('min_price', String(q.min_price))
  if (q.max_price !== undefined) p.set('max_price', String(q.max_price))
  if (q.in_stock) p.set('in_stock', 'true')
  if (q.on_sale) p.set('on_sale', 'true')
  if (q.q && q.q.trim()) p.set('q', q.q.trim())
  return p
}

/**
 * Merge `changes` into `current` and rebuild a clean URL string.
 * Any change to a FILTER (brand/attrs/price/in_stock/on_sale/q/per_page/sort)
 * resets page → 1 (standard faceted-search behavior), so stale page numbers
 * never point past the filtered result set. Only a pure page change preserves it.
 */
export function buildParams(current: StoreQuery, changes: Partial<StoreQuery>): string {
  const onlyPage = Object.keys(changes).length === 1 && 'page' in changes
  const merged: StoreQuery = {
    ...current,
    ...changes,
    page: onlyPage ? changes.page ?? current.page : 1,
  }
  return serialize(merged).toString()
}
