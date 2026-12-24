/**
 * G61-S1 — unit spec for /admin/bulk-products/* helpers (no DB).
 *
 * Files under src/**\/__tests__ match the unit jest testMatch
 * (TEST_TYPE=unit → **\/src/**\/__tests__/**\/*.unit.spec.[jt]s). Every function
 * under test is either PURE (row validation, stale checks, payload building,
 * idempotency, pagination clamping, view assembly) or a thin IO wrapper driven
 * with fake scopes — so the dry-run/rollback/idempotency guarantees are
 * verified without touching the database.
 */
// G61-S3 — the helpers module now imports the SHARED apply writer
// (lib/price-apply), which reaches @medusajs/core-flows (updateProductVariants
// Workflow) and lib/sale-price-writer (upsert/deactivate). Mock both + the
// live-price reader so the apply tests assert on WRITER CALLS instead of a DB.
// Declared BEFORE the imports (same pattern as the S2 product spec).
const mockApplyWorkflowRun = jest.fn()

jest.mock("@medusajs/core-flows", () => ({
  updateProductVariantsWorkflow: jest.fn(() => ({ run: mockApplyWorkflowRun })),
}))

jest.mock("../../../../lib/sale-price-writer", () => {
  const actual = jest.requireActual("../../../../lib/sale-price-writer")
  return {
    dbPool: { query: jest.fn() },
    readSalePercents: actual.readSalePercents,
    upsertSalePrice: jest.fn(),
    deactivateSalePrice: jest.fn(),
  }
})

jest.mock("../../../../lib/price-sale-info", () => ({
  getProductSaleInfoBulk: jest.fn(),
}))

import { Modules } from "@medusajs/framework/utils"
import { PRODUCT_COST_MODULE } from "../../../../modules/product-cost"
import { SUPPLIER_MODULE } from "../../../../modules/supplier"
import { PRICING_ERRORS, computePrices } from "../../../../lib/pricing-engine"
import { getProductSaleInfoBulk } from "../../../../lib/price-sale-info"
import { dbPool, upsertSalePrice, deactivateSalePrice } from "../../../../lib/sale-price-writer"
import {
  APPLY_MAX_ROWS,
  BULK_ERRORS,
  BulkCostBodySchema,
  BulkViewBodySchema,
  MAX_ROWS,
  applyBulkCostsWithPrices,
  applyCostRowsInTransaction,
  assessBulkRowTarget,
  buildCostPayload,
  buildVariantPricingView,
  costRowDiffers,
  costTargetKey,
  enforceApplyMaxRows,
  evaluateStaleRow,
  findTargetCostRow,
  parseBulkViewParams,
  resolveUpdatedBy,
  toPricingInput,
  validateBulkCostRows,
  type BulkCostRowInput,
  type CostRowWithUpdatedAt,
} from "../helpers"

const baseRow = (over: Partial<BulkCostRowInput> = {}): BulkCostRowInput => ({
  product_id: "prod_1",
  variant_id: null,
  supplier_cost_toman: 60000,
  shipping_cost_toman: 5000,
  profit_mode: "percent",
  profit_percent: 30,
  special_profit_mode: "percent",
  special_profit_percent: 15,
  rounding: 1000,
  sale_enabled: true,
  ...over,
})

function costRow(over: Partial<CostRowWithUpdatedAt> = {}): CostRowWithUpdatedAt {
  return {
    id: "pcost_1",
    product_id: "prod_1",
    variant_id: null,
    pricing_mode: "auto",
    supplier_name: null,
    supplier_id: null,
    supplier_cost_toman: 60000,
    shipping_cost_toman: 5000,
    profit_mode: "percent",
    profit_percent: 30,
    profit_fixed_toman: null,
    special_profit_mode: "percent",
    special_profit_percent: 15,
    special_profit_fixed_toman: null,
    rounding: 1000,
    sale_enabled: true,
    updated_by: "usr_a",
    updated_at: "2026-01-01T00:00:00.000Z",
    ...over,
  }
}

interface FakeData {
  products?: Array<{ id: string }>
  variants?: Array<{ id: string; product_id: string }>
  suppliers?: Array<{ id: string; name: string; is_active?: boolean; deleted_at?: string | null }>
  costRows?: any[]
}

/** A read-only fake scope; onWrite counts ANY create/update attempt. */
function makeScope(data: FakeData, onWrite?: () => void) {
  const productSvc = {
    listProducts: async (filters: any) =>
      (data.products ?? []).filter((p) => (filters.id ?? []).includes(p.id)),
    listProductVariants: async (filters: any) => {
      let out = data.variants ?? []
      if (filters.id) out = out.filter((v) => (filters.id as string[]).includes(v.id))
      if (filters.product_id)
        out = out.filter((v) => (filters.product_id as string[]).includes(v.product_id))
      return out
    },
  }
  const supplierSvc = {
    listSuppliers: async (filters: any) =>
      (data.suppliers ?? []).filter((s) => (filters.id ?? []).includes(s.id)),
  }
  const costSvc = {
    listProductCosts: async (filters: any) =>
      (data.costRows ?? []).filter((r) => (filters.product_id ?? []).includes(r.product_id)),
    createProductCosts: async (d: any) => {
      onWrite?.()
      return d
    },
    updateProductCosts: async (d: any) => {
      onWrite?.()
      return d
    },
  }
  return {
    resolve: (key: string) =>
      key === Modules.PRODUCT
        ? productSvc
        : key === SUPPLIER_MODULE
          ? supplierSvc
          : key === PRODUCT_COST_MODULE
            ? costSvc
            : null,
  }
}

describe("resolveUpdatedBy (G61 amendment: actor from JWT)", () => {
  it("uses the authenticated actor and ignores any body value", () => {
    expect(resolveUpdatedBy("usr_test", "attacker")).toBe("usr_test")
    expect(resolveUpdatedBy("usr_test", null)).toBe("usr_test")
    expect(resolveUpdatedBy(undefined, "attacker")).toBeNull()
    expect(resolveUpdatedBy(null, "attacker")).toBeNull()
  })
})

describe("MAX_ROWS cap (zod-refined)", () => {
  it("accepts exactly MAX_ROWS rows", () => {
    const rows = Array.from({ length: MAX_ROWS }, (_, i) => ({
      product_id: `prod_${i}`,
      variant_id: null as string | null,
    }))
    expect(BulkCostBodySchema.safeParse({ rows }).success).toBe(true)
  })

  it("rejects MAX_ROWS + 1 rows with the max_rows machine code", () => {
    const rows = Array.from({ length: MAX_ROWS + 1 }, (_, i) => ({
      product_id: `prod_${i}`,
      variant_id: null as string | null,
    }))
    const r = BulkCostBodySchema.safeParse({ rows })
    expect(r.success).toBe(false)
    expect(JSON.stringify(r.error!.issues)).toContain(BULK_ERRORS.maxRows)
  })

  it("rejects an empty rows array (min 1)", () => {
    expect(BulkCostBodySchema.safeParse({ rows: [] }).success).toBe(false)
  })
})

describe("parseBulkViewParams (never unbounded)", () => {
  it("defaults the id-less path to a bounded page", () => {
    const p = parseBulkViewParams({})
    expect(p.ids).toBeNull()
    expect(p.limit).toBeGreaterThan(0)
    expect(p.limit).toBeLessThanOrEqual(MAX_ROWS)
    expect(p.offset).toBe(0)
  })

  it("clamps huge limit to MAX_ROWS and keeps offset >= 0", () => {
    const p = parseBulkViewParams({ limit: 999999, offset: -5 })
    expect(p.limit).toBe(MAX_ROWS)
    expect(p.offset).toBe(0)
  })

  it("ids cap at MAX_ROWS (schema-level)", () => {
    const r = BulkViewBodySchema.safeParse({
      ids: Array.from({ length: MAX_ROWS + 1 }, (_, i) => `prod_${i}`),
    })
    expect(r.success).toBe(false)
  })

  it("ids path pins limit to the id count and ignores pagination", () => {
    const ids = ["a", "b", "c"]
    const p = parseBulkViewParams({ ids, limit: 1, offset: 7 })
    expect(p.ids).toEqual(ids)
    expect(p.limit).toBe(3)
    expect(p.offset).toBe(0)
  })
})

describe("STALE_ROW (expected_updated_at)", () => {
  it("absent expected_updated_at disables the check", () => {
    expect(
      evaluateStaleRow({
        currentUpdatedAt: "2026-01-01T00:00:00.000Z",
        currentRowExists: true,
        expectedUpdatedAt: undefined,
      }).ok
    ).toBe(true)
    expect(
      evaluateStaleRow({ currentUpdatedAt: null, currentRowExists: false, expectedUpdatedAt: null })
        .ok
    ).toBe(true)
  })

  it("matching timestamp -> ok", () => {
    expect(
      evaluateStaleRow({
        currentUpdatedAt: "2026-01-01T00:00:00.000Z",
        currentRowExists: true,
        expectedUpdatedAt: "2026-01-01T00:00:00.000Z",
      }).ok
    ).toBe(true)
  })

  it("mismatched timestamp -> STALE_ROW", () => {
    const r = evaluateStaleRow({
      currentUpdatedAt: "2026-01-01T00:00:00.000Z",
      currentRowExists: true,
      expectedUpdatedAt: "2026-01-02T00:00:00.000Z",
    })
    expect(r.ok).toBe(false)
    expect((r as any).code).toBe("STALE_ROW")
  })

  it("expected a row but none exists -> STALE_ROW", () => {
    const r = evaluateStaleRow({
      currentUpdatedAt: null,
      currentRowExists: false,
      expectedUpdatedAt: "2026-01-01T00:00:00.000Z",
    })
    expect((r as any).code).toBe("STALE_ROW")
  })

  it("unparseable expected_updated_at -> INVALID_EXPECTED_UPDATED_AT", () => {
    const r = evaluateStaleRow({
      currentUpdatedAt: null,
      currentRowExists: true,
      expectedUpdatedAt: "not-a-date",
    })
    expect((r as any).code).toBe(BULK_ERRORS.invalidExpectedUpdatedAt)
  })

  it("assessBulkRowTarget surfaces STALE_ROW as the row-level machine code", () => {
    const assessed = assessBulkRowTarget({
      row: baseRow({ expected_updated_at: "2026-02-01T00:00:00.000Z" }),
      productExists: true,
      variantProductId: null,
      variantWasRequested: false,
      suppliersOk: { ok: true },
      currentCostRow: costRow(),
      targetAlreadySeen: false,
    })
    expect(assessed.ok).toBe(false)
    expect((assessed as any).code).toBe("STALE_ROW")
  })
})

describe("row-level validation codes", () => {
  it("PRODUCT_NOT_FOUND", () => {
    const r = assessBulkRowTarget({
      row: baseRow(),
      productExists: false,
      variantProductId: "prod_1",
      variantWasRequested: true,
      suppliersOk: { ok: true },
      currentCostRow: null,
      targetAlreadySeen: false,
    })
    expect((r as any).code).toBe("PRODUCT_NOT_FOUND")
  })

  it("VARIANT_NOT_FOUND", () => {
    const r = assessBulkRowTarget({
      row: baseRow({ variant_id: "variant_x" }),
      productExists: true,
      variantProductId: null,
      variantWasRequested: true,
      suppliersOk: { ok: true },
      currentCostRow: null,
      targetAlreadySeen: false,
    })
    expect((r as any).code).toBe("VARIANT_NOT_FOUND")
  })

  it("VARIANT_PRODUCT_MISMATCH", () => {
    const r = assessBulkRowTarget({
      row: baseRow({ variant_id: "variant_x" }),
      productExists: true,
      variantProductId: "prod_OTHER",
      variantWasRequested: true,
      suppliersOk: { ok: true },
      currentCostRow: null,
      targetAlreadySeen: false,
    })
    expect((r as any).code).toBe("VARIANT_PRODUCT_MISMATCH")
  })

  it("reuses supplier codes (supplier_not_found)", () => {
    const r = assessBulkRowTarget({
      row: baseRow(),
      productExists: true,
      variantProductId: null,
      variantWasRequested: false,
      suppliersOk: { ok: false, message: "supplier_not_found" },
      currentCostRow: null,
      targetAlreadySeen: false,
    })
    expect((r as any).code).toBe("supplier_not_found")
  })

  it("TARGET_DUPLICATE for a repeated (product, variant) target in one batch", () => {
    const r = assessBulkRowTarget({
      row: baseRow(),
      productExists: true,
      variantProductId: null,
      variantWasRequested: false,
      suppliersOk: { ok: true },
      currentCostRow: null,
      targetAlreadySeen: true,
    })
    expect((r as any).code).toBe("TARGET_DUPLICATE")
  })
})

describe("NULL-variant-safe find-then-upsert", () => {
  const rows = [
    costRow({ id: "pcost_v", variant_id: "variant_x", product_id: "prod_1" }),
    costRow({ id: "pcost_p", variant_id: null }),
  ]

  it("finds the product-level (variant_id IS NULL) row explicitly — the unique index does NOT dedupe NULLs", () => {
    expect(findTargetCostRow(rows, null)!.id).toBe("pcost_p")
    expect(findTargetCostRow(rows, "variant_x")!.id).toBe("pcost_v")
    expect(findTargetCostRow(rows, "missing")).toBeNull()
  })

  it("the target key keeps NULL distinct from other variants", () => {
    expect(costTargetKey("prod_1", null)).toBe(costTargetKey("prod_1", null))
    expect(costTargetKey("prod_1", null)).not.toBe(costTargetKey("prod_1", "variant_x"))
  })

  it("buildCostPayload writes variant_id as NULL (never a placeholder string)", () => {
    const payload = buildCostPayload("prod_1", null, baseRow({ supplier_cost_toman: 9000 }), "usr")
    expect(payload.variant_id).toBeNull()
    expect(payload.product_id).toBe("prod_1")
    expect(payload.updated_by).toBe("usr")
    expect(payload.supplier_cost_toman).toBe(9000)
  })

  it("a structured supplier_id wins over the legacy free-text name", () => {
    const payload = buildCostPayload(
      "prod_1",
      null,
      baseRow({ supplier_id: "sup_1", supplier_name: "legacy" }),
      "usr"
    )
    expect(payload.supplier_id).toBe("sup_1")
    expect(payload.supplier_name).toBeNull()
  })
})

describe("idempotency (no-op when unchanged)", () => {
  it("identical values + same updated_by -> no write (differs=false)", () => {
    const current = costRow()
    const payload = buildCostPayload("prod_1", null, baseRow(), current.updated_by)
    expect(costRowDiffers(current, payload)).toBe(false)
  })

  it("an omitted key cannot trip the diff", () => {
    const current = costRow()
    const payload = buildCostPayload("prod_1", null, baseRow(), current.updated_by)
    delete (payload as any).rounding
    expect(costRowDiffers(current, payload)).toBe(false)
  })

  it("a numeric change -> write", () => {
    const current = costRow()
    const payload = buildCostPayload(
      "prod_1",
      null,
      baseRow({ supplier_cost_toman: 61000 }),
      current.updated_by
    )
    expect(costRowDiffers(current, payload)).toBe(true)
  })

  it("an updated_by change -> write", () => {
    const current = costRow()
    const payload = buildCostPayload("prod_1", null, baseRow(), "usr_b")
    expect(costRowDiffers(current, payload)).toBe(true)
  })
})

describe("pricing engine path (reused, never duplicated)", () => {
  it("toPricingInput drops null cost fields (engine sees absent values)", () => {
    expect(toPricingInput(baseRow({ supplier_cost_toman: null })).supplier_cost_toman).toBeUndefined()
  })

  it("validateBulkCostRows reports engine errors with ENGINE_ERRORS + the engine codes", async () => {
    const scope = makeScope({ products: [{ id: "prod_1" }], variants: [], costRows: [] })
    const out = await validateBulkCostRows(scope, [baseRow({ shipping_cost_toman: -1 })])
    expect(out.ok).toHaveLength(0)
    expect(out.errors).toHaveLength(1)
    expect(out.errors[0].code).toBe(BULK_ERRORS.engineErrors)
    expect(out.errors[0].errors).toContain(PRICING_ERRORS.shippingCostInvalid)
  })

  it("G61-S3 — an ABSENT cost input -> PRICE_INPUTS_MISSING (never a 0 price)", async () => {
    const scope = makeScope({ products: [{ id: "prod_1" }], variants: [], costRows: [] })
    for (const missing of [
      baseRow({ supplier_cost_toman: null }),
      baseRow({ supplier_cost_toman: undefined }),
    ]) {
      const out = await validateBulkCostRows(scope, [missing])
      expect(out.ok).toHaveLength(0)
      expect(out.errors).toHaveLength(1)
      expect(out.errors[0].code).toBe(BULK_ERRORS.priceInputsMissing)
      expect(out.errors[0].errors).toContain(PRICING_ERRORS.supplierCostRequired)
    }
  })

  it("buildVariantPricingView exposes exactly the engine output (cost_source + stock defaults)", () => {
    const cost = costRow()
    const view = buildVariantPricingView({
      variant: {
        id: "variant_1",
        title: "V1",
        sku: "SKU1",
        product_id: "prod_1",
        manage_inventory: true,
        allow_backorder: false,
      },
      cost,
      costSource: "variant",
      live: null,
      saleList: null,
      percents: {},
      supplierLookup: new Map(),
      stock: null,
      nowMs: Date.now(),
    })
    expect(view.computed).toEqual(computePrices(cost))
    expect(view.cost_source).toBe("variant")
    expect(view.stock).toEqual({
      stocked_quantity: 0,
      reserved_quantity: 0,
      available_quantity: 0,
    })
  })
})

describe("dry run performs ZERO writes", () => {
  it("validateBulkCostRows only reads (module create/update never called)", async () => {
    let writes = 0
    const scope = makeScope(
      {
        products: [{ id: "prod_1" }],
        variants: [{ id: "variant_1", product_id: "prod_1" }],
        costRows: [],
      },
      () => {
        writes += 1
      }
    )
    const out = await validateBulkCostRows(scope, [baseRow({ variant_id: "variant_1" })])
    expect(out.ok).toHaveLength(1)
    expect(out.ok[0].computed.listToman).toBeGreaterThan(0)
    expect(writes).toBe(0)
  })

  it("a validation pass over multiple rows leaves the stored state untouched", async () => {
    let writes = 0
    const scope = makeScope(
      {
        products: [{ id: "prod_1" }],
        variants: [{ id: "variant_1", product_id: "prod_1" }],
        costRows: [],
      },
      () => {
        writes += 1
      }
    )
    await validateBulkCostRows(scope, [
      baseRow(),
      baseRow({ product_id: "prod_1", variant_id: "variant_1" }),
    ])
    expect(writes).toBe(0)
  })
})

/**
 * In-memory stand-in for the product-cost module service + its repository.
 * `baseRepository_.transaction(cb)` runs `cb(txManager)` and restores the
 * pre-batch snapshot on throw — exactly the all-or-nothing contract the real
 * MikroORM repository provides. Every service call records the transaction
 * manager it received so we can prove they all share ONE transaction.
 */
function makeTxScope(state: any[], opts: { failOnCreate?: number } = {}) {
  const txManager = { marker: "unit-tx" }
  const seen: unknown[] = []
  let creates = 0
  let updates = 0
  const repo = {
    transaction: async (cb: any) => {
      const snapshot = state.map((r) => ({ ...r }))
      try {
        return await cb(txManager)
      } catch (error) {
        state.length = 0
        state.push(...snapshot)
        throw error
      }
    },
  }
  const svc = {
    baseRepository_: repo,
    listProductCosts: async (filters: any, _config: any, ctx: any) => {
      seen.push(ctx?.transactionManager)
      const ids = Array.isArray(filters.product_id) ? filters.product_id : [filters.product_id]
      return state.filter((r) => ids.includes(r.product_id))
    },
    createProductCosts: async (data: any, ctx: any) => {
      seen.push(ctx?.transactionManager)
      creates += 1
      if (opts.failOnCreate && creates === opts.failOnCreate) throw new Error("boom")
      const row = { ...data, id: `pcost_new_${creates}`, updated_at: "2026-01-01T00:00:00.000Z" }
      state.push(row)
      return row
    },
    updateProductCosts: async (input: any, ctx: any) => {
      seen.push(ctx?.transactionManager)
      updates += 1
      const idx = state.findIndex((r) => r.id === input.id)
      if (idx >= 0) {
        state[idx] = { ...state[idx], ...input, updated_at: "2026-01-02T00:00:00.000Z" }
      }
      return state[idx]
    },
  }
  const scope = { resolve: (key: string) => (key === PRODUCT_COST_MODULE ? svc : null) }
  return {
    scope,
    state,
    seen,
    tx: txManager,
    get creates() {
      return creates
    },
    get updates() {
      return updates
    },
  }
}

describe("non-dry-run: all-or-nothing inside ONE transaction", () => {
  it("rolls the whole batch back when one row write fails", async () => {
    const h = makeTxScope([costRow()], { failOnCreate: 2 })
    const rows = [
      baseRow({ product_id: "prod_1", variant_id: "variant_a" }),
      baseRow({ product_id: "prod_1", variant_id: "variant_b" }),
    ]

    let threw = false
    try {
      await applyCostRowsInTransaction(h.scope, rows, "usr_test")
    } catch {
      threw = true
    }
    expect(threw).toBe(true)
    // rollback restored the pre-batch state (nothing committed)
    expect(h.state.filter((r) => r.product_id === "prod_1").length).toBe(1)
    expect(h.creates).toBe(2)
    // every service call ran inside the SAME transaction manager
    expect(h.seen.length).toBeGreaterThan(0)
    expect(h.seen.every((tm) => tm === h.tx)).toBe(true)
  })

  it("commits every row when all writes succeed", async () => {
    const h = makeTxScope([])
    const saved = await applyCostRowsInTransaction(
      h.scope,
      [
        baseRow({ product_id: "prod_1", variant_id: "variant_a" }),
        baseRow({ product_id: "prod_1", variant_id: "variant_b" }),
      ],
      "usr_test"
    )
    expect(saved).toHaveLength(2)
    expect(h.state).toHaveLength(2)
    expect(h.seen.every((tm) => tm === h.tx)).toBe(true)
  })

  it("is a no-op for an unchanged row (idempotent — no create, no update)", async () => {
    const h = makeTxScope([costRow()])
    const saved = await applyCostRowsInTransaction(h.scope, [baseRow()], "usr_a")
    expect(saved).toHaveLength(1)
    expect(h.creates).toBe(0)
    expect(h.updates).toBe(0)
    expect(h.state).toHaveLength(1)
  })

  it("updates (never re-creates) an existing target whose values changed", async () => {
    const h = makeTxScope([costRow()])
    const saved = await applyCostRowsInTransaction(
      h.scope,
      [baseRow({ supplier_cost_toman: 61000 })],
      "usr_a"
    )
    expect(saved).toHaveLength(1)
    expect(h.creates).toBe(0)
    expect(h.updates).toBe(1)
    expect(h.state).toHaveLength(1)
    expect(h.state[0].supplier_cost_toman).toBe(61000)
  })
})

describe("G61-S2 FIX — no transaction must THROW (never degrade silently)", () => {
  it("throws COST_TRANSACTION_UNAVAILABLE when the repository has no transaction()", async () => {
    const svc = {
      // A repository that CANNOT open a transaction but exposes the old
      // getFreshManager() fallback — the S1 code silently used it.
      baseRepository_: { getFreshManager: () => ({ marker: "silent-fallback" }) },
      listProductCosts: async () => [],
      createProductCosts: async (d: any) => d,
      updateProductCosts: async (d: any) => d,
    }
    const scope = { resolve: (key: string) => (key === PRODUCT_COST_MODULE ? svc : null) }
    await expect(applyCostRowsInTransaction(scope, [baseRow()], "usr_a")).rejects.toThrow(
      "COST_TRANSACTION_UNAVAILABLE"
    )
  })

  it("throws COST_TRANSACTION_UNAVAILABLE when the service has no repository at all", async () => {
    const svc = {
      listProductCosts: async () => [],
      createProductCosts: async (d: any) => d,
      updateProductCosts: async (d: any) => d,
    }
    const scope = { resolve: (key: string) => (key === PRODUCT_COST_MODULE ? svc : null) }
    await expect(applyCostRowsInTransaction(scope, [baseRow()], "usr_a")).rejects.toThrow(
      "COST_TRANSACTION_UNAVAILABLE"
    )
  })
})

/**
 * G61-S3 — apply=1 scope: cost rows live in a TRANSACTIONAL repository (the
 * makeTxScope fake) and the batched pricing readers that loadPricingApplyState
 * consumes are faked (variants via the product module; live prices / percents /
 * sale lists via the mocked dbPool + getProductSaleInfoBulk). Price WRITES go
 * through the mocked writers, so we assert on writer CALLS, never a DB.
 */
function makeApplyScope(data: {
  products: Array<{ id: string }>
  variants: Array<{ id: string; product_id: string }>
  costRows?: any[]
}) {
  const tx = makeTxScope((data.costRows ?? []).map((r) => ({ ...r })))
  const productSvc = {
    listProducts: async (filters: any) =>
      data.products.filter((p) => (filters.id ?? []).includes(p.id)),
    listProductVariants: async (filters: any) => {
      const list = data.variants
      if (filters.id) return list.filter((v) => (filters.id as string[]).includes(v.id))
      if (filters.product_id)
        return list.filter((v) => (filters.product_id as string[]).includes(v.product_id))
      return list
    },
  }
  const scope = {
    resolve: (key: string) =>
      key === PRODUCT_COST_MODULE
        ? tx.scope.resolve(PRODUCT_COST_MODULE)
        : key === Modules.PRODUCT
          ? productSvc
          : null,
  }
  return { scope, state: tx.state, tx }
}

describe("G61-S3 — apply=1 (bulk «ذخیره و اعمال»)", () => {
  // product-level, auto, sale_enabled true — computePrices is the shared engine.
  const computed = computePrices(costRow())

  beforeEach(() => {
    mockApplyWorkflowRun.mockReset()
    ;(upsertSalePrice as jest.Mock).mockReset()
    ;(deactivateSalePrice as jest.Mock).mockReset()
    ;(getProductSaleInfoBulk as jest.Mock).mockReset()
    ;(dbPool.query as jest.Mock).mockReset()

    mockApplyWorkflowRun.mockResolvedValue({ result: [] })
    ;(upsertSalePrice as jest.Mock).mockResolvedValue({ ok: true, status: 200, body: {} })
    ;(deactivateSalePrice as jest.Mock).mockResolvedValue({ ok: true, status: 200, body: {} })
    ;(getProductSaleInfoBulk as jest.Mock).mockResolvedValue(new Map())
    ;(dbPool.query as jest.Mock).mockResolvedValue({ rows: [] })
  })

  it("APPLY_MAX_ROWS (50) caps apply=1; the plain path keeps MAX_ROWS", () => {
    expect(APPLY_MAX_ROWS).toBe(50)
    expect(enforceApplyMaxRows(true, APPLY_MAX_ROWS).ok).toBe(true)
    expect(enforceApplyMaxRows(true, APPLY_MAX_ROWS + 1)).toEqual({
      ok: false,
      code: BULK_ERRORS.maxRows,
    })
    expect(enforceApplyMaxRows(false, MAX_ROWS).ok).toBe(true)
    expect(enforceApplyMaxRows(false, MAX_ROWS + 1).ok).toBe(true)
  })

  it("G61-S3b — a 2-variant product -> VARIANT_COUNT_UNSUPPORTED, ZERO writes (never pick variants[0])", async () => {
    const h = makeApplyScope({
      products: [{ id: "prod_1" }],
      variants: [
        { id: "variant_1", product_id: "prod_1" },
        { id: "variant_2", product_id: "prod_1" },
      ],
      costRows: [costRow()],
    })
    const rows = [baseRow()]
    const validation = await validateBulkCostRows(h.scope, rows)
    expect(validation.ok).toHaveLength(0)
    expect(validation.errors[0].code).toBe(BULK_ERRORS.variantCountUnsupported)

    const out = await applyBulkCostsWithPrices(h.scope, rows, validation, "usr_a")

    expect(out.applied).toHaveLength(0)
    expect(out.failed).toEqual([
      {
        product_id: "prod_1",
        code: BULK_ERRORS.variantCountUnsupported,
        message: BULK_ERRORS.variantCountUnsupported,
      },
    ])
    // No cost-row write, no price write — the row is zero-write end to end.
    expect(mockApplyWorkflowRun).not.toHaveBeenCalled()
    expect(upsertSalePrice).not.toHaveBeenCalled()
    expect(deactivateSalePrice).not.toHaveBeenCalled()
    expect(h.tx.creates).toBe(0)
    expect(h.tx.updates).toBe(0)
  })

  it("saves cost rows AND applies computed prices through the shared writer", async () => {
    const h = makeApplyScope({
      products: [{ id: "prod_1" }],
      variants: [{ id: "variant_1", product_id: "prod_1" }],
      costRows: [costRow()],
    })
    const rows = [baseRow()]
    const validation = await validateBulkCostRows(h.scope, rows)
    expect(validation.errors).toHaveLength(0)

    const out = await applyBulkCostsWithPrices(h.scope, rows, validation, "usr_a")

    expect(out.failed).toHaveLength(0)
    expect(out.applied).toEqual([
      { product_id: "prod_1", list_toman: computed.listToman, sale_toman: computed.specialToman },
    ])
    // list -> updateProductVariantsWorkflow (same payload the admin form posts);
    // special -> upsertSalePrice (same writer /admin/sale-prices uses).
    expect(mockApplyWorkflowRun).toHaveBeenCalledTimes(1)
    const runInput = (mockApplyWorkflowRun.mock.calls[0][0] as any).input
    expect(runInput.product_variants[0].id).toBe("variant_1")
    expect(runInput.product_variants[0].prices[0].currency_code).toBe("irr")
    expect(runInput.product_variants[0].prices[0].amount).toBe(computed.listToman! * 10)
    expect(upsertSalePrice).toHaveBeenCalledTimes(1)
    expect(deactivateSalePrice).not.toHaveBeenCalled()
  })
it("re-apply over an already-applied state performs ZERO writes (idempotent)", async () => {
    const listRial = computed.listToman! * 10
    const specialRial = computed.specialToman! * 10
    ;(getProductSaleInfoBulk as jest.Mock).mockResolvedValue(
      new Map([
        [
          "prod_1",
          {
            variants: [
              {
                variant_id: "variant_1",
                base_amount: listRial,
                sale_amount: specialRial,
                discount_percent: computed.specialPercent,
                price_list_type: "sale",
              },
            ],
          },
        ],
      ])
    )
    ;(dbPool.query as jest.Mock).mockImplementation(async (sql: string) => {
      if (String(sql).includes("price_list")) {
        return {
          rows: [
            {
              id: "pl_1",
              title: "sale:variant_1",
              status: "active",
              starts_at: null,
              ends_at: null,
              amount: specialRial,
            },
          ],
        }
      }
      return {
        rows: [
          { id: "prod_1", metadata: { sale_percents: { variant_1: computed.specialPercent } } },
        ],
      }
    })

    const h = makeApplyScope({
      products: [{ id: "prod_1" }],
      variants: [{ id: "variant_1", product_id: "prod_1" }],
      costRows: [costRow()],
    })
    const rows = [baseRow()]
    const validation = await validateBulkCostRows(h.scope, rows)
    const out = await applyBulkCostsWithPrices(h.scope, rows, validation, "usr_a")

    expect(out.failed).toHaveLength(0)
    expect(out.applied[0].list_toman).toBe(computed.listToman)
    // nothing drifted -> plan ["skip"] -> no cost write, no price write
    expect(mockApplyWorkflowRun).not.toHaveBeenCalled()
    expect(upsertSalePrice).not.toHaveBeenCalled()
    expect(deactivateSalePrice).not.toHaveBeenCalled()
    expect(h.tx.creates).toBe(0)
    expect(h.tx.updates).toBe(0)
  })
it("PRICE_INPUTS_MISSING fails the product and writes NOTHING (never a 0 price)", async () => {
    const h = makeApplyScope({
      products: [{ id: "prod_1" }],
      variants: [{ id: "variant_1", product_id: "prod_1" }],
      costRows: [costRow()],
    })
    const rows = [baseRow({ supplier_cost_toman: null })]
    const validation = await validateBulkCostRows(h.scope, rows)
    expect(validation.errors[0].code).toBe(BULK_ERRORS.priceInputsMissing)

    const out = await applyBulkCostsWithPrices(h.scope, rows, validation, "usr_a")

    expect(out.applied).toHaveLength(0)
    expect(out.failed).toEqual([
      {
        product_id: "prod_1",
        code: BULK_ERRORS.priceInputsMissing,
        message: BULK_ERRORS.priceInputsMissing,
      },
    ])
    expect(mockApplyWorkflowRun).not.toHaveBeenCalled()
    expect(upsertSalePrice).not.toHaveBeenCalled()
    expect(h.tx.creates).toBe(0)
    expect(h.tx.updates).toBe(0)
    expect(h.state.filter((r) => r.product_id === "prod_1")).toHaveLength(1)
  })

  it("STALE_ROW fails only that product; the rest of the batch still applies", async () => {
    const h = makeApplyScope({
      products: [{ id: "prod_1" }, { id: "prod_2" }],
      variants: [
        { id: "variant_1", product_id: "prod_1" },
        { id: "variant_2", product_id: "prod_2" },
      ],
      costRows: [
        costRow({ id: "pcost_1", product_id: "prod_1", updated_at: "2026-03-03T00:00:00.000Z" }),
        costRow({ id: "pcost_2", product_id: "prod_2" }),
      ],
    })
    const rows = [
      baseRow({ product_id: "prod_1", expected_updated_at: "2020-01-01T00:00:00.000Z" }),
      baseRow({ product_id: "prod_2" }),
    ]
    const validation = await validateBulkCostRows(h.scope, rows)
    expect(validation.errors[0].code).toBe(BULK_ERRORS.staleRow)

    const out = await applyBulkCostsWithPrices(h.scope, rows, validation, "usr_a")

    expect(out.failed).toEqual([
      expect.objectContaining({ product_id: "prod_1", code: BULK_ERRORS.staleRow }),
    ])
    expect(out.applied.map((a) => a.product_id)).toEqual(["prod_2"])
  })

  it("dry run never reaches a price writer (validateBulkCostRows alone)", async () => {
    const h = makeApplyScope({
      products: [{ id: "prod_1" }],
      variants: [{ id: "variant_1", product_id: "prod_1" }],
      costRows: [],
    })
    await validateBulkCostRows(h.scope, [baseRow()])
    expect(mockApplyWorkflowRun).not.toHaveBeenCalled()
    expect(upsertSalePrice).not.toHaveBeenCalled()
    expect(deactivateSalePrice).not.toHaveBeenCalled()
    expect(h.tx.creates).toBe(0)
    expect(h.state).toHaveLength(0)
  })
})