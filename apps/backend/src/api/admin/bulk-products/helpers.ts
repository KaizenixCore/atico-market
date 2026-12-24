import { z } from "zod"
import { Modules } from "@medusajs/framework/utils"
import {
  computePrices,
  ROUNDING_STEPS,
  type PricingCostInput,
  type PricingResult,
} from "../../../lib/pricing-engine"
import { dbPool, readSalePercents } from "../../../lib/sale-price-writer"
import { getProductSaleInfoBulk } from "../../../lib/price-sale-info"
// G61-S3 — the bulk "ذخیره و اعمال" path writes prices through the SAME writer
// the single-product pricing tab uses (see lib/price-apply for the doc).
import { applyVariantPrices } from "../../../lib/price-apply"
import {
  CostRowSchema,
  resolveCostService,
  resolveSaleChipState,
  tomanToStored,
  type CostRowRecord,
  type SaleListInfo,
} from "../product-pricing/helpers"
import {
  buildSupplierView,
  evaluateSupplierSelection,
  loadSupplierLookup,
  type SupplierRow,
} from "../suppliers/helpers"

/**
 * G61-S1 — shared helpers for /admin/bulk-products/* (bulk READ + bulk COST).
 *
 * The bulk read reuses the SAME price sources as /admin/product-pricing/:id
 * (the storefront's price tables + the pricing engine), but loads N products in
 * batched queries — no N+1 per product.
 *
 * The bulk cost write reuses the product-cost MODULE SERVICE (the only writer
 * of product_cost) inside ONE transaction (see applyCostRowsInTransaction for
 * the transaction choice rationale).
 *
 * ADMIN-ONLY by route placement: there is deliberately no /store counterpart,
 * so cost / supplier data can never appear in a storefront payload.
 */

/** Hard cap for one request: ids, view rows and cost rows are all bounded. */
export const MAX_ROWS = 500
export const DEFAULT_VIEW_LIMIT = 50

/**
 * G61-S3b — the catalog is SINGLE-VARIANT today (owner: may become
 * multi-variant later). Until multi-variant support exists, any product whose
 * variant count != 1 is refused with VARIANT_COUNT_UNSUPPORTED — the bulk code
 * NEVER falls back to `variants[0]` of a multi-variant product. Shared by the
 * S2 create/update guards and the S3 bulk price-apply guard.
 */
export const SUPPORTED_VARIANT_COUNT = 1

/** Pure — the single-variant invariant. */
export function isSupportedVariantCount(count: number): boolean {
  return count === SUPPORTED_VARIANT_COUNT
}

/**
 * G61-S3 — when apply=1 (save cost rows AND apply prices in one call) the
 * write path is heavier (per-product transactions + price writes), so the cap
 * drops from MAX_ROWS to APPLY_MAX_ROWS.
 */
export const APPLY_MAX_ROWS = 50

/** G61 — machine codes for the bulk endpoints (the admin UI translates them). */
export const BULK_ERRORS = {
  productNotFound: "PRODUCT_NOT_FOUND",
  variantNotFound: "VARIANT_NOT_FOUND",
  variantProductMismatch: "VARIANT_PRODUCT_MISMATCH",
  targetDuplicate: "TARGET_DUPLICATE",
  staleRow: "STALE_ROW",
  invalidExpectedUpdatedAt: "INVALID_EXPECTED_UPDATED_AT",
  engineErrors: "ENGINE_ERRORS",
  maxRows: "max_rows",
  // G61-S3 — apply=1: the cost input the engine needs is absent (never write
  // a 0 price for it) / an infrastructure failure while applying prices.
  priceInputsMissing: "PRICE_INPUTS_MISSING",
  priceApplyFailed: "PRICE_APPLY_FAILED",
  // G61-S3b — the target product is not exactly single-variant (unsupported
  // today): reported as a row error, and NOTHING is written for that product.
  variantCountUnsupported: "VARIANT_COUNT_UNSUPPORTED",
} as const

const roundingSchema = z
  .number()
  .int()
  .refine((v) => (ROUNDING_STEPS as readonly number[]).includes(v), {
    message: "rounding_invalid",
  })

/**
 * A bulk cost row = the single-product cost row + `product_id` (the target)
 * + optional `expected_updated_at` for optimistic concurrency (STALE_ROW).
 * `variant_id` is optional: absent/null = product-level cost row.
 */
export const BulkCostRowSchema = CostRowSchema.extend({
  product_id: z.string().min(1),
  variant_id: z.string().min(1).nullable().optional(),
  /** G61 — ISO timestamp of the row the client last saw; mismatch -> STALE_ROW. */
  expected_updated_at: z.string().max(80).nullable().optional(),
  supplier_cost_toman: z.number().nonnegative().nullable().optional(),
  shipping_cost_toman: z.number().nonnegative().nullable().optional(),
  profit_percent: z.number().nonnegative().nullable().optional(),
  profit_fixed_toman: z.number().nonnegative().nullable().optional(),
  special_profit_percent: z.number().nonnegative().nullable().optional(),
  special_profit_fixed_toman: z.number().nonnegative().nullable().optional(),
  rounding: roundingSchema.optional(),
})

export const BulkCostBodySchema = z.object({
  rows: z.array(BulkCostRowSchema).min(1).refine((rows) => rows.length <= MAX_ROWS, {
    message: BULK_ERRORS.maxRows,
  }),
})

/** @see parseBulkViewParams — without `ids` the query MUST be paginated. */
export const BulkViewBodySchema = z.object({
  ids: z.array(z.string().min(1)).max(MAX_ROWS).optional(),
  limit: z.number().int().min(1).max(MAX_ROWS).optional(),
  offset: z.number().int().min(0).optional(),
  q: z.string().max(200).optional(),
  status: z.enum(["draft", "proposed", "published", "rejected", "archived"]).optional(),
})

export type BulkCostRowInput = z.infer<typeof BulkCostRowSchema>

/**
 * Pure — derive the writer identity for a request. G61 amendment: updated_by
 * ALWAYS comes from the authenticated actor (req.auth_context.actor_id); any
 * value the client put on the body is deliberately ignored (never trusted).
 */
export function resolveUpdatedBy(authActorId: unknown, _ignoredBodyValue: unknown): string | null {
  if (typeof authActorId === "string" && authActorId.length > 0) return authActorId
  return null
}

/**
 * Pure — clamp the view body into a bounded query. The ONLY way to get every
 * product is ids[] <= MAX_ROWS; the id-less path is always limit<=500 + offset.
 */
export function parseBulkViewParams(data: z.infer<typeof BulkViewBodySchema>): {
  ids: string[] | null
  limit: number
  offset: number
  q: string | null
  status: string | null
} {
  const ids = data.ids && data.ids.length > 0 ? data.ids : null
  const limit = ids
    ? Math.min(MAX_ROWS, Math.max(1, ids.length))
    : Math.min(MAX_ROWS, Math.max(1, data.limit ?? DEFAULT_VIEW_LIMIT))
  const offset = ids ? 0 : Math.max(0, data.offset ?? 0)
  const qRaw = (data.q ?? "").trim()
  return {
    ids,
    limit,
    offset,
    q: qRaw.length > 0 ? qRaw : null,
    status: data.status ?? null,
  }
}

// ── cost-row read + pure target validation ───────────────────────────────────

/** A cost row (CostRowRecord) plus the optimistic-concurrency timestamp. */
export interface CostRowWithUpdatedAt extends CostRowRecord {
  updated_at: string | null
}

/** bigNumber columns may arrive as BigNumber-ish objects; normalise to number. */
function num(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") return null
  if (typeof raw === "object" && "numeric" in (raw as any)) {
    const n = Number((raw as any).numeric)
    return Number.isFinite(n) ? n : null
  }
  const n = Number(raw as any)
  return Number.isFinite(n) ? n : null
}

function toIso(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === "") return null
  const d = new Date(raw as any)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

export function toCostRowRecord(r: any): CostRowRecord {
  return {
    id: r.id,
    product_id: r.product_id,
    variant_id: r.variant_id ?? null,
    pricing_mode: r.pricing_mode ?? "auto",
    supplier_name: r.supplier_name ?? null,
    supplier_id: r.supplier_id ?? null,
    supplier_cost_toman: num(r.supplier_cost_toman),
    shipping_cost_toman: num(r.shipping_cost_toman),
    profit_mode: r.profit_mode ?? "percent",
    profit_percent: num(r.profit_percent),
    profit_fixed_toman: num(r.profit_fixed_toman),
    special_profit_mode: r.special_profit_mode ?? null,
    special_profit_percent: num(r.special_profit_percent),
    special_profit_fixed_toman: num(r.special_profit_fixed_toman),
    rounding: r.rounding ?? 1000,
    sale_enabled: r.sale_enabled === true,
    updated_by: r.updated_by ?? null,
  }
}

export function toCostRow(r: any): CostRowWithUpdatedAt {
  return { ...toCostRowRecord(r), updated_at: toIso(r.updated_at) }
}

/** Batched cost-row read for MANY products (one module-service call). */
export async function listCostRowsBulk(
  scope: any,
  productIds: string[]
): Promise<CostRowWithUpdatedAt[]> {
  const ids = Array.from(new Set((productIds || []).filter((v) => typeof v === "string")))
  if (ids.length === 0) return []
  const svc = resolveCostService(scope)
  const rows = (await svc.listProductCosts({ product_id: ids }, {})) || []
  return rows.map(toCostRow)
}

/** Deterministic target key: `\u0001` can never appear in a medusa id. */
export function costTargetKey(productId: string, variantId: string | null): string {
  return `${productId}\u0001${variantId ?? ""}`
}

/**
 * NULL-safe lookup: the partial unique index (product_id, variant_id) does NOT
 * dedupe rows whose variant_id IS NULL (Postgres treats NULLs as distinct), so
 * the existing-row lookup is explicit in JS against `variant_id === null`.
 */
export function findTargetCostRow(
  rows: CostRowWithUpdatedAt[],
  variantId: string | null
): CostRowWithUpdatedAt | null {
  for (const r of rows) {
    if (r.variant_id === variantId) return r
  }
  return null
}

function toMs(v: string | null): number | null {
  if (!v) return null
  const t = Date.parse(v)
  return Number.isNaN(t) ? null : t
}

/**
 * Pure — optimistic-concurrency check. expected === null/undefined/"" disables
 * the check (a client that saw no row, or a creating request, never trips it).
 */
export function evaluateStaleRow(input: {
  currentUpdatedAt: string | null
  currentRowExists: boolean
  expectedUpdatedAt: string | null | undefined
}): { ok: true } | { ok: false; code: string } {
  const expected = input.expectedUpdatedAt
  if (expected === null || expected === undefined || expected.trim() === "") {
    return { ok: true }
  }
  if (toMs(expected) === null) {
    return { ok: false, code: BULK_ERRORS.invalidExpectedUpdatedAt }
  }
  if (!input.currentRowExists || input.currentUpdatedAt === null) {
    return { ok: false, code: BULK_ERRORS.staleRow }
  }
  if (toMs(input.currentUpdatedAt) !== toMs(expected)) {
    return { ok: false, code: BULK_ERRORS.staleRow }
  }
  return { ok: true }
}

/**
 * Pure — row-level target validation (product/variant/supplier/stale/dupe).
 * Existence facts are resolved ONCE per batch by validateBulkCostRows and
 * passed in, so this function is unit-testable without a DB.
 */
export function assessBulkRowTarget(input: {
  row: BulkCostRowInput
  productExists: boolean
  /** product_id of the target variant; null when the variant doesn't exist. */
  variantProductId: string | null
  variantWasRequested: boolean
  suppliersOk: { ok: true } | { ok: false; message: string }
  currentCostRow: CostRowWithUpdatedAt | null
  targetAlreadySeen: boolean
}): { ok: true } | { ok: false; code: string; message: string } {
  if (!input.productExists) {
    return { ok: false, code: BULK_ERRORS.productNotFound, message: BULK_ERRORS.productNotFound }
  }
  if (input.variantWasRequested) {
    if (input.variantProductId === null) {
      return { ok: false, code: BULK_ERRORS.variantNotFound, message: BULK_ERRORS.variantNotFound }
    }
    if (input.variantProductId !== input.row.product_id) {
      return {
        ok: false,
        code: BULK_ERRORS.variantProductMismatch,
        message: BULK_ERRORS.variantProductMismatch,
      }
    }
  }
  if (!input.suppliersOk.ok) {
    return { ok: false, code: input.suppliersOk.message, message: input.suppliersOk.message }
  }
  if (input.targetAlreadySeen) {
    return { ok: false, code: BULK_ERRORS.targetDuplicate, message: BULK_ERRORS.targetDuplicate }
  }
  const stale = evaluateStaleRow({
    currentUpdatedAt: input.currentCostRow?.updated_at ?? null,
    currentRowExists: input.currentCostRow !== null,
    expectedUpdatedAt: input.row.expected_updated_at,
  })
  if (!stale.ok) return { ok: false, code: stale.code, message: stale.code }
  return { ok: true }
}

/** Pure — map a bulk row onto the engine's input shape (null -> absent). */
export function toPricingInput(row: BulkCostRowInput): PricingCostInput {
  return {
    supplier_cost_toman: row.supplier_cost_toman ?? undefined,
    shipping_cost_toman: row.shipping_cost_toman ?? undefined,
    profit_mode: row.profit_mode ?? undefined,
    profit_percent: row.profit_percent ?? undefined,
    profit_fixed_toman: row.profit_fixed_toman ?? undefined,
    special_profit_mode: row.special_profit_mode ?? undefined,
    special_profit_percent: row.special_profit_percent ?? undefined,
    special_profit_fixed_toman: row.special_profit_fixed_toman ?? undefined,
    rounding: row.rounding ?? undefined,
    sale_enabled: row.sale_enabled ?? undefined,
  }
}

// ── dry-run / non-dry-run row validation ─────────────────────────────────────

function uniqueStrings(values: Array<string | null | undefined>): string[] {
  return Array.from(
    new Set(values.filter((v): v is string => typeof v === "string" && v.length > 0))
  )
}

/** The cost fields a bulk row may set (payload assignable keys). */
export const BULK_EDITABLE_FIELDS = [
  "pricing_mode",
  "supplier_name",
  "supplier_id",
  "supplier_cost_toman",
  "shipping_cost_toman",
  "profit_mode",
  "profit_percent",
  "profit_fixed_toman",
  "special_profit_mode",
  "special_profit_percent",
  "special_profit_fixed_toman",
  "rounding",
  "sale_enabled",
] as const

export interface BulkRowOk {
  index: number
  product_id: string
  variant_id: string | null
  /** Dry-run evidence: the engine's computed prices for this row's inputs. */
  computed: PricingResult
  /** The row this write would UPDATE (null = it would INSERT). */
  existing_id: string | null
  /** false = idempotent no-op (values + actor already identical). */
  changed: boolean
}

export interface BulkRowError {
  index: number
  product_id: string
  variant_id: string | null
  code: string
  message: string
  /** Present for code = ENGINE_ERRORS (the engine's own error codes). */
  errors?: string[]
  warnings?: string[]
}

/**
 * G61-S3 — pure: apply=1 enforces its own, tighter row cap (APPLY_MAX_ROWS).
 * The plain path keeps the schema-level MAX_ROWS (=500).
 */
export function enforceApplyMaxRows(
  applyPrices: boolean,
  rowsLength: number
): { ok: true } | { ok: false; code: string } {
  if (applyPrices && rowsLength > APPLY_MAX_ROWS) {
    return { ok: false, code: BULK_ERRORS.maxRows }
  }
  return { ok: true }
}

/**
 * Validate a whole batch WITHOUT WRITING ANYTHING (the dry-run core).
 *
 * All existence facts (products, variants, suppliers, current cost rows) are
 * resolved ONCE per batch: 4 reads total, regardless of row count. Each row is
 * then checked against those facts and run through the pricing engine, so a
 * dry run returns exactly what a real write would compute and reject — and
 * performs zero create/update calls.
 */
export async function validateBulkCostRows(
  scope: any,
  rows: BulkCostRowInput[]
): Promise<{ ok: BulkRowOk[]; errors: BulkRowError[] }> {
  const list = rows || []
  const productIds = uniqueStrings(list.map((r) => r.product_id))
  const variantIds = uniqueStrings(list.map((r) => r.variant_id ?? null))
  const supplierIds = uniqueStrings(list.map((r) => r.supplier_id ?? null))

  let productSet = new Set<string>()
  if (productIds.length > 0) {
    const svc = scope.resolve(Modules.PRODUCT) as any
    const found = await svc.listProducts({ id: productIds }, { take: productIds.length, select: ["id"] })
    productSet = new Set((found || []).map((p: any) => p.id))
  }
  const variantMap = new Map<string, string>()
  if (variantIds.length > 0) {
    const svc = scope.resolve(Modules.PRODUCT) as any
    const found = await svc.listProductVariants(
      { id: variantIds },
      { take: variantIds.length, select: ["id", "product_id"] }
    )
    for (const v of found || []) variantMap.set(v.id, v.product_id)
  }

  // G61-S3b — per-product variant counts (ONE batched read) for the
  // single-variant guard: the bulk price write targets whole products, so a
  // product that is not exactly single-variant is UNSUPPORTED.
  const variantCountByProduct = new Map<string, number>()
  if (productIds.length > 0) {
    const allVariants = await loadVariantsForProducts(scope, productIds)
    for (const v of allVariants) {
      variantCountByProduct.set(v.product_id, (variantCountByProduct.get(v.product_id) ?? 0) + 1)
    }
  }

  const suppliers = await loadSupplierLookup(scope, supplierIds)
  const costRows = await listCostRowsBulk(scope, productIds)
  const costByTarget = new Map<string, CostRowWithUpdatedAt>()
  for (const r of costRows) costByTarget.set(costTargetKey(r.product_id, r.variant_id), r)

  const ok: BulkRowOk[] = []
  const errors: BulkRowError[] = []
  const seen = new Set<string>()

  list.forEach((row, index) => {
    const variantId = row.variant_id ?? null
    const variantWasRequested = row.variant_id !== undefined && row.variant_id !== null
    const targetKey = costTargetKey(row.product_id, variantId)
    const targetAlreadySeen = seen.has(targetKey)
    seen.add(targetKey)

    const supplierRow = row.supplier_id ? suppliers.get(row.supplier_id) ?? null : null
    const supplierVerdict = evaluateSupplierSelection({
      supplierId: row.supplier_id ?? null,
      supplier: row.supplier_id ? supplierRow : undefined,
    })

    const assessed = assessBulkRowTarget({
      row,
      productExists: productSet.has(row.product_id),
      variantProductId: variantWasRequested ? variantMap.get(row.variant_id!) ?? null : null,
      variantWasRequested,
      suppliersOk: supplierVerdict,
      currentCostRow: costByTarget.get(targetKey) ?? null,
      targetAlreadySeen,
    })
    if (!assessed.ok) {
      errors.push({
        index,
        product_id: row.product_id,
        variant_id: variantId,
        code: assessed.code,
        message: assessed.message,
      })
      return
    }

    const computed = computePrices(toPricingInput(row))
    if (computed.errors.length > 0) {
      // G61-S3 — an ABSENT cost input (the engine's supplier_cost_required) is
      // reported as PRICE_INPUTS_MISSING so the admin UI can mark the row
      // specially and the apply path NEVER writes a 0 price for it. Other
      // engine failures keep the ENGINE_ERRORS block.
      const missingCostInput =
        row.supplier_cost_toman === undefined || row.supplier_cost_toman === null
      errors.push({
        index,
        product_id: row.product_id,
        variant_id: variantId,
        code: missingCostInput ? BULK_ERRORS.priceInputsMissing : BULK_ERRORS.engineErrors,
        message: missingCostInput
          ? BULK_ERRORS.priceInputsMissing
          : BULK_ERRORS.engineErrors,
        errors: computed.errors,
        warnings: computed.warnings,
      })
      return
    }

    // G61-S3b — SINGLE-VARIANT guard. Placed AFTER the engine block so an
    // absent cost input still reports PRICE_INPUTS_MISSING (the more specific
    // row error). A product with != 1 variant is UNSUPPORTED: every one of its
    // rows stops here, so the apply path performs ZERO writes for it.
    if (!isSupportedVariantCount(variantCountByProduct.get(row.product_id) ?? 0)) {
      errors.push({
        index,
        product_id: row.product_id,
        variant_id: variantId,
        code: BULK_ERRORS.variantCountUnsupported,
        message: BULK_ERRORS.variantCountUnsupported,
      })
      return
    }

    const current = costByTarget.get(targetKey) ?? null
    const payload = buildCostPayload(row.product_id, variantId, row, null)
    const changed = current === null || costRowDiffers(current, payload)
    ok.push({
      index,
      product_id: row.product_id,
      variant_id: variantId,
      computed,
      existing_id: current?.id ?? null,
      changed,
    })
  })

  return { ok, errors }
}

// ── write path (idempotency + ONE transaction) ───────────────────────────────

/** Fields compared for the idempotency diff (editable cost fields + the actor). */
const DIFF_FIELDS = [...BULK_EDITABLE_FIELDS, "updated_by"] as const

/**
 * Pure — the module-service payload for one target. Sparse by design: an
 * omitted field is NOT written (so the idempotency diff can never be tripped by
 * a key the caller did not send). G60-A: a structured supplier_id always wins,
 * so the legacy free-text supplier_name is nulled alongside it.
 */
export function buildCostPayload(
  productId: string,
  variantId: string | null,
  row: BulkCostRowInput,
  updatedBy: string | null
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    product_id: productId,
    variant_id: variantId,
    updated_by: updatedBy,
  }
  for (const key of BULK_EDITABLE_FIELDS) {
    if ((row as any)[key] !== undefined) payload[key] = (row as any)[key]
  }
  if (payload.supplier_id) payload.supplier_name = null
  return payload
}

/**
 * Pure — does writing {payload} change {current}? Only keys actually present in
 * the payload are compared (an omitted key is not an edit), and updated_by is
 * part of the comparison so an actor-only change is still a write.
 */
export function costRowDiffers(
  current: CostRowRecord,
  payload: Record<string, unknown>
): boolean {
  for (const key of DIFF_FIELDS) {
    if (!(key in payload)) continue
    if ((current as any)[key] !== payload[key]) return true
  }
  return false
}

/**
 * Apply a validated batch inside ONE transaction.
 *
 * TRANSACTION CHOICE (Task B "verify the transaction path"): we use the
 * product-cost MODULE SERVICE, never raw pg. Every write goes through
 * `ProductCostService` (createProductCosts / updateProductCosts) so ids
 * (pcost prefix), created_at/updated_at, deleted_at and any future model
 * defaults are exactly what the module normally writes — a raw INSERT would
 * bypass all of that. All service calls receive the SAME transaction manager
 * ({ transactionManager } as the MedusaContext 3rd/2nd arg), so the batch is
 * all-or-nothing: one thrown error rolls the whole batch back.
 *
 * Invariant: callers MUST reject a batch with any row error BEFORE calling this
 * (see validateBulkCostRows) so a partial/invalid row can never reach the tx.
 */
export async function applyCostRowsInTransaction(
  scope: any,
  rows: BulkCostRowInput[],
  updatedBy: string | null
): Promise<CostRowWithUpdatedAt[]> {
  const costSvc = resolveCostService(scope)
  const repo = costSvc?.baseRepository_
  const productIds = uniqueStrings((rows || []).map((r) => r.product_id))
  const saved: CostRowWithUpdatedAt[] = []

  const tx = async (em: any) => {
    const ctx = em ? { transactionManager: em } : {}
    // Re-read INSIDE the transaction: the NULL-safe find-then-upsert below is
    // decided against the row state this transaction actually sees.
    const before = ((await costSvc.listProductCosts({ product_id: productIds }, {}, ctx)) || []).map(
      toCostRow
    )
    const byTarget = new Map<string, CostRowWithUpdatedAt>()
    for (const r of before) byTarget.set(costTargetKey(r.product_id, r.variant_id), r)

    for (const row of rows) {
      const variantId = row.variant_id ?? null
      const key = costTargetKey(row.product_id, variantId)
      const current = byTarget.get(key) ?? null
      const payload = buildCostPayload(row.product_id, variantId, row, updatedBy)

      if (current && !costRowDiffers(current, payload)) {
        saved.push(current) // idempotent no-op — the row is already what was asked
        continue
      }
      if (current) {
        const updated = await costSvc.updateProductCosts({ id: current.id, ...payload }, ctx)
        const savedRow = toCostRow(
          updated ?? { ...current, ...payload, updated_at: new Date().toISOString() }
        )
        byTarget.set(key, savedRow)
        saved.push(savedRow)
      } else {
        const created = await costSvc.createProductCosts(payload, ctx)
        const savedRow = toCostRow(created)
        byTarget.set(key, savedRow)
        saved.push(savedRow)
      }
    }
  }

  if (!repo || typeof repo.transaction !== "function") {
    // G61-S2 (FIX from S1): a transaction MUST be openable. The previous silent
    // `getFreshManager` fallback degraded the all-or-nothing guarantee to a
    // best-effort, UNTRANSACTED series of writes — a partial batch could commit
    // with no way to tell. Fail loudly instead of degrading silently.
    throw new Error("COST_TRANSACTION_UNAVAILABLE")
  }
  await repo.transaction(tx)
  return saved
}

// ── G61-S3 — bulk "ذخیره و اعمال" (apply=1): save cost rows AND apply prices ──

export interface BulkApplyOk {
  product_id: string
  /** The first auto target variant's computed list price (toman). */
  list_toman: number | null
  /** Present when the first auto target has the sale ON and a computable special. */
  sale_toman?: number
}

export interface BulkApplyFailed {
  product_id: string
  code: string
  message: string
}

/**
 * The apply=1 write path.
 *
 * Semantics (mirrors the single-product «ذخیره و اعمال»: PUT cost rows, then
 * POST apply — but in ONE call):
 *   1. Products with ANY row error (STALE_ROW, PRICE_INPUTS_MISSING,
 *      ENGINE_ERRORS, …) fail as a WHOLE — nothing is saved or priced for them.
 *   2. Every remaining product is processed INDEPENDENTLY (per-product
 *      atomicity): its cost rows are saved inside their OWN transaction
 *      (reusing applyCostRowsInTransaction) and then the computed prices are
 *      applied through the SAME writer the single-product pricing tab uses
 *      (lib/price-apply -> updateProductVariantsWorkflow / upsertSalePrice /
 *      deactivateSalePrice). A failure in one product never touches another.
 *   3. Idempotent: re-applying identical rows re-saves nothing (cost diff) and
 *      every variant's drift is false -> plan ["skip"] -> zero price writes.
 *
 * Products with missing cost inputs never reach the price writers (they are
 * rejected in validation as PRICE_INPUTS_MISSING) — a 0 price is never written.
 */
export async function applyBulkCostsWithPrices(
  scope: any,
  rows: BulkCostRowInput[],
  validation: { ok: BulkRowOk[]; errors: BulkRowError[] },
  updatedBy: string | null
): Promise<{ applied: BulkApplyOk[]; failed: BulkApplyFailed[] }> {
  const okByIndex = new Map(validation.ok.map((o) => [o.index, o]))
  const errorsByIndex = new Map(validation.errors.map((e) => [e.index, e]))

  const productGroups = new Map<string, Array<{ index: number; row: BulkCostRowInput }>>()
  ;(rows || []).forEach((row, index) => {
    if (!productGroups.has(row.product_id)) productGroups.set(row.product_id, [])
    productGroups.get(row.product_id)!.push({ index, row })
  })

  const readyProducts: string[] = []
  const failed: BulkApplyFailed[] = []
  for (const [productId, group] of productGroups) {
    const badRow = group.find((g) => !okByIndex.has(g.index))
    if (badRow) {
      const err = errorsByIndex.get(badRow.index)!
      failed.push({ product_id: productId, code: err.code, message: err.message })
      continue
    }
    readyProducts.push(productId)
  }

  const applied: BulkApplyOk[] = []
  if (readyProducts.length === 0) return { applied, failed }

  // 1) save cost rows — one transaction PER product (never across products).
  for (const productId of readyProducts) {
    const group = productGroups.get(productId)!
    await applyCostRowsInTransaction(
      scope,
      group.map((g) => g.row),
      updatedBy
    )
  }

  // 2) load the fresh pricing state for every ready product (batched reads),
  //    then 3) apply the computed prices through the shared writer.
  const stateByProduct = await loadPricingApplyState(scope, readyProducts)

  for (const productId of readyProducts) {
    const views = stateByProduct.get(productId) ?? []
    // Only AUTO targets are priced (manual rows are owned by the admin; a
    // variant with no effective cost row is skipped — same as single-product).
    const autoViews = views.filter((v) => v.cost && v.cost.pricing_mode === "auto")
    const firstAuto = autoViews[0] ?? null

    const engineError = autoViews.find((v) => (v.computed?.errors?.length ?? 0) > 0)
    if (engineError) {
      failed.push({
        product_id: productId,
        code: BULK_ERRORS.engineErrors,
        message: BULK_ERRORS.engineErrors,
      })
      continue
    }

    try {
      for (const view of autoViews) {
        await applyVariantPrices(scope, {
          productId,
          variantId: view.variant_id,
          saleEnabled: view.cost!.sale_enabled === true,
          computed: {
            listToman: view.computed?.listToman ?? null,
            specialToman: view.computed?.specialToman ?? null,
            specialPercent: view.computed?.specialPercent ?? null,
          },
          drift: { list: view.drift.list, special: view.drift.special, percent: view.drift.percent },
          window: null,
        })
      }
    } catch (error: any) {
      failed.push({
        product_id: productId,
        code: BULK_ERRORS.priceApplyFailed,
        message: error?.message || String(error),
      })
      continue
    }

    const summary: BulkApplyOk = {
      product_id: productId,
      list_toman: firstAuto?.computed?.listToman ?? null,
    }
    if (
      firstAuto &&
      firstAuto.cost?.sale_enabled === true &&
      firstAuto.computed?.specialToman != null
    ) {
      summary.sale_toman = firstAuto.computed.specialToman
    }
    applied.push(summary)
  }

  return { applied, failed }
}

// ── bulk READ (view) batch loaders ───────────────────────────────────────────

export interface BulkVariantLite {
  id: string
  title: string | null
  sku: string | null
  product_id: string
  manage_inventory: boolean
  allow_backorder: boolean
}

/** All variants of the given products in ONE call, ordered by created_at, id. */
export async function loadVariantsForProducts(scope: any, productIds: string[]): Promise<BulkVariantLite[]> {
  const ids = uniqueStrings(productIds)
  if (ids.length === 0) return []
  const svc = scope.resolve(Modules.PRODUCT) as any
  const vs =
    (await svc.listProductVariants(
      { product_id: ids },
      {
        select: [
          "id",
          "title",
          "sku",
          "product_id",
          "manage_inventory",
          "allow_backorder",
          "created_at",
        ],
      }
    )) || []
  return vs
    .map((v: any) => ({
      id: v.id,
      title: v.title ?? null,
      sku: v.sku ?? null,
      product_id: v.product_id,
      manage_inventory: v.manage_inventory === true,
      allow_backorder: v.allow_backorder === true,
      created_at: v.created_at ? new Date(v.created_at).getTime() : 0,
    }))
    .sort((a: any, b: any) =>
      a.created_at === b.created_at ? (a.id < b.id ? -1 : 1) : a.created_at - b.created_at
    )
    .map((v: any) => ({
      id: v.id,
      title: v.title,
      sku: v.sku,
      product_id: v.product_id,
      manage_inventory: v.manage_inventory,
      allow_backorder: v.allow_backorder,
    }))
}

/**
 * Persisted per-variant sale percents (product.metadata.sale_percents) for MANY
 * products in ONE read (same source as loadPersistedPercents).
 */
export async function loadPersistedPercentsBulk(
  productIds: string[]
): Promise<Map<string, Record<string, number>>> {
  const ids = uniqueStrings(productIds)
  const out = new Map<string, Record<string, number>>()
  if (ids.length === 0) return out
  const res = await dbPool.query(
    `SELECT id, metadata FROM product WHERE id = ANY($1::text[]) AND deleted_at IS NULL`,
    [ids]
  )
  for (const r of res.rows || []) out.set(r.id, readSalePercents(r.metadata || {}))
  return out
}

/**
 * ALL sale price lists (ANY status) for a batch of variants — same semantics
 * as product-pricing/helpers.loadSaleListStatus, one query for all variants.
 */
export async function loadSaleListStatusBulk(
  variantIds: string[]
): Promise<Map<string, SaleListInfo>> {
  const ids = uniqueStrings(variantIds)
  const out = new Map<string, SaleListInfo>()
  if (ids.length === 0) return out
  const res = await dbPool.query(
    `SELECT pl.id, pl.title, pl.status, pl.starts_at, pl.ends_at, p.amount
     FROM price_list pl
     LEFT JOIN price p ON p.price_list_id = pl.id AND p.deleted_at IS NULL
     JOIN product_variant pv ON pl.title = 'sale:' || pv.id
     WHERE pl.type = 'sale' AND pl.deleted_at IS NULL
       AND pv.id = ANY($1::text[]) AND pv.deleted_at IS NULL`,
    [ids]
  )
  for (const r of res.rows || []) {
    const variantId = String(r.title).slice("sale:".length)
    out.set(variantId, {
      id: r.id,
      status: r.status,
      amount: r.amount === null ? null : Number(r.amount),
      starts_at: r.starts_at ? new Date(r.starts_at).toISOString() : null,
      ends_at: r.ends_at ? new Date(r.ends_at).toISOString() : null,
    })
  }
  return out
}

export interface VariantStock {
  stocked_quantity: number
  reserved_quantity: number
  available_quantity: number
}

/**
 * Aggregated stock levels per variant in ONE read — the same tables the
 * storefront's filtered-products endpoint reads (inventory_level ⋈
 * inventory_item ⋈ product_variant_inventory_item). An unmanaged or unlinked
 * variant reports zeros.
 */
export async function loadStockBulk(variantIds: string[]): Promise<Map<string, VariantStock>> {
  const ids = uniqueStrings(variantIds)
  const out = new Map<string, VariantStock>()
  if (ids.length === 0) return out
  const res = await dbPool.query(
    `SELECT pvii.variant_id,
            COALESCE(SUM(il.stocked_quantity), 0)::int AS stocked,
            COALESCE(SUM(il.reserved_quantity), 0)::int AS reserved
     FROM product_variant_inventory_item pvii
     LEFT JOIN inventory_item ii ON ii.id = pvii.inventory_item_id AND ii.deleted_at IS NULL
     LEFT JOIN inventory_level il ON il.inventory_item_id = ii.id AND il.deleted_at IS NULL
     WHERE pvii.variant_id = ANY($1::text[]) AND pvii.deleted_at IS NULL
     GROUP BY pvii.variant_id`,
    [ids]
  )
  for (const r of res.rows || []) {
    const stocked = Number(r.stocked) || 0
    const reserved = Number(r.reserved) || 0
    out.set(r.variant_id, {
      stocked_quantity: stocked,
      reserved_quantity: reserved,
      available_quantity: stocked - reserved,
    })
  }
  return out
}

// ── per-variant / per-product view assembly ──────────────────────────────────

export interface BulkLiveSaleInfo {
  base_amount: number | null
  sale_amount: number | null
  discount_percent: number
  price_list_type: string
}

export interface BulkVariantViewInput {
  variant: BulkVariantLite
  cost: CostRowWithUpdatedAt | null
  costSource: "variant" | "product" | null
  live: BulkLiveSaleInfo | null
  saleList: SaleListInfo | null
  percents: Record<string, number>
  supplierLookup: Map<string, SupplierRow>
  stock: VariantStock | null
  nowMs: number
}

/**
 * Pure — one variant's admin pricing picture. This is the SAME drift/state
 * logic as /admin/product-pricing buildPricingView (engine math stays in
 * lib/pricing-engine — imported, never duplicated): a variant-scoped cost row
 * wins, else the product-level row; drift is engine-vs-STORED so a scheduled
 * or just-applied sale is never mis-reported as "not applied".
 */
export function buildVariantPricingView(input: BulkVariantViewInput) {
  const { variant, cost } = input
  const computed = cost ? computePrices(cost) : null
  const saleList = input.saleList
  const saleStartsAt = saleList?.starts_at ?? null
  const saleEndsAt = saleList?.ends_at ?? null
  const storedSaleRial = saleList?.status === "active" ? saleList.amount ?? null : null
  const liveBaseRial = input.live?.base_amount == null ? null : Number(input.live.base_amount)
  const liveSaleRial = input.live?.sale_amount == null ? null : Number(input.live.sale_amount)
  const expectedListRial = computed?.listToman == null ? null : tomanToStored(computed.listToman)
  const expectedSpecialRial =
    computed?.specialToman == null ? null : tomanToStored(computed.specialToman)

  const saleEnabled = cost?.pricing_mode === "auto" && cost?.sale_enabled === true
  const saleShouldBeLive = saleEnabled && expectedSpecialRial !== null
  const dateDrift = false // the bulk view never carries a requested window

  const listDrift =
    (expectedListRial !== null && liveBaseRial !== expectedListRial) ||
    (expectedListRial === null && liveBaseRial !== null)

  const staleSpecialWhenSaleOff =
    !saleShouldBeLive &&
    (storedSaleRial !== null ||
      saleList?.status === "active" ||
      input.percents[variant.id] !== undefined)

  const specialDrift = saleShouldBeLive
    ? storedSaleRial !== expectedSpecialRial || dateDrift
    : staleSpecialWhenSaleOff

  const percentDrift =
    saleShouldBeLive &&
    computed?.specialPercent != null &&
    input.percents[variant.id] !== computed.specialPercent

  const drift = {
    list: listDrift,
    special: specialDrift,
    percent: percentDrift,
    dates: dateDrift,
    any: listDrift || specialDrift || percentDrift || dateDrift,
  }

  const state = resolveSaleChipState({
    driftAny: drift.any,
    startsAtMs: toMs(saleStartsAt),
    nowMs: input.nowMs,
  })

  const stock = input.stock ?? { stocked_quantity: 0, reserved_quantity: 0, available_quantity: 0 }

  return {
    variant_id: variant.id,
    variant_title: variant.title ?? null,
    sku: variant.sku ?? null,
    manage_inventory: variant.manage_inventory,
    allow_backorder: variant.allow_backorder,
    cost,
    cost_source: input.costSource,
    supplier: cost ? buildSupplierView(cost, input.supplierLookup) : null,
    computed,
    live: {
      base_amount_rial: liveBaseRial,
      sale_amount_rial: liveSaleRial,
      discount_percent: input.live?.discount_percent ?? 0,
      price_list_type: input.live?.price_list_type ?? "default",
      sale_list_id: saleList?.id ?? null,
      sale_list_status: saleList?.status ?? null,
      sale_starts_at: saleStartsAt,
      sale_ends_at: saleEndsAt,
    },
    stored: {
      sale_amount_rial: storedSaleRial,
      starts_at: saleStartsAt,
      ends_at: saleEndsAt,
      sale_list_id: saleList?.id ?? null,
      sale_list_status: saleList?.status ?? null,
    },
    drift,
    state,
    stock,
  }
}

/**
 * G61-S3 — load the per-variant pricing state the apply path needs for a batch
 * of products, in a FIXED number of batched reads (the same sources the bulk
 * READ uses: variants, cost rows, live prices, sale lists, persisted percents).
 * Read-only. `supplierLookup`/`stock` are not needed to APPLY prices, so they
 * are left out (buildVariantPricingView accepts empty defaults for them).
 */
export async function loadPricingApplyState(
  scope: any,
  productIds: string[]
): Promise<Map<string, Array<ReturnType<typeof buildVariantPricingView>>>> {
  const out = new Map<string, Array<ReturnType<typeof buildVariantPricingView>>>()
  const ids = uniqueStrings(productIds)
  if (ids.length === 0) return out

  const variants = await loadVariantsForProducts(scope, ids)
  const costRows = await listCostRowsBulk(scope, ids)
  const saleInfo = await getProductSaleInfoBulk(scope, ids)
  const percentsByProduct = await loadPersistedPercentsBulk(ids)
  const saleListByVariant = await loadSaleListStatusBulk(variants.map((v) => v.id))

  const costByVariant = new Map<string, CostRowWithUpdatedAt>()
  const productLevelByProduct = new Map<string, CostRowWithUpdatedAt>()
  for (const r of costRows) {
    if (r.variant_id === null) productLevelByProduct.set(r.product_id, r)
    else costByVariant.set(r.variant_id, r)
  }

  const liveByVariant = new Map<string, BulkLiveSaleInfo>()
  for (const [, info] of saleInfo) {
    for (const si of info.variants) {
      liveByVariant.set(si.variant_id, {
        base_amount: si.base_amount,
        sale_amount: si.sale_amount,
        discount_percent: si.discount_percent,
        price_list_type: si.price_list_type,
      })
    }
  }

  const nowMs = Date.now()
  for (const variant of variants) {
    const variantCost = costByVariant.get(variant.id) ?? null
    const cost = variantCost ?? productLevelByProduct.get(variant.product_id) ?? null
    const view = buildVariantPricingView({
      variant,
      cost,
      costSource: variantCost ? "variant" : cost ? "product" : null,
      live: liveByVariant.get(variant.id) ?? null,
      saleList: saleListByVariant.get(variant.id) ?? null,
      percents: percentsByProduct.get(variant.product_id) ?? {},
      supplierLookup: new Map(),
      stock: null,
      nowMs,
    })
    if (!out.has(variant.product_id)) out.set(variant.product_id, [])
    out.get(variant.product_id)!.push(view)
  }
  return out
}

export interface BulkViewParams {
  ids: string[] | null
  limit: number
  offset: number
  q: string | null
  status: string | null
}

export type BulkVariantView = ReturnType<typeof buildVariantPricingView>

export interface BulkProductView {
  id: string
  handle: string | null
  title: string | null
  subtitle: string | null
  status: string | null
  thumbnail: string | null
  description: string | null
  /** G61-S3b — how many variants this product has (catalog is single-variant). */
  variant_count: number
  /** G61-S2 — product images ({ url, rank }). */
  images: Array<{ url: string; rank: number | null }>
  /** G61-S2 — linked categories. */
  categories: Array<{ id: string; name: string | null; handle: string | null }>
  /** G61-S2 — curated STEP 0 content metadata (exact keys). */
  content: Record<string, unknown>
  /** G61-S2 — SEO metadata (metadata.meta_title / metadata.meta_description). */
  seo: { meta_title: string | null; meta_description: string | null }
  /** G61-S2 — server-computed completeness. */
  completeness: BulkProductCompleteness
  updated_at: string | null
  variants: BulkVariantView[]
  product_level_cost: CostRowWithUpdatedAt | null
  supplier: ReturnType<typeof buildSupplierView>
  orphan_cost_rows: Array<{ id: string; product_id: string; variant_id: string | null }>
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

const PRODUCT_SELECT = [
  "id",
  "handle",
  "title",
  "subtitle",
  "status",
  "thumbnail",
  "description",
  "metadata",
  "updated_at",
  "images.url",
  "images.rank",
  "categories.id",
  "categories.name",
  "categories.handle",
] as const

/** Relations requested alongside PRODUCT_SELECT (G61-S2 content/seo view). */
const PRODUCT_RELATIONS = ["images", "categories"] as const

/** Curated content keys surfaced by the view (EXACT STEP 0 metadata keys). */
export const VIEW_CONTENT_KEYS = [
  "brand",
  "brand_name",
  "brand_logo_url",
  "model",
  "short_description",
  "rating",
  "review_count",
  "stock_status",
  "product_type_label",
  "authenticity_guarantee",
  "pros",
  "cons",
  "highlights",
  "key_features",
  "specifications",
  "faq",
  "warranty_text",
  "videos",
] as const

export interface BulkProductCompleteness {
  percent: number
  /** Machine keys of the required fields that are still empty. */
  missing: string[]
}

/**
 * Pure — server-computed completeness for a product row. Required fields:
 * title, category, price inputs, at least 1 image, description. `percent` is
 * the share of satisfied requirements (rounded).
 */
export function computeCompleteness(input: {
  title: string | null
  hasCategory: boolean
  hasPrice: boolean
  hasImage: boolean
  hasDescription: boolean
}): BulkProductCompleteness {
  const checks: Array<[string, boolean]> = [
    ["title", !!input.title && input.title.trim().length > 0],
    ["category", input.hasCategory],
    ["price", input.hasPrice],
    ["image", input.hasImage],
    ["description", input.hasDescription],
  ]
  const missing = checks.filter(([, ok]) => !ok).map(([key]) => key)
  const percent = Math.round(((checks.length - missing.length) / checks.length) * 100)
  return { percent, missing }
}

/** Pure — true when a product has any description (column, blocks or react source). */
export function hasProductDescription(product: any): boolean {
  const metadata = product?.metadata ?? {}
  if (typeof product?.description === "string" && product.description.trim().length > 0) return true
  if (Array.isArray(metadata.description_blocks) && metadata.description_blocks.length > 0) return true
  const react = metadata.description_react
  if (react && typeof react.source === "string" && react.source.trim().length > 0) return true
  return false
}

/** Pure — true when a product has at least one image (images[] or thumbnail). */
export function hasProductImage(product: any): boolean {
  if (typeof product?.thumbnail === "string" && product.thumbnail.trim().length > 0) return true
  return Array.isArray(product?.images) && product.images.length > 0
}


function buildProductView(input: {
  product: any
  variants: BulkVariantLite[]
  costRows: CostRowWithUpdatedAt[]
  /** This product's live per-variant prices (storefront source). */
  saleInfo: Array<{
    variant_id: string
    base_amount: number | null
    sale_amount: number | null
    discount_percent: number
    price_list_type: string
  }>
  percents: Record<string, number>
  supplierLookup: Map<string, SupplierRow>
  saleListByVariant: Map<string, SaleListInfo>
  stockByVariant: Map<string, VariantStock>
  nowMs: number
}): BulkProductView {
  const productLevelCost = findTargetCostRow(input.costRows, null)

  const liveByVariant = new Map<string, BulkLiveSaleInfo>()
  for (const si of input.saleInfo) {
    liveByVariant.set(si.variant_id, {
      base_amount: si.base_amount,
      sale_amount: si.sale_amount,
      discount_percent: si.discount_percent,
      price_list_type: si.price_list_type,
    })
  }

  const variantViews = input.variants.map((variant) => {
    // Effective cost row: the variant-scoped row wins, else the product-level one.
    const variantCost = findTargetCostRow(input.costRows, variant.id)
    const cost = variantCost ?? productLevelCost
    const costSource: "variant" | "product" | null = variantCost
      ? "variant"
      : productLevelCost
        ? "product"
        : null
    return buildVariantPricingView({
      variant,
      cost,
      costSource,
      live: liveByVariant.get(variant.id) ?? null,
      saleList: input.saleListByVariant.get(variant.id) ?? null,
      percents: input.percents,
      supplierLookup: input.supplierLookup,
      stock: input.stockByVariant.get(variant.id) ?? null,
      nowMs: input.nowMs,
    })
  })

  const liveVariantIds = new Set(input.variants.map((v) => v.id))
  const orphanCostRows = input.costRows
    .filter((r) => r.variant_id !== null && !liveVariantIds.has(r.variant_id))
    .map((r) => ({ id: r.id, product_id: r.product_id, variant_id: r.variant_id }))

  // ── G61-S2 — content / seo / images / categories / completeness ──
  const metadata: Record<string, unknown> = input.product.metadata ?? {}
  const content: Record<string, unknown> = {}
  for (const key of VIEW_CONTENT_KEYS) {
    if (metadata[key] !== undefined) content[key] = metadata[key]
  }
  const images = Array.isArray(input.product.images)
    ? input.product.images
        .map((img: any) => ({ url: String(img?.url ?? ""), rank: num(img?.rank) }))
        .filter((img: any) => img.url.length > 0)
    : []
  const categories = Array.isArray(input.product.categories)
    ? input.product.categories.map((c: any) => ({
        id: c?.id ?? "",
        name: c?.name ?? null,
        handle: c?.handle ?? null,
      }))
    : []
  const hasPrice = variantViews.some(
    (v) => v.live.base_amount_rial !== null || v.computed?.listToman != null
  )
  const completeness = computeCompleteness({
    title: input.product.title ?? null,
    hasCategory: categories.length > 0,
    hasPrice,
    hasImage: hasProductImage(input.product),
    hasDescription: hasProductDescription(input.product),
  })

  return {
    id: input.product.id,
    handle: input.product.handle ?? null,
    title: input.product.title ?? null,
    subtitle: input.product.subtitle ?? null,
    status: input.product.status ?? null,
    thumbnail: input.product.thumbnail ?? null,
    description: input.product.description ?? null,
    variant_count: input.variants.length,
    images,
    categories,
    content,
    seo: {
      meta_title: typeof metadata.meta_title === "string" ? metadata.meta_title : null,
      meta_description:
        typeof metadata.meta_description === "string" ? metadata.meta_description : null,
    },
    completeness,
    updated_at: toIso(input.product.updated_at),
    variants: variantViews,
    product_level_cost: productLevelCost,
    supplier: buildSupplierView(productLevelCost, input.supplierLookup),
    orphan_cost_rows: orphanCostRows,
    totals: {
      variants: variantViews.length,
      cost_rows: input.costRows.length,
      auto: input.costRows.filter((r) => r.pricing_mode === "auto").length,
      manual: input.costRows.filter((r) => r.pricing_mode === "manual").length,
      with_errors: variantViews.filter((v) => (v.computed?.errors?.length ?? 0) > 0).length,
      drifted: variantViews.filter((v) => v.drift.any).length,
      orphans: orphanCostRows.length,
    },
  }
}

/**
 * The bulk READ. Resolves the product page (ids[] OR limit/offset — always
 * bounded) and then loads variants, cost rows, live prices, sale lists,
 * persisted percents and stock levels in a FIXED number of batched reads
 * (no per-product query). Read-only: it never writes.
 */
export async function buildBulkView(
  scope: any,
  params: BulkViewParams
): Promise<{ products: BulkProductView[]; limit: number; offset: number; count: number }> {
  const svc = scope.resolve(Modules.PRODUCT) as any
  const filters: Record<string, unknown> = {}
  if (params.status) filters.status = params.status
  if (params.q) filters.q = params.q

  let config: Record<string, unknown>
  if (params.ids) {
    filters.id = params.ids
    config = { select: PRODUCT_SELECT, relations: PRODUCT_RELATIONS, take: params.ids.length }
  } else {
    config = {
      select: PRODUCT_SELECT,
      relations: PRODUCT_RELATIONS,
      take: params.limit,
      skip: params.offset,
      order: { created_at: "DESC" },
    }
  }

  const [rawProducts, count] = await svc.listAndCountProducts(filters, config)
  const products = rawProducts || []
  const productIds = products.map((p: any) => p.id)

  const variants = await loadVariantsForProducts(scope, productIds)
  const costRows = await listCostRowsBulk(scope, productIds)
  const saleInfo = await getProductSaleInfoBulk(scope, productIds)
  const percentsByProduct = await loadPersistedPercentsBulk(productIds)
  const variantIds = variants.map((v) => v.id)
  const saleListByVariant = await loadSaleListStatusBulk(variantIds)
  const stockByVariant = await loadStockBulk(variantIds)
  const supplierLookup = await loadSupplierLookup(
    scope,
    costRows.map((r) => r.supplier_id)
  )
  const nowMs = Date.now()

  const variantsByProduct = new Map<string, BulkVariantLite[]>()
  for (const v of variants) {
    if (!variantsByProduct.has(v.product_id)) variantsByProduct.set(v.product_id, [])
    variantsByProduct.get(v.product_id)!.push(v)
  }
  const costRowsByProduct = new Map<string, CostRowWithUpdatedAt[]>()
  for (const r of costRows) {
    if (!costRowsByProduct.has(r.product_id)) costRowsByProduct.set(r.product_id, [])
    costRowsByProduct.get(r.product_id)!.push(r)
  }

  const views = products.map((p: any) =>
    buildProductView({
      product: p,
      variants: variantsByProduct.get(p.id) ?? [],
      costRows: costRowsByProduct.get(p.id) ?? [],
      saleInfo: saleInfo.get(p.id)?.variants ?? [],
      percents: percentsByProduct.get(p.id) ?? {},
      supplierLookup,
      saleListByVariant,
      stockByVariant,
      nowMs,
    })
  )

  return {
    products: views,
    limit: params.ids ? params.ids.length : params.limit,
    offset: params.offset,
    count: typeof count === "number" ? count : views.length,
  }
}

