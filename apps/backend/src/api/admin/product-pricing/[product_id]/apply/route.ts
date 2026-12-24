import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { Modules, ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { planVariantActions } from "../../../../../lib/pricing-engine"
import { applyVariantPrices } from "../../../../../lib/price-apply"
import {
  buildPricingView,
  validateWindow,
  type PricingVariantView,
  type RequestedWindow,
} from "../../helpers"

/**
 * G59-B1 — POST /admin/product-pricing/:product_id/apply[?dry_run=1]
 *
 * Runs the pricing engine for every `auto` cost row and makes the LIVE prices
 * match the computed ones:
 *   - base    -> updateProductVariantsWorkflow (toman x 10, currency "irr",
 *                the same payload shape the admin product form posts to
 *                /admin/products/:id/variants/:vid)
 *   - special -> the SHARED sale-price writer (lib/sale-price-writer), so a
 *                special price created here is byte-identical to one created
 *                by /admin/sale-prices
 *   - percent -> recomputed from the engine, never derived from a rounded price
 *   - sale off -> the sale price list is deactivated
 *
 * `manual` rows are never touched (the admin owns their price).
 * IDEMPOTENT: a row is written only when the live value differs from the
 * computed one, so a second apply performs zero writes.
 */

const DRY_RUN_TRUTHY = new Set(["1", "true", "yes", "on"])

interface ApplyPlanRow {
  variant_id: string
  variant_title: string | null
  sku: string | null
  before: {
    list_toman: number | null
    special_toman: number | null
    percent: number | null
    starts_at: string | null
    ends_at: string | null
  }
  after: {
    list_toman: number | null
    special_toman: number | null
    percent: number | null
    starts_at: string | null
    ends_at: string | null
  }
  changed: { list: boolean; special: boolean; percent: boolean; dates: boolean }
  actions: string[]
}

function planRow(v: PricingVariantView, requested: RequestedWindow | null): ApplyPlanRow {
  const saleEnabled = v.cost?.sale_enabled === true
  // G59-C: the plan decision lives in the engine (pure, unit-tested). A target
  // with the sale OFF and a leftover live special produces `clear_special`.
  const actions = planVariantActions({
    saleEnabled,
    driftList: v.drift.list,
    driftSpecial: v.drift.special,
    driftPercent: v.drift.percent,
  })
  if (actions.length === 0) actions.push("skip")

  return {
    variant_id: v.variant_id,
    variant_title: v.variant_title,
    sku: v.sku,
    before: {
      list_toman:
        v.live.base_amount_rial === null ? null : Math.round(v.live.base_amount_rial / 10),
      special_toman:
        v.stored.sale_amount_rial === null ? null : Math.round(v.stored.sale_amount_rial / 10),
      percent: null,
      starts_at: v.stored.starts_at,
      ends_at: v.stored.ends_at,
    },
    after: {
      list_toman: v.computed?.listToman ?? null,
      special_toman: saleEnabled ? (v.computed?.specialToman ?? null) : null,
      percent: saleEnabled ? (v.computed?.specialPercent ?? null) : null,
      // G59-D — the window this apply will persist (requested wins, else stored)
      starts_at: requested ? requested.starts_at : v.stored.starts_at,
      ends_at: requested ? requested.ends_at : v.stored.ends_at,
    },
    changed: {
      list: v.drift.list,
      special: v.drift.special,
      percent: v.drift.percent,
      dates: v.drift.dates,
    },
    actions,
  }
}

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const productId = req.params.product_id as string
  if (!productId) {
    return res.status(400).json({ message: "product_id is required" })
  }

  const logger = req.scope.resolve(ContainerRegistrationKeys.LOGGER)
  const rawDryRun = String((req.query.dry_run as string) ?? "").toLowerCase()
  const dryRun = DRY_RUN_TRUTHY.has(rawDryRun)

  // G59-D — optional window body { targets: [{ variant_id, starts_at, ends_at }] }.
  // Semantics: a target whose request carries a starts_at/ends_at KEY (even null)
  // has its window REPLACED exactly (null = no limit). An absent key, absent
  // target, or a bodyless request never touches dates (plain apply is safe).
  const windows = new Map<string, RequestedWindow>()
  const rawTargets = (req.body as any)?.targets
  if (rawTargets !== undefined) {
    if (!Array.isArray(rawTargets)) {
      return res.status(400).json({ message: "targets must be an array" })
    }
    for (const t of rawTargets) {
      if (!t || typeof t.variant_id !== "string" || t.variant_id.length === 0) {
        return res.status(400).json({ message: "targets[].variant_id is required" })
      }
      if (!("starts_at" in t) && !("ends_at" in t)) continue
      const startsAt = t.starts_at == null ? null : String(t.starts_at)
      const endsAt = t.ends_at == null ? null : String(t.ends_at)
      const check = validateWindow(startsAt, endsAt)
      if (!check.ok) {
        return res
          .status(400)
          .json({ message: check.message, variant_id: t.variant_id })
      }
      windows.set(t.variant_id, { replace: true, starts_at: startsAt, ends_at: endsAt })
    }
  }

  const productModuleService = req.scope.resolve(Modules.PRODUCT) as any

  try {
    const found = await productModuleService.listProducts(
      { id: productId },
      { take: 1, select: ["id"] }
    )
    if (!Array.isArray(found) || found.length === 0) {
      return res.status(404).json({ message: "محصول یافت نشد" })
    }

    const view = await buildPricingView(req.scope, productId, { windows })

    const skipped: Array<{ variant_id: string; reason: string }> = []
    const errorRows: Array<{ variant_id: string; errors: string[]; warnings: string[] }> = []
    const plan: ApplyPlanRow[] = []

    for (const v of view.variants) {
      if (!v.cost) {
        skipped.push({ variant_id: v.variant_id, reason: "no_cost" })
        continue
      }
      if (v.cost.pricing_mode !== "auto") {
        skipped.push({ variant_id: v.variant_id, reason: "manual" })
        continue
      }
      if ((v.computed?.errors.length ?? 0) > 0) {
        errorRows.push({
          variant_id: v.variant_id,
          errors: v.computed!.errors,
          warnings: v.computed!.warnings,
        })
      }
      plan.push(planRow(v, windows.get(v.variant_id) ?? null))
    }

    if (!dryRun && errorRows.length > 0) {
      return res.status(400).json({
        message: "محاسبهٔ قیمت برای برخی واریانت‌ها خطا دارد؛ هیچ قیمتی نوشته نشد",
        errors: errorRows,
        dry_run: false,
      })
    }

    const changes = plan.filter((p) => p.actions[0] !== "skip")
    const unchanged = plan.filter((p) => p.actions[0] === "skip").map((p) => p.variant_id)

    if (dryRun) {
      return res.json({
        product_id: productId,
        dry_run: true,
        plan,
        changes,
        unchanged,
        skipped,
        errors: errorRows,
      })
    }

    const applied: Array<{ variant_id: string; actions: string[] }> = []

    for (const row of changes) {
      const v = view.variants.find((x) => x.variant_id === row.variant_id)!
      const computed = v.computed!
      // G61-S3b (FIX B) — write through the SHARED per-variant writer
      // (lib/price-apply.applyVariantPrices) instead of an inline copy, so the
      // single-product tab and the bulk «ذخیره و اعمال» path can never drift:
      //   set_list      -> updateProductVariantsWorkflow (same payload)
      //   set_special   -> upsertSalePrice
      //   clear_special -> deactivateSalePrice
      // The plan is still decided by the shared, pure planVariantActions (run
      // inside applyVariantPrices with the SAME drift flags this route used),
      // so the writers, their order and this response shape are unchanged.
      // NOTE: the non-dry branch aborts above when any variant has engine
      // errors, so every row here has a computable list/special price — the
      // shared writer therefore performs exactly the actions the inline loop
      // performed (a "skipped" result is unreachable for a `changes` row).
      const result = await applyVariantPrices(req.scope, {
        productId,
        variantId: v.variant_id,
        saleEnabled: v.cost!.sale_enabled === true,
        computed: {
          listToman: computed.listToman,
          specialToman: computed.specialToman,
          specialPercent: computed.specialPercent,
        },
        drift: { list: v.drift.list, special: v.drift.special, percent: v.drift.percent },
        // G59-D: only when the request carried the window keys (opt-in).
        window: windows.get(v.variant_id) ?? null,
      })
      applied.push({ variant_id: v.variant_id, actions: result.actions })
    }

    const after = await buildPricingView(req.scope, productId)

    return res.json({
      product_id: productId,
      dry_run: false,
      applied,
      applied_count: applied.length,
      unchanged,
      skipped,
      errors: errorRows,
      view: after,
    })
  } catch (error: any) {
    logger?.error?.(`[product-pricing apply error] ${error?.stack || error}`)
    return res.status(500).json({ message: error?.message || "Unknown error" })
  }
}

