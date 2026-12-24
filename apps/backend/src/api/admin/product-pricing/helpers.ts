import { z } from "zod"
import { Modules } from "@medusajs/framework/utils"
import { PRODUCT_COST_MODULE } from "../../../modules/product-cost"
import { getProductSaleInfo } from "../../../lib/price-sale-info"
import { computePrices, ROUNDING_STEPS, type PricingResult } from "../../../lib/pricing-engine"
import { dbPool, readSalePercents } from "../../../lib/sale-price-writer"
import {
  buildSupplierView,
  loadSupplierLookup,
  type SupplierView,
} from "../suppliers/helpers"

/**
 * G59-B1 — shared helpers for /admin/product-pricing/*.
 *
 * ADMIN-ONLY by route placement: there is deliberately no /store counterpart,
 * so cost data can never appear in a storefront payload.
 */

/** Single IRR region (the same constant the admin product form uses). */
export const REGION_IRR_ID = "reg_01KV6TW5B0TKP8AP2S7BHKBWYX"
export const CURRENCY_CODE = "irr"
/**
 * Admin UI speaks toman; the DB stores toman x 10 on an "irr" currency —
 * same unit as lib/price-sale-info.STORED_PER_TOMAN and admin tomanToRial.
 */
export const STORED_PER_TOMAN = 10

export function tomanToStored(toman: number): number {
  return Math.round(toman * STORED_PER_TOMAN)
}

const roundingSchema = z
  .number()
  .int()
  .refine((v) => (ROUNDING_STEPS as readonly number[]).includes(v), {
    message: "rounding_invalid",
  })

export const CostRowSchema = z.object({
  /** null => product-level (simple product) cost row */
  variant_id: z.string().min(1).nullable(),
  pricing_mode: z.enum(["auto", "manual"]).optional(),
  supplier_name: z.string().max(200).nullable().optional(),
  /** G60-A — structured supplier reference; when set it wins over supplier_name. */
  supplier_id: z.string().min(1).nullable().optional(),
  supplier_cost_toman: z.number().nonnegative().nullable().optional(),
  shipping_cost_toman: z.number().nonnegative().nullable().optional(),
  profit_mode: z.enum(["percent", "fixed"]).optional(),
  profit_percent: z.number().nonnegative().nullable().optional(),
  profit_fixed_toman: z.number().nonnegative().nullable().optional(),
  special_profit_mode: z.enum(["percent", "fixed"]).nullable().optional(),
  special_profit_percent: z.number().nonnegative().nullable().optional(),
  special_profit_fixed_toman: z.number().nonnegative().nullable().optional(),
  rounding: roundingSchema.optional(),
  sale_enabled: z.boolean().optional(),
})

export const PutPricingBodySchema = z.object({
  rows: z.array(CostRowSchema).min(1),
  updated_by: z.string().max(200).nullable().optional(),
})

export const RekeyBodySchema = z.object({
  map: z.record(z.string().min(1), z.string().min(1)),
  updated_by: z.string().max(200).nullable().optional(),
})

export type CostRowInput = z.infer<typeof CostRowSchema>

export interface CostRowRecord {
  id: string
  product_id: string
  variant_id: string | null
  pricing_mode: string
  supplier_name: string | null
  supplier_id: string | null
  supplier_cost_toman: number | null
  shipping_cost_toman: number | null
  profit_mode: string
  profit_percent: number | null
  profit_fixed_toman: number | null
  special_profit_mode: string | null
  special_profit_percent: number | null
  special_profit_fixed_toman: number | null
  rounding: number
  sale_enabled: boolean
  updated_by: string | null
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

function toRecord(r: any): CostRowRecord {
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

export function resolveCostService(scope: any) {
  return scope.resolve(PRODUCT_COST_MODULE) as any
}

export async function listCostRows(scope: any, productId: string): Promise<CostRowRecord[]> {
  const service = resolveCostService(scope)
  const rows = await service.listProductCosts({ product_id: productId })
  return (rows || []).map(toRecord)
}

/**
 * NULL-safe upsert of ONE cost row.
 *
 * The partial unique index (product_id, variant_id) does NOT dedupe rows whose
 * variant_id IS NULL (Postgres treats NULLs as distinct), so the existing-row
 * lookup is explicit in JS rather than relying on an ORM null filter.
 * This is the only writer of the table.
 */
export async function upsertCostRow(
  scope: any,
  productId: string,
  row: CostRowInput,
  updatedBy: string | null
): Promise<CostRowRecord> {
  const service = resolveCostService(scope)
  const variantId = row.variant_id ?? null

  const all = await listCostRows(scope, productId)
  const current = all.find((r) => r.variant_id === variantId) ?? null

  const payload: Record<string, unknown> = {
    product_id: productId,
    variant_id: variantId,
    updated_by: updatedBy,
  }
  const assignable = [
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
  for (const key of assignable) {
    if ((row as any)[key] !== undefined) payload[key] = (row as any)[key]
  }

  // G60-A — a structured supplier wins; a client-sent legacy name is never
  // accepted while supplier_id is present (supplier_name stays a read-only
  // fallback for rows that have no supplier_id).
  if (payload.supplier_id) payload.supplier_name = null

  if (current) {
    await service.updateProductCosts({ id: current.id, ...payload })
  } else {
    await service.createProductCosts(payload)
  }

  const after = await listCostRows(scope, productId)
  return after.find((r) => r.variant_id === variantId)!
}

export interface VariantLite {
  id: string
  title: string | null
  sku: string | null
  product_id: string
}

export async function listLiveVariants(scope: any, productId: string): Promise<VariantLite[]> {
  const productModuleService = scope.resolve(Modules.PRODUCT) as any
  const variants = await productModuleService.listProductVariants(
    { product_id: productId },
    { select: ["id", "title", "sku", "product_id"] }
  )
  return (variants || []).map((v: any) => ({
    id: v.id,
    title: v.title ?? null,
    sku: v.sku ?? null,
    product_id: v.product_id,
  }))
}

/** All sale price lists (ANY status) belonging to this product's variants. */
export interface SaleListInfo {
  id: string
  status: string
  amount: number | null
  /** G59-D — the list's window, normalised to ISO strings (null = unset). */
  starts_at: string | null
  ends_at: string | null
}

export async function loadSaleListStatus(
  productId: string
): Promise<Map<string, SaleListInfo>> {
  const out = new Map<string, SaleListInfo>()
  const rows = await dbPool.query(
    `SELECT pl.id, pl.title, pl.status, pl.starts_at, pl.ends_at, p.amount
     FROM price_list pl
     LEFT JOIN price p ON p.price_list_id = pl.id AND p.deleted_at IS NULL
     JOIN product_variant pv ON pl.title = 'sale:' || pv.id
     WHERE pl.type = 'sale' AND pl.deleted_at IS NULL
       AND pv.product_id = $1 AND pv.deleted_at IS NULL`,
    [productId]
  )
  for (const r of rows.rows || []) {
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

/** Persisted per-variant sale percents (product.metadata.sale_percents). */
export async function loadPersistedPercents(
  productId: string
): Promise<Record<string, number>> {
  const res = await dbPool.query(
    `SELECT metadata FROM product WHERE id = $1 AND deleted_at IS NULL`,
    [productId]
  )
  return readSalePercents(res.rows?.[0]?.metadata || {})
}

export interface PricingVariantView {
  variant_id: string
  variant_title: string | null
  sku: string | null
  /** The effective cost row: variant-scoped when present, else the product-level row. */
  cost: CostRowRecord | null
  /** G59-B3 — which row `cost` came from (null when there is no cost row). */
  cost_source: "variant" | "product" | null
  /** G60-A — the supplier behind `cost` (structured, else legacy text fallback). */
  supplier: SupplierView | null
  computed: PricingResult | null
  live: {
    base_amount_rial: number | null
    sale_amount_rial: number | null
    discount_percent: number
    price_list_type: string
    sale_list_id: string | null
    sale_list_status: string | null
    /** G59-D — the sale list's window (ISO, null = unset). */
    sale_starts_at: string | null
    sale_ends_at: string | null
  }
  /**
   * G59-D — the SAVED sale state that drift is measured against: the price_list's
   * saved sale amount (when the list is `active`) plus its window, WITHOUT the
   * storefront's date-window filter. `live` above is the window-aware storefront
   * view and is display-only.
   */
  stored: {
    sale_amount_rial: number | null
    starts_at: string | null
    ends_at: string | null
    sale_list_id: string | null
    sale_list_status: string | null
  }
  drift: {
    list: boolean
    special: boolean
    percent: boolean
    /** G59-D — a requested window differs from the stored one (only when asked). */
    dates: boolean
    any: boolean
  }
  /** G59-D — the 3-state applied chip derived from drift + the stored window. */
  state: SaleChipState
}

/**
 * G59-D — a window a caller asked us to WRITE. `replace: true` means the request
 * carried the key (even `null`), so the window is adopted exactly.
 */
export interface RequestedWindow {
  replace: boolean
  starts_at: string | null
  ends_at: string | null
}

/** Epoch ms of an ISO string, or null when absent/unparseable. */
function toMs(v: string | null): number | null {
  if (!v) return null
  const t = Date.parse(v)
  return Number.isNaN(t) ? null : t
}

/**
 * G59-D — pure validation of a requested window (server-side guard for the
 * apply body). Valid ISO required; when both ends are given, end > start.
 */
export function validateWindow(
  startsAt: string | null | undefined,
  endsAt: string | null | undefined
): { ok: true } | { ok: false; message: string } {
  const s = startsAt == null ? null : Date.parse(startsAt)
  const e = endsAt == null ? null : Date.parse(endsAt)
  if (startsAt != null && Number.isNaN(s)) {
    return { ok: false, message: "starts_at must be a valid ISO date" }
  }
  if (endsAt != null && Number.isNaN(e)) {
    return { ok: false, message: "ends_at must be a valid ISO date" }
  }
  if (s !== null && e !== null && e <= s) {
    return { ok: false, message: "ends_at must be after starts_at" }
  }
  return { ok: true }
}

/** G59-D — the 3 states of the applied chip. */
export type SaleChipState = "applied" | "scheduled" | "pending"

/**
 * G59-D — pure: map (drift, stored window, now) onto the chip state.
 *   pending   drift (engine != stored) -> «پیش‌نمایش — هنوز اعمال نشده» (amber)
 *   scheduled no drift, sale starts in the future -> «زمان‌بندی‌شده» (blue)
 *   applied   no drift, window active or empty -> «اعمال‌شده» (green)
 * No I/O, unit-tested. `nowMs`/`startsAtMs` are epoch ms (startsAtMs null = unset).
 */
export function resolveSaleChipState(input: {
  driftAny: boolean
  startsAtMs: number | null
  nowMs: number
}): SaleChipState {
  if (input.driftAny) return "pending"
  if (input.startsAtMs !== null && input.startsAtMs > input.nowMs) return "scheduled"
  return "applied"
}

/**
 * Assemble the full admin picture for ONE product: cost rows, engine output,
 * the LIVE prices (the same source the storefront reads) and drift flags.
 * Also reports cost rows whose variant no longer exists (orphans).
 */
export async function buildPricingView(
  scope: any,
  productId: string,
  opts?: { windows?: Map<string, RequestedWindow> }
) {
  const [variants, costRows, saleInfo, saleLists, percents] = await Promise.all([
    listLiveVariants(scope, productId),
    listCostRows(scope, productId),
    getProductSaleInfo(scope, productId),
    loadSaleListStatus(productId),
    loadPersistedPercents(productId),
  ])

  const liveByVariant = new Map(saleInfo.variants.map((v) => [v.variant_id, v]))
  const costByVariant = new Map<string | null, CostRowRecord>()
  for (const row of costRows) costByVariant.set(row.variant_id, row)
  const productLevelCost = costByVariant.get(null) ?? null

  // G60-A — resolve every referenced supplier once (INCLUDING archived rows, so
  // the admin still sees the name of a supplier that was since archived).
  const supplierLookup = await loadSupplierLookup(
    scope,
    costRows.map((r) => r.supplier_id)
  )

  const views: PricingVariantView[] = variants.map((v) => {
    // A product-level (variant_id = NULL) row governs simple products: when a
    // variant has no own row, fall back to it.
    const cost = costByVariant.get(v.id) ?? productLevelCost ?? null
    const computed = cost ? computePrices(cost) : null
    const live = liveByVariant.get(v.id)
    const saleList = saleLists.get(v.id) ?? null
    // G59-D — the live window + the window this request asked us to write.
    const saleStartsAt = saleList?.starts_at ?? null
    const saleEndsAt = saleList?.ends_at ?? null
    const requestedWindow = opts?.windows?.get(v.id) ?? null
    // G59-D — STORED = the price_list's saved sale (an ACTIVE list's amount) and
    // its window, WITHOUT the storefront's date-window filter. This is what drift
    // is measured against, so a scheduled (future-start) or just-applied sale is
    // never mis-reported as "not applied"; `live` (window-aware) stays display-only.
    const storedSaleRial = saleList?.status === "active" ? saleList.amount ?? null : null

    const liveBaseRial = live?.base_amount == null ? null : Number(live.base_amount)
    const liveSaleRial = live?.sale_amount == null ? null : Number(live.sale_amount)
    const expectedListRial =
      computed?.listToman == null ? null : tomanToStored(computed.listToman)
    const expectedSpecialRial =
      computed?.specialToman == null ? null : tomanToStored(computed.specialToman)

    const saleEnabled = cost?.pricing_mode === "auto" && cost?.sale_enabled === true
    const saleShouldBeLive = saleEnabled && expectedSpecialRial !== null

    // G59-D — a requested window that differs from the live one is drift, so a
    // date-only change still rewrites (set_special) and shows in the diff.
    const dateDrift =
      saleShouldBeLive &&
      requestedWindow !== null &&
      requestedWindow.replace === true &&
      (toMs(requestedWindow.starts_at) !== toMs(saleStartsAt) ||
        toMs(requestedWindow.ends_at) !== toMs(saleEndsAt))

    const listDrift =
      (expectedListRial !== null && liveBaseRial !== expectedListRial) ||
      (expectedListRial === null && liveBaseRial !== null)

    // G59-C: when the cost row has the special sale OFF, any LEFTOVER live
    // special is drift — a live sale amount, a price list still marked active,
    // or a stale persisted percent for this target. The apply plan turns this
    // into `clear_special` (per-target deactivate + percent key removal).
    // Without this, "sale off" could silently leave the storefront discount
    // running and the form would re-open the sale accordion from the live sale.
    const staleSpecialWhenSaleOff =
      !saleShouldBeLive &&
      (storedSaleRial !== null ||
        saleList?.status === "active" ||
        percents[v.id] !== undefined)

    // G59-D — drift = the ENGINE vs the STORED sale (amount + window), NOT the
    // window-aware live price. This is what fixes the "applied but chip says
    // preview" bug: a stored sale whose window is not currently open still matches.
    const specialDrift = saleShouldBeLive
      ? storedSaleRial !== expectedSpecialRial || dateDrift
      : staleSpecialWhenSaleOff

    const percentDrift =
      saleShouldBeLive &&
      computed?.specialPercent != null &&
      percents[v.id] !== computed.specialPercent

    return {
      variant_id: v.id,
      variant_title: v.title,
      sku: v.sku,
      // G59-B3: expose the SAME effective cost the computation used (variant row
      // wins; otherwise the product-level row) so apply/dry-run and any other
      // consumer act on the identical row — previously apply saw `null` for
      // product-level-only products and silently skipped them.
      cost,
      cost_source: cost
        ? costByVariant.has(v.id)
          ? "variant"
          : "product"
        : null,
      supplier: buildSupplierView(cost, supplierLookup),
      computed,
      live: {
        base_amount_rial: liveBaseRial,
        sale_amount_rial: liveSaleRial,
        discount_percent: live?.discount_percent ?? 0,
        price_list_type: live?.price_list_type ?? "default",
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
      drift: {
        list: listDrift,
        special: specialDrift,
        percent: percentDrift,
        dates: dateDrift,
        any: listDrift || specialDrift || percentDrift,
      },
      // G59-D — the 3-state chip (pending / scheduled / applied).
      state: resolveSaleChipState({
        driftAny: listDrift || specialDrift || percentDrift,
        startsAtMs: toMs(saleStartsAt),
        nowMs: Date.now(),
      }),
    }
  })

  const liveVariantIds = new Set(variants.map((v) => v.id))
  const orphanCostRows = costRows
    .filter((r) => r.variant_id !== null && !liveVariantIds.has(r.variant_id))
    .map((r) => ({ id: r.id, product_id: r.product_id, variant_id: r.variant_id }))

  return {
    product_id: productId,
    currency_code: CURRENCY_CODE,
    region_id: REGION_IRR_ID,
    stored_per_toman: STORED_PER_TOMAN,
    variants: views,
    product_level_cost: productLevelCost,
    // G60-A — the product-level supplier picture (the product-level row wins,
    // otherwise the first cost row that carries a supplier reference).
    supplier: buildSupplierView(
      productLevelCost ?? costRows.find((r) => r.supplier_id || r.supplier_name) ?? null,
      supplierLookup
    ),
    orphan_cost_rows: orphanCostRows,
    totals: {
      variants: views.length,
      cost_rows: costRows.length,
      auto: costRows.filter((r) => r.pricing_mode === "auto").length,
      manual: costRows.filter((r) => r.pricing_mode === "manual").length,
      with_errors: views.filter((v) => (v.computed?.errors.length ?? 0) > 0).length,
      drifted: views.filter((v) => v.drift.any).length,
      orphans: orphanCostRows.length,
    },
  }
}


