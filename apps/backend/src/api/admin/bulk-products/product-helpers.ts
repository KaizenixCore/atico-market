/**
 * G61-S2 — bulk product CREATE + UPDATE for /admin/bulk-products/product.
 *
 * The core feature is bulk CREATION of single-variant products with full
 * content, then editing. Every product / variant / inventory write goes through
 * a Medusa core-flow workflow (resolved exactly the way the native admin routes
 * resolve them), never through raw pg:
 *
 *   create  -> createProductsWorkflow  (+ sales channel + shipping profile links)
 *   update  -> updateProductsWorkflow  / batchProductVariantsWorkflow
 *   stock   -> createInventoryLevelsWorkflow / batchInventoryItemLevelsWorkflow
 *
 * Content fields reuse the EXACT metadata keys the admin single-product form
 * writes (see STEP 0 map in the G61-S2 report), so the storefront renders bulk
 * products unchanged. `description` is the only content field that is a COLUMN.
 *
 * Idempotent create: the handle is the dedupe key. A retried row (same
 * client_key, handle already created by a previous attempt) returns the existing
 * product_id as `already_exists` and never creates a duplicate. A handle that
 * belongs to a DIFFERENT product -> HANDLE_TAKEN. A taken SKU -> SKU_TAKEN.
 *
 * Atomicity is per-product (workflow compensation). Cross-product partial
 * success is reported as {requested, created[], updated[], failed[]}; rows are
 * processed sequentially.
 */
import { z } from "zod"
import { ContainerRegistrationKeys, Modules, ProductStatus } from "@medusajs/framework/utils"
import {
  batchInventoryItemLevelsWorkflow,
  batchProductVariantsWorkflow,
  createInventoryLevelsWorkflow,
  createProductsWorkflow,
  updateProductsWorkflow,
} from "@medusajs/medusa/core-flows"
import { BULK_ERRORS, SUPPORTED_VARIANT_COUNT, evaluateStaleRow, isSupportedVariantCount } from "./helpers"
import { bumpTorobFeedVersion } from "../../../lib/torob/cache"

/** Hard cap for one request — enforced by zod (see BulkProductBodySchema). */
export const MAX_PRODUCT_ROWS = 50

/** Create default (the task: status defaults to "draft" on create). */
export const DEFAULT_PRODUCT_STATUS = ProductStatus.DRAFT

/** The single-variant shape used by the admin form (NewProductPage.tsx:393). */
export const SINGLE_OPTION_TITLE = "نوع"
export const SINGLE_OPTION_VALUE = "پیش‌فرض"

/** toman -> rial conversion is NOT part of S2 anymore: G61-S3 rules that the
 *  bulk product create/update NEVER writes prices (prices arrive exclusively
 *  through /admin/bulk-products/cost?apply=1, which reuses the single-product
 *  pricing writers via lib/price-apply). An admin that still sends price_toman
 *  is silently ignored (zod strips unknown keys). */

/** G61-S2 machine codes for the bulk product endpoint. */
export const PRODUCT_ERRORS = {
  productNotFound: "PRODUCT_NOT_FOUND",
  handleTaken: "HANDLE_TAKEN",
  skuTaken: "SKU_TAKEN",
  duplicateHandleInBatch: "DUPLICATE_HANDLE_IN_BATCH",
  duplicateSkuInBatch: "DUPLICATE_SKU_IN_BATCH",
  categoryNotFound: "CATEGORY_NOT_FOUND",
  defaultsUnresolved: "DEFAULTS_UNRESOLVED",
  noVariant: "NO_VARIANT",
  /** G61-S3b — a product that is not exactly single-variant is unsupported. */
  variantCountUnsupported: "VARIANT_COUNT_UNSUPPORTED",
  staleRow: BULK_ERRORS.staleRow,
  invalidExpectedUpdatedAt: BULK_ERRORS.invalidExpectedUpdatedAt,
  maxRows: BULK_ERRORS.maxRows,
} as const

const PRODUCT_STATUSES = ["draft", "proposed", "published", "rejected", "archived"] as const

/** Content field map — EXACT keys the admin form writes (NewProductPage.tsx:979-1100). */
const ContentFieldsSchema = {
  brand: z.string().max(200).optional(),
  brand_name: z.string().max(200).optional(),
  brand_logo_url: z.string().max(1000).optional(),
  model: z.string().max(200).optional(),
  short_description: z.string().max(2000).optional(),
  rating: z.string().max(20).optional(),
  review_count: z.string().max(20).optional(),
  stock_status: z.string().max(50).optional(),
  product_type_label: z.string().max(100).optional(),
  authenticity_guarantee: z.boolean().optional(),
  /** SEO — metadata.meta_title / metadata.meta_description (ProductForm.tsx:2226). */
  meta_title: z.string().max(300).optional(),
  meta_description: z.string().max(600).optional(),
  warranty_text: z.string().max(5000).optional(),
  /** «نقاط قوت» / «نقاط ضعف» -> metadata.pros / metadata.cons. */
  pros: z.array(z.string().min(1).max(500)).max(50).optional(),
  cons: z.array(z.string().min(1).max(500)).max(50).optional(),
  highlights: z
    .array(
      z.object({
        icon: z.string().max(60).optional(),
        label: z.string().min(1).max(200),
      })
    )
    .max(30)
    .optional(),
  key_features: z.array(z.string().min(1).max(500)).max(50).optional(),
  specifications: z
    .array(
      z.object({
        group: z.string().min(1).max(200),
        specs: z
          .array(
            z.object({ label: z.string().min(1).max(200), value: z.string().min(1).max(500) })
          )
          .max(60),
      })
    )
    .max(50)
    .optional(),
  faq: z
    .array(z.object({ question: z.string().min(1).max(500), answer: z.string().min(1).max(5000) }))
    .max(50)
    .optional(),
}

/**
 * One bulk product row. `product_id` absent -> CREATE; present -> UPDATE only
 * the provided fields. `expected_updated_at` (update only) enables STALE_ROW.
 */
export const BulkProductRowSchema = z.object({
  client_key: z.string().min(1).max(120),
  product_id: z.string().min(1).max(120).optional(),
  expected_updated_at: z.string().max(80).nullable().optional(),
  title: z.string().min(1).max(300),
  handle: z
    .string()
    .min(2)
    .max(255)
    // G61-S3 — Persian handles are first-class (a Persian title's generated
    // handle keeps its Persian letters), so the explicit-handle regex admits
    // the same character set generateHandle produces.
    .regex(/^[\u0600-\u06FFa-z0-9-]+$/)
    .optional(),
  status: z.enum(PRODUCT_STATUSES).optional(),
  category_ids: z.array(z.string().min(1)).max(50).optional(),
  sku: z.string().max(200).optional(),
  manage_inventory: z.boolean().optional(),
  allow_backorder: z.boolean().optional(),
  stocked_quantity: z.number().int().nonnegative().nullable().optional(),
  thumbnail: z.string().max(1000).optional(),
  images: z.array(z.string().max(1000)).max(50).optional(),
  /** plain-text column (product.description). */
  description: z.string().max(20000).optional(),
  ...ContentFieldsSchema,
})

export const BulkProductBodySchema = z.object({
  rows: z
    .array(BulkProductRowSchema)
    .min(1)
    .refine((rows) => rows.length <= MAX_PRODUCT_ROWS, { message: PRODUCT_ERRORS.maxRows }),
})

export type BulkProductRowInput = z.infer<typeof BulkProductRowSchema>

/** The resolved environment defaults a CREATE needs (never hardcoded). */
export interface BulkProductDefaults {
  sales_channel_id: string
  shipping_profile_id: string
  stock_location_id: string
}

// ── pure builders ────────────────────────────────────────────────────────────

/**
 * Deterministic fallback slug when a title yields no latin slug (e.g. a title
 * that is pure punctuation). Never random, so a retried row produces the SAME
 * handle and the dedupe key stays stable.
 */
function fallbackHandle(title: string): string {
  let hash = 0
  for (const ch of title) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return `p-${hash.toString(36)}`
}

/**
 * G61-S3 — Handle for a Persian/English title that KEEPS Persian letters.
 *
 * The bulk import is Persian-first: a handle like «کرم-مو-10-در-1-گارنیر-400-میل»
 * is far more useful in a Persian storefront than a lossy latin
 * transliteration, and it stays a deterministic, retry-stable dedupe key
 * (identical title -> identical handle). Arabic characters are normalised to
 * Persian and Persian digits to latin before slugging, so the same word never
 * produces two handles.
 */
const PERSIAN_UNICODE = "\\u0600-\\u06FF"

function normalizeFaForHandle(value: string): string {
  return value
    // عربی → فارسی (consistency: same word, one handle)
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/ة/g, "ه")
    .replace(/أ|إ|آ/g, "ا")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ی")
    // حذف اعراب و تشدید
    .replace(/[\u064B-\u0652]/g, "")
    // ارقام فارسی و عربی → لاتین
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .trim()
}

/**
 * Handle for a Persian/English title. Reuses the "contains a letter/number"
 * cheap test, then slugifies while PRESERVING Persian letters. Deterministic —
 * a retried row produces the SAME handle (the bulk create dedupe key).
 */
export function generateHandle(title: string): string {
  // A title with no letter/number (Persian or latin) cannot produce a useful
  // slug — use the deterministic fallback so retries stay stable.
  if (!/[a-zA-Z0-9\u0600-\u06FF]/.test(title)) return fallbackHandle(title)
  const normalized = normalizeFaForHandle(title)
  const slug = normalized
    .replace(/[\u200C\u200F\s]+/g, "-")
    .replace(new RegExp(`[^a-zA-Z0-9${PERSIAN_UNICODE}-]+`, "g"), "-")
    .replace(/^-+|-+$/g, "")
  return slug.length >= 2 ? slug.slice(0, 255) : fallbackHandle(title)
}

/** The effective handle for a row: explicit handle wins, else generated. */
export function resolveRowHandle(row: BulkProductRowInput): string {
  return row.handle && row.handle.length > 0 ? row.handle : generateHandle(row.title)
}

/** Content keys that map 1:1 onto product.metadata (identical key names). */
const CONTENT_METADATA_KEYS = [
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
  "meta_title",
  "meta_description",
  "warranty_text",
  "pros",
  "cons",
  "highlights",
  "key_features",
  "specifications",
  "faq",
] as const

/**
 * Pure — build the product.metadata payload from a row using the EXACT keys the
 * admin form writes. Only provided keys are included (a sparse update can never
 * clobber an unrelated metadata key). `bulk_client_key` is the persisted dedupe
 * token used by the idempotent re-create check.
 */
export function buildProductMetadata(row: BulkProductRowInput): Record<string, unknown> {
  const metadata: Record<string, unknown> = {}
  for (const key of CONTENT_METADATA_KEYS) {
    const value = (row as Record<string, unknown>)[key]
    if (value !== undefined) metadata[key] = value
  }
  if (row.client_key) metadata.bulk_client_key = row.client_key
  return metadata
}

/** Pure — merge new content metadata over existing (never drops unrelated keys). */
export function mergeProductMetadata(
  existing: Record<string, unknown> | null | undefined,
  incoming: Record<string, unknown>
): Record<string, unknown> {
  return { ...(existing ?? {}), ...incoming }
}

/**
 * Pure — the single-variant shape used by the admin form for simple products.
 * G61-S3: this builder NEVER writes prices — bulk pricing goes exclusively
 * through /admin/bulk-products/cost?apply=1 (lib/price-apply writers).
 */
export function buildSingleVariantInput(row: BulkProductRowInput) {
  const manageInventory = row.manage_inventory ?? true
  const variant: Record<string, unknown> = {
    title: SINGLE_OPTION_VALUE,
    options: { [SINGLE_OPTION_TITLE]: SINGLE_OPTION_VALUE },
    manage_inventory: manageInventory,
    allow_backorder: row.allow_backorder ?? false,
  }
  if (row.sku && row.sku.trim()) variant.sku = row.sku.trim()
  return variant
}

/** Pure — the createProductsWorkflow product input for one row. */
export function buildCreateProductInput(row: BulkProductRowInput, defaults: BulkProductDefaults) {
  const metadata = buildProductMetadata(row)
  const product: Record<string, unknown> = {
    title: row.title,
    handle: resolveRowHandle(row),
    status: row.status ?? DEFAULT_PRODUCT_STATUS,
    shipping_profile_id: defaults.shipping_profile_id,
    sales_channels: [{ id: defaults.sales_channel_id }],
    options: [{ title: SINGLE_OPTION_TITLE, values: [SINGLE_OPTION_VALUE] }],
    variants: [buildSingleVariantInput(row)],
  }
  if (row.description !== undefined) product.description = row.description
  if (row.thumbnail) product.thumbnail = row.thumbnail
  if (row.images && row.images.length > 0) product.images = row.images.map((url) => ({ url }))
  if (row.category_ids && row.category_ids.length > 0) product.category_ids = row.category_ids
  if (Object.keys(metadata).length > 0) product.metadata = metadata
  return product
}


/**
 * Pure — the sparse product-level update payload for an existing product.
 * Only keys actually provided are included, so an update touches exactly the
 * fields the caller sent. `existingMetadata` is merged so content edits never
 * drop unrelated keys (sale_percents, badge, ...).
 */
export function buildUpdateInput(
  row: BulkProductRowInput,
  existingMetadata: Record<string, unknown> | null | undefined
): Record<string, unknown> {
  const update: Record<string, unknown> = {}
  if (row.title !== undefined) update.title = row.title
  if (row.handle !== undefined) update.handle = row.handle
  if (row.status !== undefined) update.status = row.status
  if (row.description !== undefined) update.description = row.description
  if (row.thumbnail !== undefined) update.thumbnail = row.thumbnail
  if (row.images !== undefined) update.images = row.images.map((url) => ({ url }))
  if (row.category_ids !== undefined) update.category_ids = row.category_ids

  const incomingMeta = buildProductMetadata(row)
  // `bulk_client_key` is a create-time dedupe token; never rewrite it on update.
  delete incomingMeta.bulk_client_key
  if (Object.keys(incomingMeta).length > 0) {
    update.metadata = mergeProductMetadata(existingMetadata, incomingMeta)
  }
  return update
}

/** Pure — does the row change variant-level fields (sku/inventory)? Prices are
 *  deliberately NOT variant edits anymore (G61-S3: bulk create/update never
 *  writes prices — they arrive via /admin/bulk-products/cost?apply=1). */
export function hasVariantEdits(row: BulkProductRowInput): boolean {
  return (
    row.sku !== undefined ||
    row.manage_inventory !== undefined ||
    row.allow_backorder !== undefined
  )
}

/** Pure — the sparse variant-level update payload (never carries prices). */
export function buildVariantUpdate(
  row: BulkProductRowInput,
  variantId: string
): Record<string, unknown> {
  const update: Record<string, unknown> = { id: variantId }
  if (row.sku !== undefined) update.sku = row.sku
  if (row.manage_inventory !== undefined) update.manage_inventory = row.manage_inventory
  if (row.allow_backorder !== undefined) update.allow_backorder = row.allow_backorder
  return update
}


// ── defaults resolution (never hardcoded) ────────────────────────────────────

/**
 * Resolve the environment defaults a CREATE needs, the way the admin does:
 *   - sales channel  = the store's `default_sales_channel_id`
 *   - shipping profile = the single `type: "default"` profile
 *   - stock location = the single stock location
 * (G61-S3: the region is no longer resolved here — bulk create/update never
 * writes prices; pricing is applied via /admin/bulk-products/cost?apply=1.)
 *
 * Each must resolve to EXACTLY ONE candidate — an ambiguous environment throws
 * DEFAULTS_UNRESOLVED instead of silently guessing (G61-S2 hard rule).
 */
export async function resolveBulkProductDefaults(scope: any): Promise<BulkProductDefaults> {
  const fail = (what: string): never => {
    throw new Error(`${PRODUCT_ERRORS.defaultsUnresolved}: ${what}`)
  }

  const storeSvc = scope.resolve(Modules.STORE) as any
  const stores = (await storeSvc.listStores({}, { take: 1 })) || []
  const salesChannelId: string | null = stores[0]?.default_sales_channel_id ?? null
  if (!salesChannelId) fail("default sales channel")

  const salesSvc = scope.resolve(Modules.SALES_CHANNEL) as any
  const salesChannels =
    (await salesSvc.listSalesChannels({ id: salesChannelId }, { take: 2 })) || []
  if (salesChannels.length !== 1) fail("sales channel not unique")

  const fulfillSvc = scope.resolve(Modules.FULFILLMENT) as any
  const profiles = (await fulfillSvc.listShippingProfiles({ type: "default" }, { take: 2 })) || []
  if (profiles.length !== 1) fail("default shipping profile not unique")

  const stockSvc = scope.resolve(Modules.STOCK_LOCATION) as any
  const locations = (await stockSvc.listStockLocations({}, { take: 2 })) || []
  if (locations.length !== 1) fail("stock location not unique")

  return {
    sales_channel_id: salesChannels[0].id,
    shipping_profile_id: profiles[0].id,
    stock_location_id: locations[0].id,
  }
}

// ── validation (dry-run core — ZERO writes) ──────────────────────────────────

export type BulkProductAction = "create" | "update" | "already_exists"

export interface BulkProductRowOk {
  index: number
  client_key: string
  action: BulkProductAction
  handle: string
  product_id: string | null
}

export interface BulkProductRowError {
  index: number
  client_key: string
  code: string
  message: string
}


/**
 * Validate a whole batch WITHOUT WRITING ANYTHING (the dry-run core).
 *
 * All existence facts (handles, skus, categories, update targets) are resolved
 * ONCE per batch with batched module-service reads, then each row is checked
 * against them — including duplicates WITHIN the batch. A dry run returns
 * exactly what a real write would accept or reject, with zero writes.
 */
export async function validateBulkProductRows(
  scope: any,
  rows: BulkProductRowInput[]
): Promise<{ ok: BulkProductRowOk[]; errors: BulkProductRowError[] }> {
  const list = rows || []
  const ok: BulkProductRowOk[] = []
  const errors: BulkProductRowError[] = []
  const pushError = (index: number, code: string, message?: string) => {
    errors.push({
      index,
      client_key: list[index]?.client_key ?? "",
      code,
      message: message ?? code,
    })
  }

  // Effective handle used for dedupe / collision checks. An UPDATE row without
  // an explicit handle has nothing to compare (its handle is unchanged), so it
  // is null and excluded from every handle check.
  const handles: Array<string | null> = list.map((r) =>
    r.handle && r.handle.length > 0 ? r.handle : r.product_id ? null : generateHandle(r.title)
  )

  // ── in-batch duplicates (handle + sku) ──
  const seenHandles = new Map<string, number>()
  const seenSkus = new Map<string, number>()
  const dupHandle = new Set<number>()
  const dupSku = new Set<number>()
  list.forEach((r, i) => {
    const h = handles[i]
    if (h) {
      if (seenHandles.has(h)) dupHandle.add(i)
      else seenHandles.set(h, i)
    }
    const sku = r.sku?.trim()
    if (sku) {
      if (seenSkus.has(sku)) dupSku.add(i)
      else seenSkus.set(sku, i)
    }
  })

  // ── batched existence reads ──
  const productSvc = scope.resolve(Modules.PRODUCT) as any

  const allHandles = unique(handles)
  const productByHandle = new Map<string, any>()
  if (allHandles.length > 0) {
    const found =
      (await productSvc.listProducts(
        { handle: allHandles },
        { take: allHandles.length, select: ["id", "handle", "metadata", "updated_at"] }
      )) || []
    for (const p of found) productByHandle.set(p.handle, p)
  }

  const allSkus = unique(list.map((r) => r.sku?.trim()).filter((s): s is string => !!s))
  const variantBySku = new Map<string, any>()
  if (allSkus.length > 0) {
    const found =
      (await productSvc.listProductVariants(
        { sku: allSkus },
        { take: allSkus.length, select: ["id", "sku", "product_id"] }
      )) || []
    for (const v of found) variantBySku.set(v.sku, v)
  }

  const updateIds = unique(list.map((r) => r.product_id).filter((id): id is string => !!id))
  const productById = new Map<string, any>()
  if (updateIds.length > 0) {
    const found =
      (await productSvc.listProducts(
        { id: updateIds },
        { take: updateIds.length, select: ["id", "handle", "metadata", "updated_at"] }
      )) || []
    for (const p of found) productById.set(p.id, p)
  }

  const categoryIds = unique(list.flatMap((r) => r.category_ids ?? []))
  const categorySet = new Set<string>()
  if (categoryIds.length > 0) {
    const found =
      (await productSvc.listProductCategories(
        { id: categoryIds },
        { take: categoryIds.length, select: ["id"] }
      )) || []
    for (const c of found) categorySet.add(c.id)
  }

  // ── per-row assessment ──
  list.forEach((row, index) => {
    const handle = handles[index]

    if (dupHandle.has(index)) {
      pushError(index, PRODUCT_ERRORS.duplicateHandleInBatch, handle ?? "")
      return
    }
    if (dupSku.has(index)) {
      pushError(index, PRODUCT_ERRORS.duplicateSkuInBatch, row.sku ?? "")
      return
    }
    for (const categoryId of row.category_ids ?? []) {
      if (!categorySet.has(categoryId)) {
        pushError(index, PRODUCT_ERRORS.categoryNotFound, categoryId)
        return
      }
    }

    if (row.product_id) {
      // ── UPDATE ──
      const existing = productById.get(row.product_id)
      if (!existing) {
        pushError(index, PRODUCT_ERRORS.productNotFound, row.product_id)
        return
      }
      const stale = evaluateStaleRow({
        currentUpdatedAt: existing.updated_at ?? null,
        currentRowExists: true,
        expectedUpdatedAt: row.expected_updated_at,
      })
      if (!stale.ok) {
        pushError(index, stale.code, stale.code)
        return
      }
      // A handle CHANGE must not collide with a DIFFERENT product.
      if (handle) {
        const handleOwner = productByHandle.get(handle)
        if (handleOwner && handleOwner.id !== row.product_id) {
          pushError(index, PRODUCT_ERRORS.handleTaken, handle)
          return
        }
      }
      const skuOwner = row.sku ? variantBySku.get(row.sku.trim()) : undefined
      if (skuOwner && skuOwner.product_id !== row.product_id) {
        pushError(index, PRODUCT_ERRORS.skuTaken, row.sku ?? "")
        return
      }
      ok.push({
        index,
        client_key: row.client_key,
        action: "update",
        handle: handle ?? existing.handle ?? "",
        product_id: row.product_id,
      })
      return
    }

    // ── CREATE ── (handle is always non-null here)
    const createHandle = handle as string
    const existing = productByHandle.get(createHandle)
    if (existing) {
      const isRetry = existing.metadata?.bulk_client_key === row.client_key
      if (isRetry) {
        ok.push({
          index,
          client_key: row.client_key,
          action: "already_exists",
          handle: createHandle,
          product_id: existing.id,
        })
        return
      }
      pushError(index, PRODUCT_ERRORS.handleTaken, createHandle)
      return
    }
    const skuOwner = row.sku ? variantBySku.get(row.sku.trim()) : undefined
    if (skuOwner) {
      pushError(index, PRODUCT_ERRORS.skuTaken, row.sku ?? "")
      return
    }
    ok.push({
      index,
      client_key: row.client_key,
      action: "create",
      handle: createHandle,
      product_id: null,
    })
  })

  return { ok, errors }
}

/** Unique non-empty strings, order-preserving. */
function unique(values: Array<string | null | undefined>): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const v of values) {
    if (!v || seen.has(v)) continue
    seen.add(v)
    out.push(v)
  }
  return out
}


// ── write path (per-product atomicity via core-flow workflows) ───────────────

export interface BulkProductCreateResult {
  client_key: string
  product_id: string
  already_exists: boolean
}
export interface BulkProductUpdateResult {
  client_key: string
  product_id: string
}
export interface BulkProductFailed {
  client_key: string
  code: string
  message: string
}
export interface ApplyBulkProductsResult {
  created: BulkProductCreateResult[]
  updated: BulkProductUpdateResult[]
  failed: BulkProductFailed[]
}

/** Map a thrown workflow error to a machine code (best effort). */
export function classifyProductError(error: any): string {
  const msg = String(error?.message ?? error ?? "").toLowerCase()
  // G61-S3b — the single-variant guard throws with the machine code as its
  // message; surface it verbatim as the row error code.
  if (msg.includes("variant_count_unsupported")) {
    return PRODUCT_ERRORS.variantCountUnsupported
  }
  if (msg.includes("handle") && /duplicate|already exists|unique|taken/.test(msg)) {
    return PRODUCT_ERRORS.handleTaken
  }
  if (msg.includes("sku") && /duplicate|already exists|unique|taken/.test(msg)) {
    return PRODUCT_ERRORS.skuTaken
  }
  if (msg.includes("category")) return PRODUCT_ERRORS.categoryNotFound
  if (msg.includes("product") && msg.includes("not found")) return PRODUCT_ERRORS.productNotFound
  return "ROW_ERROR"
}

/** Resolve the inventory item linked to a variant (no raw SQL). */
async function resolveInventoryItemId(scope: any, variantId: string): Promise<string | null> {
  const query = scope.resolve(ContainerRegistrationKeys.QUERY) as any
  const { data } = await query.graph({
    entity: "product_variant_inventory_item",
    fields: ["inventory_item_id", "variant_id"],
    filters: { variant_id: variantId },
  })
  return data?.[0]?.inventory_item_id ?? null
}

/**
 * Upsert the stock level for one variant at the default location. Uses the
 * core-flow inventory workflows (never raw pg): update when a level already
 * exists, else create.
 */
export async function upsertVariantStock(
  scope: any,
  variantId: string,
  stockedQuantity: number,
  locationId: string
): Promise<void> {
  const inventoryItemId = await resolveInventoryItemId(scope, variantId)
  if (!inventoryItemId) throw new Error("INVENTORY_ITEM_NOT_FOUND")

  const inventorySvc = scope.resolve(Modules.INVENTORY) as any
  const existing =
    (await inventorySvc.listInventoryLevels(
      { inventory_item_id: inventoryItemId, location_id: locationId },
      { take: 1 }
    )) || []

  if (existing.length > 0) {
    await batchInventoryItemLevelsWorkflow(scope).run({
      input: {
        update: [
          {
            id: existing[0].id,
            inventory_item_id: inventoryItemId,
            location_id: locationId,
            stocked_quantity: stockedQuantity,
          },
        ],
      },
    })
    // G63-TOROB-FULL مرحله ۲ — موجودی تغییر کرد → کش فید ترب ابطال شود.
    bumpTorobFeedVersion()
    return
  }

  await createInventoryLevelsWorkflow(scope).run({
    input: {
      inventory_levels: [
        { inventory_item_id: inventoryItemId, location_id: locationId, stocked_quantity: stockedQuantity },
      ],
    },
  })
  // G63-TOROB-FULL مرحله ۲ — موجودی جدید ایجاد شد → کش فید ترب ابطال شود.
  bumpTorobFeedVersion()
}

/** CREATE one product (+ optional stock) through the core-flow workflows. */
export async function createOneProduct(
  scope: any,
  row: BulkProductRowInput,
  defaults: BulkProductDefaults
): Promise<string> {
  const input = buildCreateProductInput(row, defaults)
  const { result } = await createProductsWorkflow(scope).run({
    input: { products: [input] } as any,
  })
  const product = result?.[0]
  if (!product?.id) throw new Error("CREATE_FAILED")

  const wantsStock =
    (row.manage_inventory ?? true) &&
    row.stocked_quantity !== undefined &&
    row.stocked_quantity !== null
  if (wantsStock) {
    // G61-S3b — SINGLE-VARIANT guard (never pick `variants[0]` silently): a
    // freshly created catalogue product must carry exactly ONE variant.
    const productSvc = scope.resolve(Modules.PRODUCT) as any
    const variants: any[] =
      Array.isArray(product.variants) && product.variants.length > 0
        ? product.variants
        : (await productSvc.listProductVariants(
            { product_id: product.id },
            { select: ["id"] }
          )) || []
    if (!isSupportedVariantCount(variants.length)) {
      throw new Error(PRODUCT_ERRORS.variantCountUnsupported)
    }
    const variantId: string | undefined = variants[0]?.id
    if (!variantId) throw new Error(PRODUCT_ERRORS.noVariant)
    await upsertVariantStock(
      scope,
      variantId,
      row.stocked_quantity as number,
      defaults.stock_location_id
    )
  }
  // G63-TOROB-FULL مرحله ۲ — محصول جدید → کش فید ترب ابطال شود.
  bumpTorobFeedVersion()
  return product.id
}

/** UPDATE one product (product-level + optional single-variant + stock). */
export async function updateOneProduct(
  scope: any,
  row: BulkProductRowInput,
  defaults: BulkProductDefaults
): Promise<void> {
  const productSvc = scope.resolve(Modules.PRODUCT) as any
  const found =
    (await productSvc.listProducts(
      { id: row.product_id },
      { take: 1, select: ["id", "metadata"] }
    )) || []
  const existing = found[0]
  if (!existing) throw new Error(PRODUCT_ERRORS.productNotFound)

  // G61-S3b — SINGLE-VARIANT guard. The catalog is single-variant today; a
  // product with != 1 variant is UNSUPPORTED and NOTHING is written for it
  // (we never silently edit `variants[0]` of a multi-variant product). Resolved
  // BEFORE any write so the row is guaranteed zero-write on failure.
  const variants =
    (await productSvc.listProductVariants(
      { product_id: row.product_id },
      { select: ["id"] }
    )) || []
  if (!isSupportedVariantCount(variants.length)) {
    throw new Error(PRODUCT_ERRORS.variantCountUnsupported)
  }

  const update = buildUpdateInput(row, existing.metadata)
  if (Object.keys(update).length > 0) {
    await updateProductsWorkflow(scope).run({
      input: { selector: { id: row.product_id }, update },
    })
  }

  if (hasVariantEdits(row)) {
    const variantId: string | undefined = variants[0]?.id
    if (!variantId) throw new Error(PRODUCT_ERRORS.noVariant)
    await batchProductVariantsWorkflow(scope).run({
      input: { update: [buildVariantUpdate(row, variantId)] },
    })
    if (
      row.stocked_quantity !== undefined &&
      row.stocked_quantity !== null &&
      (row.manage_inventory ?? true)
    ) {
      await upsertVariantStock(scope, variantId, row.stocked_quantity, defaults.stock_location_id)
    }
  }

  // G63-TOROB-FULL مرحله ۲ — محصول/واریانت به‌روز شد → کش فید ترب ابطال شود.
  bumpTorobFeedVersion()
}


/**
 * Apply a validated batch. Rows are processed SEQUENTIALLY so a slow/failed
 * product never blocks another row's transaction, and partial success is
 * reported per row (created[] / updated[] / failed[]). Rows whose index has no
 * `ok` verdict were rejected in validation and are reported separately by the
 * caller. Each product is its own workflow, so a failure rolls that product
 * back without touching the others.
 */
export async function applyBulkProductRows(
  scope: any,
  rows: BulkProductRowInput[],
  ok: BulkProductRowOk[],
  defaults: BulkProductDefaults
): Promise<ApplyBulkProductsResult> {
  const okByIndex = new Map(ok.map((o) => [o.index, o]))
  const created: BulkProductCreateResult[] = []
  const updated: BulkProductUpdateResult[] = []
  const failed: BulkProductFailed[] = []

  for (let index = 0; index < rows.length; index++) {
    const verdict = okByIndex.get(index)
    if (!verdict) continue // validation error — reported by the caller
    const row = rows[index]
    try {
      if (verdict.action === "already_exists") {
        created.push({
          client_key: row.client_key,
          product_id: verdict.product_id!,
          already_exists: true,
        })
        continue
      }
      if (verdict.action === "update") {
        await updateOneProduct(scope, row, defaults)
        updated.push({ client_key: row.client_key, product_id: row.product_id! })
        continue
      }
      const productId = await createOneProduct(scope, row, defaults)
      created.push({ client_key: row.client_key, product_id: productId, already_exists: false })
    } catch (error: any) {
      failed.push({
        client_key: row.client_key,
        code: classifyProductError(error),
        message: error?.message || String(error),
      })
    }
  }

  return { created, updated, failed }
}

