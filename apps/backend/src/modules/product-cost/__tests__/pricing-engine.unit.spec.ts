/**
 * G59-B1 — pricing engine unit spec.
 *
 * Placed under src/modules/product-cost/__tests__/ because that directory is in
 * this task's allowed-file set AND matches the repo's existing jest unit
 * testMatch ("**\/src\/*\*\/__tests__\/**\/*.unit.spec.[jt]s").
 * Run with TEST_TYPE=unit jest.
 */
import {
  computePrices,
  ceilToStep,
  floorDiscountPercent,
  isSellingAtLoss,
  planVariantActions,
  PRICING_ERRORS,
  PRICING_WARNINGS,
} from "../../../lib/pricing-engine"

describe("computePrices (G59-B1)", () => {
  it("supplier 60000 + shipping 5000, 30% / 15%, step 1000 -> list 85000, special 75000, percent 11 (floor)", () => {
    const r = computePrices({
      supplier_cost_toman: 60000,
      shipping_cost_toman: 5000,
      profit_mode: "percent",
      profit_percent: 30,
      special_profit_mode: "percent",
      special_profit_percent: 15,
      rounding: 1000,
      sale_enabled: true,
    })

    expect(r.errors).toEqual([])
    expect(r.warnings).toEqual([])
    expect(r.baseToman).toBe(65000)
    // 65000 + 19500 = 84500 -> ceil to 1000 = 85000
    expect(r.listToman).toBe(85000)
    // 65000 + 9750 = 74750 -> ceil to 1000 = 75000
    expect(r.specialToman).toBe(75000)
    // floor((85000-75000)*100/85000) = floor(11.76) = 11 (never overstate)
    expect(r.specialPercent).toBe(11)
    expect(r.markupPct).toBe(30)
    expect(r.marginPct).toBe(23.53)
  })

  it("fixed profit mode -> flat toman profit, no special when sale disabled", () => {
    const r = computePrices({
      supplier_cost_toman: 100000,
      shipping_cost_toman: 0,
      profit_mode: "fixed",
      profit_fixed_toman: 50000,
      rounding: 5000,
      sale_enabled: false,
    })

    expect(r.errors).toEqual([])
    expect(r.baseToman).toBe(100000)
    expect(r.listToman).toBe(150000)
    expect(r.specialToman).toBeNull()
    expect(r.specialPercent).toBeNull()
    expect(r.markupPct).toBe(50)
    expect(r.marginPct).toBe(33.33)
  })

  it("step 0 -> no step rounding (nearest integer toman), low margin warns", () => {
    const r = computePrices({
      supplier_cost_toman: 101000,
      shipping_cost_toman: 0,
      profit_mode: "percent",
      profit_percent: 10,
      rounding: 0,
      sale_enabled: false,
    })

    expect(r.errors).toEqual([])
    expect(r.listToman).toBe(111100)
    expect(r.marginPct).toBe(9.09)
    expect(r.warnings).toContain(PRICING_WARNINGS.lowMargin)
  })

  it("special >= list is an error", () => {
    const r = computePrices({
      supplier_cost_toman: 100000,
      shipping_cost_toman: 0,
      profit_mode: "percent",
      profit_percent: 20,
      special_profit_mode: "percent",
      special_profit_percent: 20,
      rounding: 1000,
      sale_enabled: true,
    })

    expect(r.listToman).toBe(120000)
    expect(r.specialToman).toBe(120000)
    expect(r.errors).toContain(PRICING_ERRORS.specialNotBelowList)
  })

  it("rounding uplift can collapse special onto list -> same error, percent null", () => {
    const r = computePrices({
      supplier_cost_toman: 60000,
      shipping_cost_toman: 5000,
      profit_mode: "percent",
      profit_percent: 30,
      special_profit_mode: "percent",
      special_profit_percent: 30.4,
      rounding: 1000,
      sale_enabled: true,
    })

    expect(r.listToman).toBe(85000)
    expect(r.specialToman).toBe(85000)
    expect(r.errors).toContain(PRICING_ERRORS.specialNotBelowList)
    expect(r.specialPercent).toBeNull()
  })

  it("loss guard: isSellingAtLoss is the correct predicate", () => {
    expect(isSellingAtLoss(65000, 60000)).toBe(true)
    expect(isSellingAtLoss(65000, 65000)).toBe(false)
    expect(isSellingAtLoss(65000, 70000)).toBe(false)
    expect(isSellingAtLoss(null, 60000)).toBe(false)
    expect(isSellingAtLoss(65000, null)).toBe(false)

    // INVARIANT (documented in the engine): auto-computed special can never
    // fall below base, because specialProfit >= 0 and ceilToStep never rounds
    // down. So the warning is unreachable from auto values — verified here so
    // the behaviour is pinned rather than assumed.
    const r = computePrices({
      supplier_cost_toman: 60000,
      shipping_cost_toman: 5000,
      profit_mode: "percent",
      profit_percent: 30,
      special_profit_mode: "percent",
      special_profit_percent: 0,
      rounding: 0,
      sale_enabled: true,
    })
    expect(r.baseToman).toBe(65000)
    expect(r.specialToman).toBe(65000)
    expect(r.warnings).not.toContain(PRICING_WARNINGS.sellingAtLoss)
    expect(isSellingAtLoss(r.baseToman, r.specialToman)).toBe(false)
  })

  it("negative supplier -> error, base/list null", () => {
    const r = computePrices({
      supplier_cost_toman: -1,
      shipping_cost_toman: 0,
      profit_mode: "percent",
      profit_percent: 30,
      rounding: 1000,
    })

    expect(r.errors).toContain(PRICING_ERRORS.supplierCostNegative)
    expect(r.baseToman).toBeNull()
    expect(r.listToman).toBeNull()
  })

  it("missing supplier -> supplier_cost_required", () => {
    const r = computePrices({ profit_mode: "percent", profit_percent: 30 })
    expect(r.errors).toContain(PRICING_ERRORS.supplierCostRequired)
    expect(r.listToman).toBeNull()
  })

  it("NaN percent -> profit_percent_invalid", () => {
    const r = computePrices({
      supplier_cost_toman: 100000,
      profit_mode: "percent",
      profit_percent: "abc",
      rounding: 1000,
    })
    expect(r.errors).toContain(PRICING_ERRORS.profitPercentInvalid)
    expect(r.listToman).toBeNull()
  })

  it("base 0 with percent mode -> base_zero_percent_mode", () => {
    const r = computePrices({
      supplier_cost_toman: 0,
      shipping_cost_toman: 0,
      profit_mode: "percent",
      profit_percent: 30,
      rounding: 1000,
    })
    expect(r.errors).toContain(PRICING_ERRORS.baseZeroPercentMode)
    expect(r.listToman).toBeNull()
  })

  it("negative shipping -> shipping_cost_invalid (treated as 0)", () => {
    const r = computePrices({
      supplier_cost_toman: 100000,
      shipping_cost_toman: -5000,
      profit_mode: "fixed",
      profit_fixed_toman: 10000,
      rounding: 0,
    })
    expect(r.errors).toContain(PRICING_ERRORS.shippingCostInvalid)
    expect(r.baseToman).toBe(100000)
    expect(r.listToman).toBe(110000)
  })

  it("rounding outside the allowed set -> rounding_invalid, falls back to 1000", () => {
    const r = computePrices({
      supplier_cost_toman: 100000,
      profit_mode: "fixed",
      profit_fixed_toman: 3000,
      rounding: 7777,
    })
    expect(r.errors).toContain(PRICING_ERRORS.roundingInvalid)
    expect(r.listToman).toBe(103000) // already a multiple of 1000
  })

  it("special profit missing while sale enabled -> special_profit_percent_invalid", () => {
    const r = computePrices({
      supplier_cost_toman: 100000,
      profit_mode: "fixed",
      profit_fixed_toman: 50000,
      rounding: 1000,
      sale_enabled: true,
    })
    expect(r.errors).toContain(PRICING_ERRORS.specialProfitPercentInvalid)
    expect(r.specialToman).toBeNull()
  })

  it("determinism: identical input -> identical output (apply-twice must be a no-op)", () => {
    const input = {
      supplier_cost_toman: 60000,
      shipping_cost_toman: 5000,
      profit_mode: "percent" as const,
      profit_percent: 30,
      special_profit_mode: "percent" as const,
      special_profit_percent: 15,
      rounding: 1000,
      sale_enabled: true,
    }
    expect(computePrices(input)).toEqual(computePrices(input))
  })

  it("G59-B3 sale ON: special-based profit/margin are the effective figures (special profit < list profit)", () => {
    const r = computePrices({
      supplier_cost_toman: 60000,
      shipping_cost_toman: 5000,
      profit_mode: "percent",
      profit_percent: 30,
      special_profit_mode: "percent",
      special_profit_percent: 15,
      rounding: 1000,
      sale_enabled: true,
    })
    expect(r.listToman).toBe(85000)
    expect(r.specialToman).toBe(75000)
    // list figures
    expect(r.profit_list).toBe(20000)
    expect(r.margin_list_percent).toBe(23.5)
    expect(r.markup_list_percent).toBe(30.8)
    // special figures — the effective ones while the sale is on
    expect(r.profit_special).toBe(10000)
    expect(r.margin_special_percent).toBe(13.3)
    expect(r.markup_special_percent).toBe(15.4)
    expect(r.profit_special!).toBeLessThan(r.profit_list!)
    expect(r.effective_price).toBe(75000)
    expect(r.profit_effective).toBe(10000)
    expect(r.margin_effective_percent).toBe(13.3)
    expect(r.markup_effective_percent).toBe(15.4)
  })

  it("G59-B3 sale OFF: special fields null, effective == list", () => {
    const r = computePrices({
      supplier_cost_toman: 60000,
      shipping_cost_toman: 5000,
      profit_mode: "percent",
      profit_percent: 30,
      rounding: 1000,
      sale_enabled: false,
    })
    expect(r.profit_special).toBeNull()
    expect(r.margin_special_percent).toBeNull()
    expect(r.markup_special_percent).toBeNull()
    expect(r.effective_price).toBe(r.listToman)
    expect(r.profit_effective).toBe(20000)
    expect(r.margin_effective_percent).toBe(23.5)
  })

  it("G59-B3 special == list edge: special invalid, effective falls back to list", () => {
    const r = computePrices({
      supplier_cost_toman: 100000,
      shipping_cost_toman: 0,
      profit_mode: "percent",
      profit_percent: 20,
      special_profit_mode: "percent",
      special_profit_percent: 20,
      rounding: 1000,
      sale_enabled: true,
    })
    expect(r.listToman).toBe(120000)
    expect(r.specialToman).toBe(120000)
    expect(r.errors).toContain(PRICING_ERRORS.specialNotBelowList)
    expect(r.profit_special).toBeNull()
    expect(r.margin_special_percent).toBeNull()
    expect(r.effective_price).toBe(120000)
    expect(r.profit_effective).toBe(20000)
  })

  it("G59-B3 zero/negative-cost guard: profit fields stay null", () => {
    const r = computePrices({
      supplier_cost_toman: 0,
      shipping_cost_toman: 0,
      profit_mode: "percent",
      profit_percent: 30,
      rounding: 1000,
    })
    expect(r.errors).toContain(PRICING_ERRORS.baseZeroPercentMode)
    expect(r.listToman).toBeNull()
    expect(r.effective_price).toBeNull()
    expect(r.profit_list).toBeNull()
    expect(r.profit_special).toBeNull()
    expect(r.margin_list_percent).toBeNull()
    expect(r.markup_list_percent).toBeNull()
  })
})

describe("ceilToStep", () => {
  it("rounds up to the next multiple, never down", () => {
    expect(ceilToStep(84500, 1000)).toBe(85000)
    expect(ceilToStep(85000, 1000)).toBe(85000)
    expect(ceilToStep(1, 10000)).toBe(10000)
    expect(ceilToStep(0, 1000)).toBe(0)
  })

  it("step 0 / negative / NaN -> nearest integer toman", () => {
    expect(ceilToStep(84500.4, 0)).toBe(84500)
    expect(ceilToStep(84500.6, 0)).toBe(84501)
    expect(ceilToStep(84500, -1000)).toBe(84500)
    expect(ceilToStep(84500, NaN)).toBe(84500)
  })
})

describe("floorDiscountPercent", () => {
  it("floors and guards degenerate inputs", () => {
    expect(floorDiscountPercent(85000, 75000)).toBe(11)
    expect(floorDiscountPercent(100000, 66666)).toBe(33)
    expect(floorDiscountPercent(100000, 100000)).toBeNull()
    expect(floorDiscountPercent(100000, 120000)).toBeNull()
    expect(floorDiscountPercent(0, 100)).toBeNull()
    expect(floorDiscountPercent(100000, null as any)).toBeNull()
  })
})

describe("planVariantActions (G59-C)", () => {
  it("sale OFF + live special still present -> clear_special", () => {
    const actions = planVariantActions({
      saleEnabled: false,
      driftList: false,
      driftSpecial: true,
      driftPercent: false,
    })
    // a sale-off target with a leftover live special must REMOVE it (never skip)
    expect(actions[0]).toBe("clear_special")
  })

  it("sale OFF + no live special -> skip (idempotent, no action)", () => {
    const actions = planVariantActions({
      saleEnabled: false,
      driftList: false,
      driftSpecial: false,
      driftPercent: false,
    })
    expect(actions).toEqual(["skip"])
  })

  it("sale ON + drift -> set_special (with set_list when the base drifted)", () => {
    const actions = planVariantActions({
      saleEnabled: true,
      driftList: true,
      driftSpecial: true,
      driftPercent: true,
    })
    expect(actions).toEqual(["set_list", "set_special"])
  })

  it("sale ON + no drift -> skip", () => {
    const actions = planVariantActions({
      saleEnabled: true,
      driftList: false,
      driftSpecial: false,
      driftPercent: false,
    })
    expect(actions).toEqual(["skip"])
  })

  it("sale OFF + list drift only -> set_list alone (keeps the sale cleared)", () => {
    const actions = planVariantActions({
      saleEnabled: false,
      driftList: true,
      driftSpecial: false,
      driftPercent: false,
    })
    expect(actions).toEqual(["set_list"])
  })
})

