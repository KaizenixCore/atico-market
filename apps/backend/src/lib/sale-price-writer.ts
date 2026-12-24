import { Modules } from "@medusajs/framework/utils"
import type { MedusaContainer } from "@medusajs/framework/types"
import { Pool } from "pg"

/**
 * G59-B1 — the shared sale-price WRITER.
 *
 * Extracted from api/admin/sale-prices/route.ts so that a second caller
 * (POST /admin/product-pricing/:id/apply) can write a special price through
 * EXACTLY the same code path. Behaviour is byte-identical to the original
 * inline implementation: same SQL, same ordering, same log lines, same
 * responses (the route now only maps the returned result onto res).
 *
 * Sale prices are real Medusa price lists:
 *   price_list.title  = "sale:<variant_id>", type = "sale"
 *   price_list.status = "active" (active sale) | "draft" (disabled)
 *   price row in that list's price set, currency "irr", amount in RIAL
 * Plus product.metadata.sale_percents[variant_id] = integer percent.
 */

/**
 * Module-level singleton — never create inside the request handler.
 */
export const dbPool = new Pool({
  connectionString: process.env.DATABASE_URL || "postgres://atico:atico_pass@localhost/medusa-my-medusa-store",
  max: 1,
})

/**
 * Resolve a variant's live price_set_id deterministically.
 * Strongly prefers the non-deleted link row; only falls back to a
 * soft-deleted one if none is live. Logs a warning when no live row exists.
 */
export async function resolvePriceSetId(variantId: string): Promise<string | null> {
  const result = await dbPool.query(
    `SELECT price_set_id, deleted_at
     FROM product_variant_price_set
     WHERE variant_id = $1
     ORDER BY (deleted_at IS NULL) DESC, created_at DESC
     LIMIT 1`,
    [variantId]
  )
  if (result.rows?.length > 0 && result.rows[0]?.price_set_id) {
    const row = result.rows[0]
    if (row.deleted_at) {
      console.warn(
        `[sale-prices] WARNING: variant ${variantId} has NO live price_set link. ` +
        `Falling back to soft-deleted price_set_id ${row.price_set_id}. ` +
        `This is a data-integrity problem.`
      )
    }
    return row.price_set_id
  }
  return null
}

/**
 * Normalise a persisted per-variant sale percent into three states:
 *   - a number (integer, 0 < v < 100)      → SET the key
 *   - the string "delete"                   → explicit invalid (0, >=100,
 *     null, NaN) → DELETE the key
 *   - the string "absent"                   → leave existing keys untouched
 */
export function normaliseSalePercent(raw: unknown): number | "absent" {
  if (raw === null || raw === undefined) return "absent"
  if (typeof raw !== "number" && typeof raw !== "string") return "absent"
  const n = Number(raw)
  if (!Number.isFinite(n)) return "absent"
  const int = Math.round(n)
  if (int <= 0 || int >= 100) return "absent"
  return int
}

/**
 * Read the persisted per-variant percent map from product metadata.
 * Always returns a plain object (never null/undefined).
 */
export function readSalePercents(
  metadata: Record<string, unknown> | null | undefined
): Record<string, number> {
  const raw = metadata?.sale_percents
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {}
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const n = normaliseSalePercent(v)
    if (n !== "absent") out[k] = n
  }
  return out
}

/** A result the route maps 1:1 onto the original HTTP response. */
export type SalePriceWriteResult =
  | { ok: true; status: 200; body: Record<string, unknown> }
  | { ok: false; status: 400; message: string }

export interface UpsertSalePriceInput {
  variantId: string
  productId: string
  /** Sale price in RIAL. <= 0 deactivates (same as the original route). */
  saleAmountRial: number
  startsAt?: string | null
  endsAt?: string | null
  description?: string
  /**
   * G59-D — OPT-IN, default false (= byte-identical legacy behaviour).
   * When true, `startsAt`/`endsAt` are written EXACTLY as given, where an
   * explicit `null` CLEARS the window on both the price_list row and the
   * product.metadata.sale_starts_at / sale_ends_at mirror.
   * When false/absent, falsy dates are ignored and any existing window is kept.
   */
  replaceWindow?: boolean
  /**
   * Percent to persist for this variant:
   *   number  -> SET   (caller is the source of truth, e.g. the pricing engine)
   *   "delete"-> remove the key (explicit invalid value)
   *   null    -> field ABSENT from the request -> DERIVE from base + sale amount
   *              (the original backward-compatible behaviour)
   */
  percentAction: number | "delete" | null
}

/**
 * G59-D — pure: the window (starts_at/ends_at) a write should persist.
 * `replaceWindow` present-key semantics: true => adopt EXACTLY (null clears);
 * false => keep the existing value for any falsy input (legacy behaviour).
 */
export function resolveWindowWrite(
  replaceWindow: boolean,
  startsAt: string | null | undefined,
  endsAt: string | null | undefined,
  existing: { starts_at: string | null; ends_at: string | null }
): { starts_at: string | null; ends_at: string | null } {
  if (replaceWindow) {
    return { starts_at: startsAt ?? null, ends_at: endsAt ?? null }
  }
  return {
    starts_at: startsAt || existing.starts_at || null,
    ends_at: endsAt || existing.ends_at || null,
  }
}

/**
 * Create / update / deactivate the sale price list of ONE variant.
 * Mirrors api/admin/sale-prices POST exactly (ordering, logs, responses).
 * Throws only for unexpected infrastructure failures — the caller keeps its
 * own try/catch so the 500 body shape is unchanged.
 */
export async function upsertSalePrice(
  container: MedusaContainer,
  input: UpsertSalePriceInput
): Promise<SalePriceWriteResult> {
  const { variantId, productId, saleAmountRial, startsAt, endsAt, description } = input
  const percentAction = input.percentAction
  const replaceWindow = input.replaceWindow === true
  const priceListTitle = `sale:${variantId}`

  const pricingModuleService = container.resolve(Modules.PRICING) as any
  const productModuleService = container.resolve(Modules.PRODUCT) as any

  // Resolve price_set_id deterministically
  let priceSetId = ""
  try {
    const resolved = await resolvePriceSetId(variantId)
    if (resolved) {
      priceSetId = resolved
    }
  } catch (err: any) {
    console.error("[price_set resolve error]", err?.message || err)
    throw new Error(
      `Failed to resolve price_set_id for variant ${variantId}: ${err?.message || err}`
    )
  }

  if (!priceSetId) {
    return {
      ok: false,
      status: 400,
      message: `Could not resolve price_set_id for variant ${variantId}. Ensure the variant has a price set.`,
    }
  }

  // Get product's current metadata (safety: spread existing, never overwrite)
  const product = await productModuleService.retrieveProduct(productId, {})
  const existingMetadata: Record<string, unknown> =
    (product.metadata as Record<string, unknown>) || {}

  // Live variant ids for pruning orphaned sale_percents keys (direct SQL —
  // matches the file's existing pattern; avoids unverified module methods).
  let liveVariantIds = new Set<string>()
  try {
    const liveRes = await dbPool.query(
      `SELECT id FROM product_variant WHERE product_id = $1 AND deleted_at IS NULL`,
      [productId]
    )
    liveVariantIds = new Set((liveRes.rows || []).map((r: any) => r.id))
  } catch {
    liveVariantIds = new Set()
  }
  const pruneSalePercents = (map: Record<string, number>): Record<string, number> => {
    const out: Record<string, number> = {}
    for (const [k, v] of Object.entries(map)) {
      if (liveVariantIds.has(k)) out[k] = v
    }
    return out
  }

  // Find existing sale price list for this variant
  // Use direct SQL for reliable title-based lookup (title is not a filterable property)
  const existingResult = await dbPool.query(
    `SELECT id, title, status, starts_at, ends_at
     FROM price_list
     WHERE title = $1 AND type = 'sale' AND deleted_at IS NULL
     LIMIT 1`,
    [priceListTitle]
  )
  const existingPriceList = existingResult.rows?.length > 0 ? existingResult.rows[0] : null

  // DELETE case: set to "draft" so Medusa's SQL filter skips it
  if (saleAmountRial <= 0) {
    if (existingPriceList) {
      await pricingModuleService.updatePriceLists([
        {
          id: existingPriceList.id,
          status: "draft" as const,
        },
      ])
    }
    const cleanedMetadata = { ...existingMetadata }
    ;(cleanedMetadata as Record<string, unknown>).sale_starts_at = null
    ;(cleanedMetadata as Record<string, unknown>).sale_ends_at = null
    // Clear ONLY this variant's persisted percent (never the whole map).
    const percents = readSalePercents(existingMetadata)
    delete percents[variantId]
    cleanedMetadata.sale_percents = pruneSalePercents(percents)
    await productModuleService.updateProducts(productId, { metadata: cleanedMetadata })
    return {
      ok: true,
      status: 200,
      body: { action: "deleted", variant_id: variantId, product_id: productId },
    }
  }

  if (saleAmountRial < 10000) {
    return {
      ok: false,
      status: 400,
      message: "Sale price must be at least 1,000 Toman (10,000 Rial)",
    }
  }

  /** CREATE or UPDATE */
  let priceListId: string
  let action: "created" | "updated"

  if (existingPriceList) {
    // Update existing price list dates and status
    const updateData: Record<string, unknown> = { id: existingPriceList.id }
    if (replaceWindow) {
      // G59-D opt-in: adopt EXACTLY (null clears the window)
      updateData.starts_at = startsAt ?? null
      updateData.ends_at = endsAt ?? null
    } else {
      if (startsAt) updateData.starts_at = startsAt
      if (endsAt) updateData.ends_at = endsAt
    }
    updateData.status = "active"
    await pricingModuleService.updatePriceLists([updateData])

    // Remove old prices, then add the new one
    const pls = await pricingModuleService.listPriceLists(
      { id: existingPriceList.id },
      { relations: ["prices"] }
    )
    const oldPrices = pls[0]?.prices || []
    if (oldPrices.length > 0) {
      const priceIds = oldPrices.map((p: any) => p.id)
      await pricingModuleService.removePrices(priceIds)
    }

    // Add the new price
    await pricingModuleService.addPriceListPrices([
      {
        price_list_id: existingPriceList.id,
        prices: [{ price_set_id: priceSetId, currency_code: "irr", amount: saleAmountRial }],
      },
    ])

    priceListId = existingPriceList.id
    action = "updated"
  } else {
    // Create new price list
    const created = await pricingModuleService.createPriceLists([
      {
        title: priceListTitle,
        description: description || `Sale price for variant ${variantId}`,
        type: "sale" as const,
        status: "active" as const,
        starts_at: replaceWindow ? startsAt ?? null : startsAt,
        ends_at: replaceWindow ? endsAt ?? null : endsAt,
        prices: [{ price_set_id: priceSetId, currency_code: "irr", amount: saleAmountRial }],
      },
    ])
    priceListId = created[0].id
    action = "created"
  }

  // Update metadata — MERGE, never replace. Persist the per-variant percent.
  const updatedMetadata: Record<string, unknown> = { ...existingMetadata }
  if (replaceWindow) {
    // G59-D opt-in: the mirror follows the price_list exactly (null clears).
    const w = resolveWindowWrite(true, startsAt, endsAt, { starts_at: null, ends_at: null })
    updatedMetadata.sale_starts_at = w.starts_at
    updatedMetadata.sale_ends_at = w.ends_at
  } else {
    if (startsAt) updatedMetadata.sale_starts_at = startsAt
    if (endsAt) updatedMetadata.sale_ends_at = endsAt
    if (!startsAt && existingMetadata.sale_starts_at) {
      updatedMetadata.sale_starts_at = existingMetadata.sale_starts_at
    }
    if (!endsAt && existingMetadata.sale_ends_at) {
      updatedMetadata.sale_ends_at = existingMetadata.sale_ends_at
    }
  }

  // percentAction === null means the field was ABSENT from the request, so
  // derive it from base price + sale amount (backward compatible).
  let resolvedPercentAction: number | "delete" | null = percentAction
  if (resolvedPercentAction === null) {
    try {
      const baseRes = await dbPool.query(
        `SELECT p.amount
         FROM price p
         JOIN product_variant_price_set pvps ON pvps.price_set_id = p.price_set_id
         WHERE pvps.variant_id = $1 AND p.currency_code = 'irr'
           AND p.price_list_id IS NULL
         ORDER BY (pvps.deleted_at IS NULL) DESC, pvps.created_at DESC
         LIMIT 1`,
        [variantId]
      )
      const baseRial = baseRes.rows?.[0]?.amount
      if (
        typeof baseRial === "number" &&
        baseRial > 0 &&
        saleAmountRial > 0 &&
        saleAmountRial < baseRial
      ) {
        resolvedPercentAction = Math.round((1 - saleAmountRial / baseRial) * 100)
      } else {
        resolvedPercentAction = null
      }
    } catch {
      resolvedPercentAction = null
    }
  }

  const percents = readSalePercents(existingMetadata)
  if (resolvedPercentAction === "delete") {
    delete percents[variantId]
  } else if (typeof resolvedPercentAction === "number") {
    percents[variantId] = resolvedPercentAction
  }
  // null (absent) → leave map untouched
  updatedMetadata.sale_percents = pruneSalePercents(percents)
  await productModuleService.updateProducts(productId, { metadata: updatedMetadata })

  return {
    ok: true,
    status: 200,
    body: {
      action,
      variant_id: variantId,
      product_id: productId,
      price_list_id: priceListId,
      price_set_id: priceSetId,
      currency_code: "irr",
      sale_amount_rial: saleAmountRial,
      starts_at: replaceWindow
        ? startsAt ?? null
        : startsAt || existingMetadata.sale_starts_at || null,
      ends_at: replaceWindow
        ? endsAt ?? null
        : endsAt || existingMetadata.sale_ends_at || null,
    },
  }
}

/**
 * Deactivate (never hard-delete) the sale price list of ONE variant and clear
 * its persisted percent. Mirrors api/admin/sale-prices DELETE exactly.
 */
export async function deactivateSalePrice(
  container: MedusaContainer,
  input: { variantId: string; productId: string }
): Promise<SalePriceWriteResult> {
  const { variantId, productId } = input
  const priceListTitle = `sale:${variantId}`

  const pricingModuleService = container.resolve(Modules.PRICING) as any
  const productModuleService = container.resolve(Modules.PRODUCT) as any

  // Find by title using direct SQL (reliable)
  const existingResult = await dbPool.query(
    `SELECT id FROM price_list WHERE title = $1 AND type = 'sale' AND deleted_at IS NULL LIMIT 1`,
    [priceListTitle]
  )

  // Deactivation must be explicit: report whether an applicable sale price
  // list actually existed and was transitioned to draft. Admin uses this
  // typed result to verify the disable flow instead of assuming success.
  let deactivated = false
  if (existingResult.rows?.length > 0) {
    await pricingModuleService.updatePriceLists([
      {
        id: existingResult.rows[0].id,
        status: "draft" as const,
      },
    ])
    deactivated = true
  }

  const product = await productModuleService.retrieveProduct(productId, {})
  const existingMetadata: Record<string, unknown> =
    (product.metadata as Record<string, unknown>) || {}
  const cleanedMetadata = { ...existingMetadata }
  ;(cleanedMetadata as Record<string, unknown>).sale_starts_at = null
  ;(cleanedMetadata as Record<string, unknown>).sale_ends_at = null
  // Clear ONLY this variant's persisted percent (never the whole map).
  const percents = readSalePercents(existingMetadata)
  delete percents[variantId]
  cleanedMetadata.sale_percents = percents
  await productModuleService.updateProducts(productId, { metadata: cleanedMetadata })

  return {
    ok: true,
    status: 200,
    body: {
      action: "deactivated",
      variant_id: variantId,
      product_id: productId,
      deactivated,
      metadata_cleared: true,
    },
  }
}

