import { z } from "zod"
import { SUPPLIER_MODULE } from "../../../modules/supplier"
import { PRODUCT_COST_MODULE } from "../../../modules/product-cost"

/**
 * G60-A — shared helpers for /admin/suppliers/*.
 *
 * ADMIN-ONLY by route placement: there is deliberately no /store counterpart for
 * this module, so supplier data can never appear in a storefront payload.
 *
 * The PURE functions at the top are unit-tested without a DB
 * (modules/supplier/__tests__/suppliers.unit.spec.ts). The IO helpers at the
 * bottom are thin wrappers over the supplier / product-cost module services —
 * no raw SQL is built from user input anywhere.
 */

export const MAX_PAGE_SIZE = 50
export const DEFAULT_PAGE_SIZE = 50

/** Persian/latin normalisation so near-duplicate names collapse to one value. */
export function normalizeSupplierName(raw: unknown): string {
  return String(raw ?? "")
    .replace(/\u064A/g, "\u06CC") // Arabic yeh  ي  -> Persian yeh  ی
    .replace(/\u0643/g, "\u06A9") // Arabic kaf  ك  -> Persian kaf  ک
    .replace(/\u200c/g, " ")      // ZWNJ -> space
    .replace(/\s+/g, " ")
    .trim()
}

const nameField = z.string().trim().min(1).max(200)

export const SupplierCreateSchema = z.object({
  name: nameField,
  phone: z.string().trim().max(50).nullable().optional(),
  address: z.string().trim().max(500).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  is_active: z.boolean().optional(),
})

export const SupplierUpdateSchema = SupplierCreateSchema.partial()

export const ArchiveBodySchema = z.object({
  archived: z.boolean(),
})

/**
 * Query parsers are defensive: each field is validated INDEPENDENTLY and an
 * invalid field falls back to its default (`.catch`) instead of discarding the
 * whole query. pageSize is clamped to MAX_PAGE_SIZE in the parse helpers below.
 */
export const SupplierListQuerySchema = z.object({
  q: z.string().max(200).optional().catch(undefined),
  status: z.enum(["active", "archived", "all"]).optional().catch(undefined),
  page: z.coerce.number().int().min(1).optional().catch(undefined),
  pageSize: z.coerce.number().int().min(1).optional().catch(undefined),
})

export const PageQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().catch(undefined),
  pageSize: z.coerce.number().int().min(1).optional().catch(undefined),
})

export type SupplierInput = z.infer<typeof SupplierCreateSchema>

export interface SupplierRow {
  id: string
  name: string
  phone: string | null
  address: string | null
  notes: string | null
  is_active: boolean
  deleted_at: string | null
}

/** Expose only the public supplier fields (never internal columns). */
export function serializeSupplier(row: any): SupplierRow {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone ?? null,
    address: row.address ?? null,
    notes: row.notes ?? null,
    is_active: row.is_active !== false,
    deleted_at: row.deleted_at ?? null,
  }
}

/** bigNumber-ish → number|null. */
export function numOrNull(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") return null
  if (typeof raw === "object" && "numeric" in (raw as any)) {
    const n = Number((raw as any).numeric)
    return Number.isFinite(n) ? n : null
  }
  const n = Number(raw as any)
  return Number.isFinite(n) ? n : null
}

/** Normalise a list query into clamped, safe pagination + filters. */
export function parseListParams(query: Record<string, unknown>) {
  const parsed = SupplierListQuerySchema.safeParse({
    q: typeof query.q === "string" ? query.q : undefined,
    status: typeof query.status === "string" ? query.status : undefined,
    page: query.page,
    pageSize: query.pageSize,
  })
  const data = parsed.success ? parsed.data : {}
  const status = data.status ?? "active"
  const page = data.page ?? 1
  const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, data.pageSize ?? DEFAULT_PAGE_SIZE))
  return {
    q: (data.q ?? "").trim(),
    status,
    page,
    pageSize,
    skip: (page - 1) * pageSize,
  }
}

/** Normalise the page/pageSize query of the detail sub-lists. */
export function parsePageParams(query: Record<string, unknown>) {
  const parsed = PageQuerySchema.safeParse({ page: query.page, pageSize: query.pageSize })
  const data = parsed.success ? parsed.data : {}
  const page = data.page ?? 1
  const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, data.pageSize ?? DEFAULT_PAGE_SIZE))
  return { page, pageSize, skip: (page - 1) * pageSize }
}

/**
 * Pure: decide the hard-delete outcome from reference counts.
 *   product refs  -> 409 product_refs (count)
 *   purchase refs -> 409 purchase_refs (count)
 *   none          -> allowed
 */
export function evaluateHardDelete(input: { productRefs: number; purchaseRefs: number }):
  | { allowed: true; status: 200; reason: null; count: 0 }
  | { allowed: false; status: 409; reason: "product_refs" | "purchase_refs"; count: number } {
  if (input.productRefs > 0) {
    return { allowed: false, status: 409, reason: "product_refs", count: input.productRefs }
  }
  if (input.purchaseRefs > 0) {
    return { allowed: false, status: 409, reason: "purchase_refs", count: input.purchaseRefs }
  }
  return { allowed: true, status: 200, reason: null, count: 0 }
}

/**
 * Pure: validate a supplier selection from the pricing write body.
 * null/undefined = "no structured supplier" (legacy text fallback stays valid).
 */
export function evaluateSupplierSelection(input: {
  supplierId: string | null | undefined
  supplier?: { deleted_at?: unknown; is_active?: unknown } | null
}): { ok: true } | { ok: false; status: 400; message: string } {
  if (input.supplierId === null || input.supplierId === undefined) return { ok: true }
  const s = input.supplier
  if (!s) return { ok: false, status: 400, message: "supplier_not_found" }
  if (s.deleted_at) return { ok: false, status: 400, message: "supplier_archived" }
  if (s.is_active === false) return { ok: false, status: 400, message: "supplier_inactive" }
  return { ok: true }
}

export interface SupplierView {
  id: string | null
  name: string | null
  is_active: boolean | null
  /** true when the name came from the legacy free-text column, not a row */
  legacy: boolean
}

/**
 * Pure: the supplier attached to a product-cost row.
 *   supplier_id set  -> join the row (a client legacy name is ignored)
 *   supplier_id null -> legacy fallback ONLY here (supplier_name)
 */
export function buildSupplierView(
  row: { supplier_id?: string | null; supplier_name?: string | null } | null | undefined,
  lookup: Map<string, SupplierRow>
): SupplierView | null {
  if (!row) return null
  if (row.supplier_id) {
    const s = lookup.get(row.supplier_id)
    return {
      id: row.supplier_id,
      name: s ? s.name : null,
      is_active: s ? s.is_active !== false : null,
      legacy: false,
    }
  }
  if (row.supplier_name) {
    return { id: null, name: row.supplier_name, is_active: null, legacy: true }
  }
  return null
}

export interface PurchaseTotals {
  purchase_count: number
  total_quantity: number
  total_amount_toman: number
  last_purchased_at: string | null
  last_unit_cost_toman: number | null
}

/** Pure: aggregate purchase rows into the detail-tab totals. */
export function computePurchaseTotals(rows: any[]): PurchaseTotals {
  let totalQuantity = 0
  let totalAmount = 0
  let lastMs: number | null = null
  let lastAt: string | null = null
  let lastUnit: number | null = null

  for (const r of rows || []) {
    const qty = Math.max(0, Math.floor(numOrNull(r?.quantity) ?? 0))
    const unit = numOrNull(r?.unit_cost_toman)
    totalQuantity += qty
    if (unit !== null) totalAmount += qty * unit
    const at = r?.purchased_at ? new Date(r.purchased_at) : null
    const ms = at && !Number.isNaN(at.getTime()) ? at.getTime() : null
    if (ms !== null && (lastMs === null || ms > lastMs)) {
      lastMs = ms
      lastAt = at!.toISOString()
      lastUnit = unit
    }
  }

  return {
    purchase_count: (rows || []).length,
    total_quantity: totalQuantity,
    total_amount_toman: totalAmount,
    last_purchased_at: lastAt,
    last_unit_cost_toman: lastUnit,
  }
}

/** Serialise a purchase row (bigNumber → number) for the admin payload. */
export function serializePurchase(row: any) {
  return {
    id: row.id,
    supplier_id: row.supplier_id,
    variant_id: row.variant_id,
    quantity: numOrNull(row.quantity) ?? 0,
    unit_cost_toman: numOrNull(row.unit_cost_toman),
    purchased_at: row.purchased_at ? new Date(row.purchased_at).toISOString() : null,
    invoice_no: row.invoice_no ?? null,
    notes: row.notes ?? null,
  }
}

// ── IO helpers (module services only — no raw SQL string building) ───────────

export function resolveSupplierService(scope: any) {
  return scope.resolve(SUPPLIER_MODULE) as any
}

export async function countProductRefs(scope: any, supplierId: string): Promise<number> {
  const costService = scope.resolve(PRODUCT_COST_MODULE) as any
  const [, count] = await costService.listAndCountProductCosts(
    { supplier_id: supplierId },
    { take: 1 }
  )
  return count || 0
}

export async function countPurchaseRefs(scope: any, supplierId: string): Promise<number> {
  const service = resolveSupplierService(scope)
  const [, count] = await service.listAndCountSupplierPurchases(
    { supplier_id: supplierId },
    { take: 1 }
  )
  return count || 0
}

/** Load suppliers (INCLUDING soft-deleted) for the given ids, keyed by id. */
export async function loadSupplierLookup(
  scope: any,
  ids: Array<string | null | undefined>
): Promise<Map<string, SupplierRow>> {
  const map = new Map<string, SupplierRow>()
  const unique = Array.from(
    new Set(ids.filter((v): v is string => typeof v === "string" && v.length > 0))
  )
  if (unique.length === 0) return map
  const service = resolveSupplierService(scope)
  const rows = await service.listSuppliers({ id: unique }, { withDeleted: true })
  for (const r of rows || []) map.set(r.id, serializeSupplier(r))
  return map
}

