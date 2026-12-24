import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { Modules } from "@medusajs/framework/utils"

/**
 * Custom POST /store/payment-collections/:id/payment-sessions
 *
 * Bypasses Medusa's createPaymentSessionsWorkflow which has a known issue:
 * The workflow's createPaymentAccountHolderStep tries to resolve the provider
 * by raw id (e.g. "zarinpal") but the DI container key is pp_{identifier}_{id}
 * (e.g. "pp_zarinpal_zarinpal"). This causes AwilixResolutionError for logged-in
 * users because the workflow runs the account holder step for authenticated customers.
 *
 * This custom endpoint calls paymentModuleService.createPaymentSession directly,
 * bypassing the workflow entirely (no account holder step).
 *
 * The caller MUST pass provider_id that matches the container key.
 * For zarinpal: provider_id = "pp_zarinpal_zarinpal" (returned by /store/payment-providers)
 */
export const POST = async (
  req: MedusaRequest,
  res: MedusaResponse
) => {
  const { id } = req.params
  const { provider_id } = req.body as any

  if (!provider_id) {
    return res.status(400).json({
      message: "provider_id is required",
    })
  }

  try {
    const paymentModuleService = req.scope.resolve(Modules.PAYMENT)

    // Direct call to createPaymentSession — no workflow, no account holder step
    const query = req.scope.resolve("query")
    const {data: rows} = await query.graph({entity:"payment_collection",fields:["id","amount","currency_code"],filters:{id}})
    const collection = rows?.[0]
    if (!collection) return res.status(404).json({message:"Payment collection not found"})
    const session = await paymentModuleService.createPaymentSession(id, {
      provider_id, amount: collection.amount, currency_code: collection.currency_code, data:{}, context:{},
    })
    const { data: collections } = await query.graph({
      entity: "payment_collection",
      fields: req.queryConfig.fields || [
        "id",
        "amount",
        "currency_code",
        "payment_sessions.*",
      ],
      filters: { id },
    })

    res.status(200).json({
      payment_collection: collections?.[0] || { id, payment_sessions: [session] },
    })
  } catch (error: any) {
    console.error("[custom-payment-session] Error:", error.message)
    res.status(500).json({
      message: error.message || "Failed to create payment session",
    })
  }
}