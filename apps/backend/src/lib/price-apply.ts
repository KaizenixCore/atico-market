import { updateProductVariantsWorkflow } from "@medusajs/core-flows"
import { planVariantActions } from "./pricing-engine"
import { deactivateSalePrice, upsertSalePrice } from "./sale-price-writer"
import { bumpTorobFeedVersion } from "./torob/cache"
import {
  REGION_IRR_ID,
  tomanToStored,
  type RequestedWindow,
} from "../api/admin/product-pricing/helpers"

/**
 * G61-S3 — the SHARED per-variant "apply computed prices" writer.
 *
 * Extracted from the single-product apply route
 * (api/admin/product-pricing/[product_id]/apply/route.ts:199-264) so the BULK
 * endpoint ("ذخیره و اعمال") writes prices through the EXACT same writers the
 * single-product pricing tab uses:
 *
 *   - set_list      -> updateProductVariantsWorkflow (the same payload shape
 *                      the admin product form posts to
 *                      /admin/products/:id/variants/:vid)
 *   - set_special   -> upsertSalePrice  (lib/sale-price-writer — byte-identical
 *                      to /admin/sale-prices)
 *   - clear_special -> deactivateSalePrice (lib/sale-price-writer)
 *
 * The PLAN is decided by lib/pricing-engine.planVariantActions (pure, shared —
 * never re-implemented here). Callers MUST refuse to call this when the
 * engine reports errors for the target (never write a 0 / invalid price).
 *
 * IDEMPOTENT by construction: a target whose drift flags are all false
 * produces plan ["skip"] and performs ZERO writes.
 */

export interface ApplyVariantPricesInput {
  productId: string
  variantId: string
  /** The effective cost row's sale_enabled (callers skip manual/no-cost rows). */
  saleEnabled: boolean
  /** Engine output (computePrices) — never recomputed here. */
  computed: {
    listToman: number | null
    specialToman: number | null
    specialPercent: number | null
  }
  /** Drift flags from the admin pricing view (engine vs STORED state). */
  drift: { list: boolean; special: boolean; percent: boolean }
  /** G59-D opt-in window (bulk passes null; single-product passes targets[]). */
  window?: RequestedWindow | null
}

export type ApplyVariantPricesResult =
  | { status: "skipped"; actions: ["skip"]; listToman: null; saleToman: null }
  | { status: "applied"; actions: string[]; listToman: number | null; saleToman: number | null }

export async function applyVariantPrices(
  scope: any,
  input: ApplyVariantPricesInput
): Promise<ApplyVariantPricesResult> {
  const actions = planVariantActions({
    saleEnabled: input.saleEnabled,
    driftList: input.drift.list,
    driftSpecial: input.drift.special,
    driftPercent: input.drift.percent,
  })
  if (actions[0] === "skip") {
    return { status: "skipped", actions: ["skip"], listToman: null, saleToman: null }
  }

  const performed: string[] = []

  if (input.drift.list && input.computed.listToman != null) {
    // The admin product form posts this exact shape to /admin/products/:id/
    // variants/:vid; the pricing layer stores a plain irr amount (no
    // price_rule), identical to existing rows. (any[] — mirrors the
    // single-product apply route, whose DTO carries region_id.)
    const priceDtos: any[] = [
      {
        currency_code: "irr",
        amount: tomanToStored(input.computed.listToman),
        region_id: REGION_IRR_ID,
      },
    ]
    await updateProductVariantsWorkflow(scope).run({
      input: {
        product_variants: [
          {
            id: input.variantId,
            prices: priceDtos,
          },
        ],
      },
    })
    performed.push("set_list")
  }

  if (input.saleEnabled && input.computed.specialToman != null) {
    const window = input.window ?? null
    const result = await upsertSalePrice(scope, {
      variantId: input.variantId,
      productId: input.productId,
      saleAmountRial: tomanToStored(input.computed.specialToman),
      percentAction: input.computed.specialPercent ?? null,
      description: `Cost-based sale for ${input.variantId}`,
      ...(window
        ? { replaceWindow: true, startsAt: window.starts_at, endsAt: window.ends_at }
        : {}),
    })
    if (!result.ok) {
      throw new Error(`sale price write failed for ${input.variantId}: ${result.message}`)
    }
    performed.push("set_special")
  } else if (!input.saleEnabled) {
    // Mirrors the single-product loop: when the target's sale is OFF and the
    // row is in the change set, the sale list is deactivated (idempotent — a
    // target that never had a sale list reports deactivated=false).
    const result = await deactivateSalePrice(scope, {
      variantId: input.variantId,
      productId: input.productId,
    })
    if (!result.ok) {
      throw new Error(`sale clear failed for ${input.variantId}: ${result.message}`)
    }
    performed.push("clear_special")
  }

  if (performed.length === 0) {
    return { status: "skipped", actions: ["skip"], listToman: null, saleToman: null }
  }

  // G63-TOROB-FULL مرحله ۲ — قیمت تغییر کرد → کش فید ترب ابطال شود.
  bumpTorobFeedVersion()

  return {
    status: "applied",
    actions: performed,
    listToman: input.computed.listToman ?? null,
    saleToman:
      input.saleEnabled && input.computed.specialToman != null
        ? input.computed.specialToman
        : null,
  }
}