/**
 * G59-B2 — typed admin client for the G59-B1 cost-pricing API.
 *
 * Backend contract mirrored EXACTLY from
 * apps/backend/src/api/admin/product-pricing/{[product_id]/route.ts, .../apply/route.ts,
 * .../rekey/route.ts, helpers.ts} — field names are never invented here.
 *
 * All cost data travels ONLY to /admin/product-pricing/* (admin-only routes with
 * no /store counterpart). It is NEVER written into product metadata.
 */
import { adminApiFetch } from '@/lib/medusa-client'

// ─── constants (mirror of the backend's, which the admin app cannot import) ──
/** mirror: apps/backend/src/lib/pricing-engine.ts ROUNDING_STEPS */
export const ROUNDING_STEPS = [0, 100, 500, 1000, 5000, 10000] as const
export const DEFAULT_ROUNDING = 1000
/** mirror: LOW_MARGIN_THRESHOLD_PCT */
export const LOW_MARGIN_THRESHOLD_PCT = 10
/** mirror: helpers.ts STORED_PER_TOMAN */
export const STORED_PER_TOMAN = 10

export type ProfitMode = 'percent' | 'fixed'
export type PricingMode = 'auto' | 'manual'

// ─── GET /admin/product-pricing/:product_id ─────────────────────────────────
export interface PricingCostRow {
  id: string
  product_id: string
  variant_id: string | null
  pricing_mode: PricingMode | string
  supplier_name: string | null
  supplier_id: string | null
  supplier_cost_toman: number | null
  shipping_cost_toman: number | null
  profit_mode: ProfitMode | string
  profit_percent: number | null
  profit_fixed_toman: number | null
  special_profit_mode: ProfitMode | string | null
  special_profit_percent: number | null
  special_profit_fixed_toman: number | null
  rounding: number
  sale_enabled: boolean
  updated_by: string | null
}

export interface PricingEngineResult {
  baseToman: number | null
  listToman: number | null
  specialToman: number | null
  specialPercent: number | null
  markupPct: number | null
  marginPct: number | null
  /** G59-B3 — list-price profit (1 dp, display only) */
  profit_list?: number | null
  margin_list_percent?: number | null
  markup_list_percent?: number | null
  /** G59-B3 — special-sale profit (null when there is no valid special price) */
  profit_special?: number | null
  margin_special_percent?: number | null
  markup_special_percent?: number | null
  /** G59-B3 — special when the sale is ON and valid, otherwise the list price */
  effective_price?: number | null
  profit_effective?: number | null
  margin_effective_percent?: number | null
  markup_effective_percent?: number | null
  errors: string[]
  warnings: string[]
}

export interface PricingVariantView {
  variant_id: string
  variant_title: string | null
  sku: string | null
  /** G59-B3 — the EFFECTIVE cost row (variant row wins, else product-level) */
  cost: PricingCostRow | null
  /** G59-B3 — where `cost` came from; null when the target has no cost row */
  cost_source?: 'variant' | 'product' | null
  computed: PricingEngineResult | null
  live: {
    base_amount_rial: number | null
    sale_amount_rial: number | null
    discount_percent: number
    price_list_type: string
    sale_list_id: string | null
    sale_list_status: string | null
    /** G59-D — the sale list's window (ISO, null = unset) */
    sale_starts_at?: string | null
    sale_ends_at?: string | null
  }
  /**
   * G59-D — the SAVED sale state drift is measured against: the price_list's saved
   * sale amount (when the list is `active`) + its window, WITHOUT the storefront's
   * date-window filter. `live` above stays display-only.
   */
  stored?: {
    sale_amount_rial: number | null
    starts_at: string | null
    ends_at: string | null
    sale_list_id: string | null
    sale_list_status: string | null
  }
  drift: { list: boolean; special: boolean; percent: boolean; dates?: boolean; any: boolean }
  /** G59-D — the 3-state applied chip derived from drift + the stored window. */
  state?: PricingChipState
}

/** G59-D — the 3 states of the applied chip (mirror of the backend's). */
export type PricingChipState = 'applied' | 'scheduled' | 'pending'

export interface PricingView {
  product_id: string
  currency_code: string
  region_id: string
  stored_per_toman: number
  variants: PricingVariantView[]
  product_level_cost: PricingCostRow | null
  orphan_cost_rows: { id: string; product_id: string; variant_id: string | null }[]
  totals: {
    variants: number
    cost_rows: number
    auto: number
    manual: number
    with_errors: number
    drifted: number
    orphans: number
  }
}

export async function getProductPricing(productId: string): Promise<PricingView> {
  return adminApiFetch<PricingView>(
    `/admin/product-pricing/${encodeURIComponent(productId)}`
  )
}

// ─── PUT /admin/product-pricing/:product_id ─────────────────────────────────
/** One row as accepted by the backend's CostRowSchema. */
export interface PricingCostRowInput {
  variant_id: string | null
  pricing_mode?: PricingMode
  supplier_name?: string | null
  /** G60-A/B — structured reference; when set, supplier_name must NOT be sent. */
  supplier_id?: string | null
  supplier_cost_toman?: number | null
  shipping_cost_toman?: number | null
  profit_mode?: ProfitMode
  profit_percent?: number | null
  profit_fixed_toman?: number | null
  special_profit_mode?: ProfitMode | null
  special_profit_percent?: number | null
  special_profit_fixed_toman?: number | null
  rounding?: number
  sale_enabled?: boolean
}

export interface PutPricingResponse {
  product_id: string
  saved: PricingCostRow[]
  /** always false — this route never writes prices */
  prices_written: boolean
  view: PricingView
}

/**
 * Upserts cost rows. SEMANTICS (verified in the route source): PER-ROW upsert
 * (`for (row of rows) upsertCostRow(...)`) — rows absent from the payload are
 * left untouched, nothing is deleted. Never writes prices.
 */
export async function putProductPricing(
  productId: string,
  rows: PricingCostRowInput[],
  updatedBy?: string | null
): Promise<PutPricingResponse> {
  return adminApiFetch<PutPricingResponse>(
    `/admin/product-pricing/${encodeURIComponent(productId)}`,
    {
      method: 'PUT',
      body: JSON.stringify({ rows, updated_by: updatedBy ?? null }),
    }
  )
}

// ─── POST /admin/product-pricing/:product_id/apply[?dry_run=1] ──────────────
export interface ApplyPlanWindow {
  list_toman: number | null
  special_toman: number | null
  percent: number | null
  /** G59-D — ISO window (null = no limit) */
  starts_at?: string | null
  ends_at?: string | null
}

export interface ApplyPlanRow {
  variant_id: string
  variant_title: string | null
  sku: string | null
  before: ApplyPlanWindow
  after: ApplyPlanWindow
  changed: { list: boolean; special: boolean; percent: boolean; dates?: boolean }
  /** 'set_list' | 'set_special' | 'clear_special' | 'skip' (G59-C) */
  actions: string[]
}

export interface ApplyErrorRow {
  variant_id: string
  errors: string[]
  warnings: string[]
}

export interface ApplyResponse {
  product_id: string
  dry_run: boolean
  plan?: ApplyPlanRow[]
  changes?: ApplyPlanRow[]
  unchanged?: string[]
  skipped?: { variant_id: string; reason: string }[]
  errors?: ApplyErrorRow[]
  applied?: { variant_id: string; actions: string[] }[]
  applied_count?: number
  /** present only on a real apply */
  view?: PricingView
}

/** G59-D — one target's requested sale window (sent with apply; nulls = no limit). */
export interface ApplyWindowTarget {
  variant_id: string
  starts_at: string | null
  ends_at: string | null
}

export async function applyPricing(
  productId: string,
  opts: { dryRun?: boolean; windows?: ApplyWindowTarget[] } = {}
): Promise<ApplyResponse> {
  const qs = opts.dryRun ? '?dry_run=1' : ''
  const body =
    opts.windows && opts.windows.length > 0 ? { targets: opts.windows } : undefined
  return adminApiFetch<ApplyResponse>(
    `/admin/product-pricing/${encodeURIComponent(productId)}/apply${qs}`,
    { method: 'POST', ...(body ? { body: JSON.stringify(body) } : {}) }
  )
}

// ─── POST /admin/product-pricing/:product_id/rekey ──────────────────────────
export interface RekeyResponse {
  product_id: string
  moved: { row_id: string; from: string; to: string }[]
  moved_count: number
  not_found: string[]
  conflicts: { row_id: string; from: string; to: string; reason: string }[]
  orphan_cost_rows: { id: string; product_id: string; variant_id: string | null }[]
}

/** Moves cost rows old variant id -> new variant id (variant ids change on every save). */
export async function rekeyPricing(
  productId: string,
  map: Record<string, string>,
  updatedBy?: string | null
): Promise<RekeyResponse> {
  return adminApiFetch<RekeyResponse>(
    `/admin/product-pricing/${encodeURIComponent(productId)}/rekey`,
    {
      method: 'POST',
      body: JSON.stringify({ map, updated_by: updatedBy ?? null }),
    }
  )
}

// ─── non-blocking notices (bridges NewProductPage -> this tab's ToastViewport) ─
export type PricingNotice = { message: string; type: 'success' | 'error'; id: number }
type NoticeListener = (notice: PricingNotice) => void
const noticeListeners = new Set<NoticeListener>()

/** Emit a notice to whichever pricing-tab instance is mounted (no-op if none). */
export function pushPricingNotice(message: string, type: PricingNotice['type'] = 'error'): void {
  const notice: PricingNotice = { message, type, id: Date.now() + Math.random() }
  noticeListeners.forEach((fn) => {
    try {
      fn(notice)
    } catch {
      /* a listener must never break the caller (the product save) */
    }
  })
}

export function subscribePricingNotices(fn: NoticeListener): () => void {
  noticeListeners.add(fn)
  return () => noticeListeners.delete(fn)
}

// ─── pricing-state version (lets the product form re-read the cost modes) ────
/**
 * G59-B3 — bumped whenever cost rows change (PUT / apply). The product form
 * subscribes so it can re-read `pricing_mode` and lock/unlock the manual price +
 * sale inputs of cost-managed targets. Purely additive: a missing listener is fine.
 */
let pricingStateVersion = 0
const pricingStateListeners = new Set<() => void>()

export function bumpPricingStateVersion(): void {
  pricingStateVersion++
  pricingStateListeners.forEach((fn) => {
    try {
      fn()
    } catch {
      /* a listener must never break the caller */
    }
  })
}

export function subscribePricingState(fn: () => void): () => void {
  pricingStateListeners.add(fn)
  return () => {
    pricingStateListeners.delete(fn)
  }
}

export function getPricingStateVersion(): number {
  return pricingStateVersion
}

// ─── G59-D live (unsaved) pricing mode of each cost target ───────────────────
/**
 * The cost tab publishes each row's CURRENT (unsaved) pricing_mode here so the
 * product form can unlock the legacy price/sale inputs the moment the admin
 * switches a row to «دستی» — no save required. The form only ever USES this to
 * UNLOCK targets it already knows are server-managed, so publishing a mode for a
 * target that has no cost row can never lock anything.
 */
export interface DraftPreview {
  sale_enabled: boolean
  special_toman: number | null
  special_percent: number | null
  drift_any: boolean
  /** G59-D — the stored sale window start (ISO, null = unset) for the chip. */
  starts_at: string | null
  /** G59-D — the 3-state chip: pending | scheduled | applied. */
  state: PricingChipState
}

export interface DraftPricingMode {
  productLevel: PricingMode | null
  variants: Record<string, PricingMode>
  /** G59-D R2 — live preview of the special price + applied state per target. */
  preview: {
    productLevel: DraftPreview | null
    variants: Record<string, DraftPreview>
  }
}
export const EMPTY_DRAFT_PRICING: DraftPricingMode = {
  productLevel: null,
  variants: {},
  preview: { productLevel: null, variants: {} },
}
let draftPricingMode: DraftPricingMode = EMPTY_DRAFT_PRICING
const draftPricingModeListeners = new Set<() => void>()

export function setDraftPricingMode(next: DraftPricingMode): void {
  draftPricingMode = next
  draftPricingModeListeners.forEach((fn) => {
    try {
      fn()
    } catch {
      /* a listener must never break the publisher */
    }
  })
}

export function getDraftPricingMode(): DraftPricingMode {
  return draftPricingMode
}

export function subscribeDraftPricingMode(fn: () => void): () => void {
  draftPricingModeListeners.add(fn)
  return () => {
    draftPricingModeListeners.delete(fn)
  }
}

// ─── PROVISIONAL preview engine (mirror of the backend engine) ──────────────
/**
 * ⚠️ This is a CLIENT-SIDE MIRROR of apps/backend/src/lib/pricing-engine.ts used
 * ONLY for instant keystroke feedback. It is marked «پیش‌نمایش محلی» in the UI and
 * is ALWAYS superseded by `apply?dry_run=1` (the authoritative preview).
 * Formula kept byte-compatible: base = supplier + shipping,
 * profit = percent ? base*pct/100 : fixed, ceilToStep, floor special percent.
 */
export interface PreviewInput {
  supplier_cost_toman?: number | null
  shipping_cost_toman?: number | null
  profit_mode?: ProfitMode | string | null
  profit_percent?: number | null
  profit_fixed_toman?: number | null
  special_profit_mode?: ProfitMode | string | null
  special_profit_percent?: number | null
  special_profit_fixed_toman?: number | null
  rounding?: number | null
  sale_enabled?: boolean | null
}

/** mirror of the backend's PRICING_ERRORS codes */
export const PRICING_ERROR_CODES = {
  supplierCostRequired: 'supplier_cost_required',
  supplierCostNegative: 'supplier_cost_negative',
  shippingCostInvalid: 'shipping_cost_invalid',
  profitPercentInvalid: 'profit_percent_invalid',
  profitFixedInvalid: 'profit_fixed_toman_invalid',
  baseZeroPercentMode: 'base_zero_percent_mode',
  specialProfitPercentInvalid: 'special_profit_percent_invalid',
  specialProfitFixedInvalid: 'special_profit_fixed_toman_invalid',
  roundingInvalid: 'rounding_invalid',
  listNonPositive: 'list_price_non_positive',
  specialNotBelowList: 'special_not_below_list',
} as const

/** mirror of PRICING_WARNINGS */
export const PRICING_WARNING_CODES = {
  sellingAtLoss: 'selling_at_loss',
  lowMargin: 'low_margin',
} as const

/** Persian explanation shown NEXT TO the verbatim engine code (never instead of it). */
export const PRICING_CODE_LABELS: Record<string, string> = {
  supplier_cost_required: 'قیمت خرید از تامین‌کننده وارد نشده است.',
  supplier_cost_negative: 'قیمت خرید نمی‌تواند منفی باشد.',
  shipping_cost_invalid: 'هزینه حمل نامعتبر است (منفی)؛ صفر در نظر گرفته شد.',
  profit_percent_invalid: 'درصد سود نامعتبر است.',
  profit_fixed_toman_invalid: 'مبلغ ثابت سود نامعتبر است.',
  base_zero_percent_mode:
    'با قیمت تمام‌شدهٔ صفر نمی‌توان سود درصدی محاسبه کرد؛ مبلغ ثابت انتخاب کنید.',
  special_profit_percent_invalid: 'درصد سود فروش ویژه نامعتبر است.',
  special_profit_fixed_toman_invalid: 'مبلغ ثابت سود فروش ویژه نامعتبر است.',
  rounding_invalid: 'گام رند کردن نامعتبر است.',
  list_price_non_positive: 'قیمت لیست محاسبه‌شده صفر یا منفی است.',
  special_not_below_list: 'قیمت ویژه باید کمتر از قیمت لیست باشد (پس از رند کردن نیز).',
  selling_at_loss: 'هشدار: قیمت ویژه کمتر از قیمت تمام‌شده است (فروش با ضرر).',
  low_margin: 'هشدار: حاشیهٔ سود کمتر از ۱۰٪ است.',
}

export const ROUNDING_OPTIONS: { value: number; label: string }[] = [
  { value: 0, label: 'بدون رند کردن (۰)' },
  { value: 100, label: '۱۰۰ تومان' },
  { value: 500, label: '۵۰۰ تومان' },
  { value: 1000, label: '۱٬۰۰۰ تومان' },
  { value: 5000, label: '۵٬۰۰۰ تومان' },
  { value: 10000, label: '۱۰٬۰۰۰ تومان' },
]

function toNum(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null
  const n = typeof raw === 'string' ? Number(raw) : (raw as number)
  if (typeof n !== 'number' || !Number.isFinite(n)) return null
  return n
}

/** mirror: engine ceilToStep */
export function ceilToStep(value: number, step: number): number {
  if (!Number.isFinite(value)) return value
  const s = toNum(step)
  if (s === null || s <= 0) return Math.round(value)
  const floored = Math.floor(s)
  if (floored <= 0) return Math.round(value)
  return Math.ceil(value / floored) * floored
}

/** mirror: engine floorDiscountPercent */
export function floorDiscountPercent(list: number, special: number): number | null {
  if (!Number.isFinite(list) || list <= 0) return null
  if (!Number.isFinite(special) || special <= 0) return null
  if (special >= list) return null
  return Math.floor(((list - special) * 100) / list)
}

const round2 = (v: number) => Math.round(v * 100) / 100
const round1 = (v: number) => Math.round(v * 10) / 10

/** PROVISIONAL. Use `applyPricing(pid,{dryRun:true})` for the authoritative result. */
export function computePreview(row: PreviewInput): PricingEngineResult {
  const errors: string[] = []
  const warnings: string[] = []
  const C = PRICING_ERROR_CODES
  const W = PRICING_WARNING_CODES

  const roundRaw = toNum(row.rounding)
  let rounding = DEFAULT_ROUNDING
  if (roundRaw !== null) {
    if (!(ROUNDING_STEPS as readonly number[]).includes(roundRaw)) errors.push(C.roundingInvalid)
    else rounding = roundRaw
  }

  const supplier = toNum(row.supplier_cost_toman)
  let shipping = toNum(row.shipping_cost_toman)
  if (shipping !== null && shipping < 0) {
    errors.push(C.shippingCostInvalid)
    shipping = 0
  }
  if (shipping === null) shipping = 0

  let base: number | null = null
  if (supplier === null) errors.push(C.supplierCostRequired)
  else if (supplier < 0) errors.push(C.supplierCostNegative)
  else base = supplier + shipping

  const resolveProfit = (
    mode: ProfitMode,
    pctRaw: unknown,
    fixedRaw: unknown,
    errPercent: string,
    errFixed: string
  ): number | null => {
    if (mode === 'fixed') {
      const fixed = toNum(fixedRaw)
      if (fixed === null || fixed < 0) {
        errors.push(errFixed)
        return null
      }
      return fixed
    }
    const pct = toNum(pctRaw)
    if (pct === null || pct < 0) {
      errors.push(errPercent)
      return null
    }
    if (base === null || base <= 0) {
      errors.push(C.baseZeroPercentMode)
      return null
    }
    return (base * pct) / 100
  }

  const profitMode: ProfitMode = row.profit_mode === 'fixed' ? 'fixed' : 'percent'
  const profit = resolveProfit(
    profitMode,
    row.profit_percent,
    row.profit_fixed_toman,
    C.profitPercentInvalid,
    C.profitFixedInvalid
  )

  let list: number | null = null
  if (base !== null && profit !== null) {
    list = ceilToStep(base + profit, rounding)
    if (list <= 0) {
      errors.push(C.listNonPositive)
      list = null
    }
  }

  let special: number | null = null
  if (row.sale_enabled === true && base !== null) {
    const specialMode: ProfitMode = row.special_profit_mode === 'fixed' ? 'fixed' : 'percent'
    const specialProfit = resolveProfit(
      specialMode,
      row.special_profit_percent,
      row.special_profit_fixed_toman,
      C.specialProfitPercentInvalid,
      C.specialProfitFixedInvalid
    )
    if (specialProfit !== null) {
      special = ceilToStep(base + specialProfit, rounding)
      if (special <= 0) special = null
    }
  }

  if (special !== null && list !== null && special >= list) {
    errors.push(C.specialNotBelowList)
  }

  const specialPercent =
    special !== null && list !== null ? floorDiscountPercent(list, special) : null
  const markupPct =
    base !== null && base > 0 && profit !== null ? round2((profit / base) * 100) : null
  const marginPct =
    list !== null && list > 0 && base !== null ? round2(((list - base) / list) * 100) : null

  if (special !== null && base !== null && special < base) warnings.push(W.sellingAtLoss)
  if (marginPct !== null && marginPct < LOW_MARGIN_THRESHOLD_PCT) warnings.push(W.lowMargin)

  // ── G59-B3 additive fields (mirror of the backend engine; 1 dp, display only) ──
  const specialValid = special !== null && list !== null && special < list
  const profitList = list !== null && base !== null ? list - base : null
  const marginListPercent =
    list !== null && list > 0 && base !== null ? round1(((list - base) / list) * 100) : null
  const markupListPercent =
    profitList !== null && base !== null && base > 0 ? round1((profitList / base) * 100) : null
  const profitSpecial = specialValid && base !== null ? (special as number) - base : null
  const marginSpecialPercent =
    specialValid && (special as number) > 0 && base !== null
      ? round1((((special as number) - base) / (special as number)) * 100)
      : null
  const markupSpecialPercent =
    specialValid && base !== null && base > 0
      ? round1((((special as number) - base) / base) * 100)
      : null

  return {
    baseToman: base,
    listToman: list,
    specialToman: special,
    specialPercent,
    markupPct,
    marginPct,
    profit_list: profitList,
    margin_list_percent: marginListPercent,
    markup_list_percent: markupListPercent,
    profit_special: profitSpecial,
    margin_special_percent: marginSpecialPercent,
    markup_special_percent: markupSpecialPercent,
    effective_price: specialValid ? (special as number) : list,
    profit_effective: specialValid ? profitSpecial : profitList,
    margin_effective_percent: specialValid ? marginSpecialPercent : marginListPercent,
    markup_effective_percent: specialValid ? markupSpecialPercent : markupListPercent,
    errors,
    warnings,
  }
}



