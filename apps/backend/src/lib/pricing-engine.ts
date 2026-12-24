/**
 * G59-B1 — THE server-side cost-based pricing engine.
 *
 * WHY this file exists alone: the admin product form (G59-B2) and the CSV
 * importer (G59-B3) must produce byte-identical prices. Any second rounding
 * implementation will drift (the C-series lesson: two re-derivations of the
 * sale percent disagreed by ±1). So: pure functions, no I/O, no imports,
 * integer toman in / integer toman out.
 *
 * Formula (all money is integer TOMAN):
 *   base    = supplier + shipping
 *   profit  = percent ? base * pct / 100 : fixed
 *   list    = ceilToStep(base + profit, rounding)
 *   special = ceilToStep(base + specialProfit, rounding)     (if sale enabled)
 *   specialPercent = floor((list - special) * 100 / list)    (never overstate)
 *
 * Errors are STABLE MACHINE CODES (the admin UI translates them) — never
 * Persian text baked into the engine.
 */

export type ProfitMode = "percent" | "fixed"

/** Allowed toman rounding steps. 0 = no step rounding (integer toman only). */
export const ROUNDING_STEPS = [0, 100, 500, 1000, 5000, 10000] as const
export const DEFAULT_ROUNDING = 1000

/** Below this margin (percent) the engine warns. */
export const LOW_MARGIN_THRESHOLD_PCT = 10

export const PRICING_ERRORS = {
  supplierCostRequired: "supplier_cost_required",
  supplierCostNegative: "supplier_cost_negative",
  shippingCostInvalid: "shipping_cost_invalid",
  profitPercentInvalid: "profit_percent_invalid",
  profitFixedInvalid: "profit_fixed_toman_invalid",
  baseZeroPercentMode: "base_zero_percent_mode",
  specialProfitPercentInvalid: "special_profit_percent_invalid",
  specialProfitFixedInvalid: "special_profit_fixed_toman_invalid",
  roundingInvalid: "rounding_invalid",
  listNonPositive: "list_price_non_positive",
  specialNotBelowList: "special_not_below_list",
} as const

export const PRICING_WARNINGS = {
  sellingAtLoss: "selling_at_loss",
  lowMargin: "low_margin",
} as const

/** The snake_case shape of a `product_cost` row (bigNumber columns arrive as
 *  numbers or numeric strings depending on the read path). */
export interface PricingCostInput {
  supplier_cost_toman?: number | string | null
  shipping_cost_toman?: number | string | null
  profit_mode?: ProfitMode | string | null
  profit_percent?: number | string | null
  profit_fixed_toman?: number | string | null
  special_profit_mode?: ProfitMode | string | null
  special_profit_percent?: number | string | null
  special_profit_fixed_toman?: number | string | null
  rounding?: number | string | null
  sale_enabled?: boolean | null
}

export interface PricingResult {
  /** supplier + shipping (null when the inputs make it uncomputable) */
  baseToman: number | null
  /** customer-facing list price, toman */
  listToman: number | null
  /** discounted price, toman (null unless sale_enabled) */
  specialToman: number | null
  /** floor((list - special) * 100 / list); never overstates the discount */
  specialPercent: number | null
  /** profit / base * 100 (2dp) */
  markupPct: number | null
  /** (list - base) / list * 100 (2dp) — includes the rounding uplift */
  marginPct: number | null
  /** G59-B3 — list-price variants (1 dp, display only) */
  profit_list: number | null
  margin_list_percent: number | null
  markup_list_percent: number | null
  /** G59-B3 — special-sale variants (null when there is no valid special price) */
  profit_special: number | null
  margin_special_percent: number | null
  markup_special_percent: number | null
  /** G59-B3 — special when the sale is ON and valid, otherwise list */
  effective_price: number | null
  profit_effective: number | null
  margin_effective_percent: number | null
  markup_effective_percent: number | null
  errors: string[]
  warnings: string[]
}


/** Coerce to a finite number, else null. Accepts numeric strings (bigNumber reads). */
function toNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") return null
  const n = typeof raw === "string" ? Number(raw) : (raw as number)
  if (typeof n !== "number" || !Number.isFinite(n)) return null
  return n
}

/**
 * Round UP to the next multiple of `step`.
 *  - step <= 0 / non-finite -> no step rounding (rounded to nearest integer toman,
 *    because money is integer toman).
 *  - never returns a value below the input.
 */
export function ceilToStep(value: number, step: number): number {
  if (!Number.isFinite(value)) return value
  const s = toNumber(step)
  if (s === null || s <= 0) return Math.round(value)
  const floored = Math.floor(s)
  if (floored <= 0) return Math.round(value)
  return Math.ceil(value / floored) * floored
}

/** floor((list - special) * 100 / list) — floors so the badge never overstates. */
export function floorDiscountPercent(list: number, special: number): number | null {
  if (!Number.isFinite(list) || list <= 0) return null
  if (!Number.isFinite(special) || special <= 0) return null
  if (special >= list) return null
  return Math.floor(((list - special) * 100) / list)
}

/**
 * The "selling at a loss" guard: the final special price is below cost.
 *
 * NOTE (invariant, verified by the unit spec): in AUTO mode the special price
 * is `ceilToStep(base + specialProfit)` with `specialProfit >= 0`, and
 * ceilToStep never rounds down, so `special >= base` always holds and this
 * predicate cannot fire from auto-computed values. It is kept as an exported
 * guard because it is the correct check for any price that reaches us from
 * elsewhere (manual mode, a future discount mode, or an import that carries an
 * explicit price) and must never be silently dropped.
 */
export function isSellingAtLoss(
  base: number | null,
  special: number | null
): boolean {
  return (
    base !== null &&
    special !== null &&
    Number.isFinite(base) &&
    Number.isFinite(special) &&
    special < base
  )
}


function round2(value: number): number {
  return Math.round(value * 100) / 100
}

/** 1-decimal rounding for display fields only (G59-B3). */
function round1(value: number): number {
  return Math.round(value * 10) / 10
}

function resolveRounding(raw: unknown, errors: string[]): number {
  const n = toNumber(raw)
  if (n === null) return DEFAULT_ROUNDING // absent -> default, not an error
  if (!(ROUNDING_STEPS as readonly number[]).includes(n)) {
    errors.push(PRICING_ERRORS.roundingInvalid)
    return DEFAULT_ROUNDING
  }
  return n
}

/**
 * Resolve one profit spec (list profit or special profit) into an absolute
 * toman amount. Returns null when the spec is unusable.
 */
function resolveProfit(
  mode: ProfitMode,
  percentRaw: unknown,
  fixedRaw: unknown,
  base: number | null,
  errors: string[],
  errorPercent: string,
  errorFixed: string
): number | null {
  if (mode === "fixed") {
    const fixed = toNumber(fixedRaw)
    if (fixed === null || fixed < 0) {
      errors.push(errorFixed)
      return null
    }
    return fixed
  }
  const pct = toNumber(percentRaw)
  if (pct === null || pct < 0) {
    errors.push(errorPercent)
    return null
  }
  if (base === null || base <= 0) {
    errors.push(PRICING_ERRORS.baseZeroPercentMode)
    return null
  }
  return (base * pct) / 100
}

/**
 * Compute every derived price for ONE cost row. Pure. Never throws.
 * Callers MUST refuse to write prices when `errors.length > 0`.
 */
export function computePrices(input: PricingCostInput): PricingResult {
  const errors: string[] = []
  const warnings: string[] = []

  const rounding = resolveRounding(input.rounding, errors)

  // ── base = supplier + shipping ─────────────────────────────────────────
  const supplier = toNumber(input.supplier_cost_toman)
  let shipping = toNumber(input.shipping_cost_toman)
  if (shipping !== null && shipping < 0) {
    errors.push(PRICING_ERRORS.shippingCostInvalid)
    shipping = 0
  }
  if (shipping === null) shipping = 0

  let base: number | null = null
  if (supplier === null) {
    errors.push(PRICING_ERRORS.supplierCostRequired)
  } else if (supplier < 0) {
    errors.push(PRICING_ERRORS.supplierCostNegative)
  } else {
    base = supplier + shipping
  }

  // ── list price ─────────────────────────────────────────────────────────
  const profitMode: ProfitMode = input.profit_mode === "fixed" ? "fixed" : "percent"
  const profit = resolveProfit(
    profitMode,
    input.profit_percent,
    input.profit_fixed_toman,
    base,
    errors,
    PRICING_ERRORS.profitPercentInvalid,
    PRICING_ERRORS.profitFixedInvalid
  )

  let list: number | null = null
  if (base !== null && profit !== null) {
    list = ceilToStep(base + profit, rounding)
    if (list <= 0) {
      errors.push(PRICING_ERRORS.listNonPositive)
      list = null
    }
  }

  // ── special (sale) price ───────────────────────────────────────────────
  let special: number | null = null
  const saleEnabled = input.sale_enabled === true
  if (saleEnabled && base !== null) {
    const specialMode: ProfitMode =
      input.special_profit_mode === "fixed" ? "fixed" : "percent"
    const specialProfit = resolveProfit(
      specialMode,
      input.special_profit_percent,
      input.special_profit_fixed_toman,
      base,
      errors,
      PRICING_ERRORS.specialProfitPercentInvalid,
      PRICING_ERRORS.specialProfitFixedInvalid
    )
    if (specialProfit !== null) {
      special = ceilToStep(base + specialProfit, rounding)
      if (special <= 0) special = null
    }
  }

  if (special !== null && list !== null && special >= list) {
    errors.push(PRICING_ERRORS.specialNotBelowList)
  }

  // ── derived percentages ────────────────────────────────────────────────
  const specialPercent =
    special !== null && list !== null ? floorDiscountPercent(list, special) : null

  const markupPct =
    base !== null && base > 0 && profit !== null ? round2((profit / base) * 100) : null

  const marginPct =
    list !== null && list > 0 && base !== null ? round2(((list - base) / list) * 100) : null

  // ── G59-B3 — profit/margin/markup (list, special, effective) ───────────
  const profitList = list !== null && base !== null ? list - base : null
  const marginListPercent =
    list !== null && list > 0 && base !== null
      ? round1(((list - base) / list) * 100)
      : null
  const markupListPercent =
    profitList !== null && base !== null && base > 0
      ? round1((profitList / base) * 100)
      : null

  const specialValid = special !== null && list !== null && special < list
  const profitSpecial =
    specialValid && base !== null ? (special as number) - base : null
  const marginSpecialPercent =
    specialValid && (special as number) > 0 && base !== null
      ? round1((((special as number) - base) / (special as number)) * 100)
      : null
  const markupSpecialPercent =
    specialValid && base !== null && base > 0
      ? round1((((special as number) - base) / base) * 100)
      : null

  const effectivePrice = specialValid ? (special as number) : list
  const profitEffective = specialValid ? profitSpecial : profitList
  const marginEffectivePercent = specialValid ? marginSpecialPercent : marginListPercent
  const markupEffectivePercent = specialValid ? markupSpecialPercent : markupListPercent

  // ── warnings ───────────────────────────────────────────────────────────
  if (isSellingAtLoss(base, special)) {
    warnings.push(PRICING_WARNINGS.sellingAtLoss)
  }
  if (marginPct !== null && marginPct < LOW_MARGIN_THRESHOLD_PCT) {
    warnings.push(PRICING_WARNINGS.lowMargin)
  }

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
    effective_price: effectivePrice,
    profit_effective: profitEffective,
    margin_effective_percent: marginEffectivePercent,
    markup_effective_percent: markupEffectivePercent,
    errors,
    warnings,
  }
}

// ── G59-C — apply PLAN for ONE auto target (pure, unit-tested) ──────────────
// Decides the price-write actions for a single variant from its drift flags and
// the cost row's sale_enabled. Kept here (not in the route) so the plan logic
// has one home and is unit-testable without a DB.
//
//   set_list      live base   != computed list
//   set_special   sale ON  and (live special != computed OR percent key stale)
//   clear_special sale OFF and a live special still exists (the target's sale
//                 price list is deactivated + its percent key removed)
//   skip          nothing differs (idempotent)

export type VariantPlanAction = "set_list" | "set_special" | "clear_special" | "skip"

export interface VariantPlanInput {
  /** cost row's sale_enabled (auto targets only) */
  saleEnabled: boolean
  driftList: boolean
  driftSpecial: boolean
  driftPercent: boolean
}

export function planVariantActions(input: VariantPlanInput): VariantPlanAction[] {
  const actions: VariantPlanAction[] = []
  if (input.driftList) actions.push("set_list")
  if (input.saleEnabled) {
    if (input.driftSpecial || input.driftPercent) actions.push("set_special")
  } else if (input.driftSpecial) {
    actions.push("clear_special")
  }
  if (actions.length === 0) actions.push("skip")
  return actions
}
