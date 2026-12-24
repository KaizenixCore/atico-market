import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { Modules } from "@medusajs/framework/utils"

const ZARINPAL_PROVIDER_ID = "pp_zarinpal_zarinpal"

export const POST = async (
  req: MedusaRequest,
  res: MedusaResponse
) => {
  try {
    const body = req.body as any


    const paymentModuleService = req.scope.resolve(Modules.PAYMENT)
    const query = req.scope.resolve("query")

    const payment_collection_id =
      body?.payment_collection_id ||
      body?.paymentCollectionId ||
      body?.payment_collection?.id

    if (!payment_collection_id) {
      return res.status(400).json({
        message: "payment_collection_id is required",
      })
    }

    // Query the payment_collection to get the actual amount and currency_code
    const { data: collections } = await query.graph({
      entity: "payment_collection",
      fields: ["id", "amount", "currency_code", "cart_id"],
      filters: { id: payment_collection_id },
    })
    const paymentCollection = collections?.[0] as any

    if (!paymentCollection) {
      return res.status(400).json({
        message: "payment_collection not found",
      })
    }

    // ⚠️ Guard: Check if a pending Zarinpal session already exists for this payment_collection
    // Query payment_sessions on this payment_collection to avoid duplicates
    const { data: existingSessions } = await query.graph({
      entity: "payment_session",
      fields: ["id", "provider_id", "status", "amount"],
      filters: {
        payment_collection_id: payment_collection_id,
        provider_id: ZARINPAL_PROVIDER_ID,
      },
    })
    const existingZarinpal = (existingSessions || []).find(
      (s: any) => s.status === "pending" && s.amount > 0
    )
    if (existingZarinpal) {
      console.log("[zarinpal-payment-session] Using existing pending zarinpal session:", existingZarinpal.id, "amount:", existingZarinpal.amount)
      return res.status(200).json({
        payment_session: existingZarinpal,
        reused: true,
      })
    }

    let amount = paymentCollection.amount
    const currency_code = paymentCollection.currency_code || "irr"

    // Resolve the cart linked to this payment_collection. payment_collection
    // has NO cart_id column (FACT 1) — the relation lives in the link table
    // cart_payment_collection. This id is the restart-survivable anchor the
    // verify route reads back after a process restart.
    let cartId = ""
    if (!cartId) {
      try {
        const { data: links } = await query.graph({
          entity: "cart_payment_collection",
          fields: ["cart_id"],
          filters: { payment_collection_id: payment_collection_id, deletedAt: null },
        })
        cartId = links?.[0]?.cart_id || ""
      } catch { /* silent */ }
    }

    // ⚠️ If payment_collection amount is 0, fall back to cart total
    if (!amount || amount === 0) {
      if (cartId) {
        try {
          const { data: cartInfo } = await query.graph({
            entity: "cart",
            fields: ["id", "total"],
            filters: { id: cartId },
          })
          const cart = cartInfo?.[0] as any
          if (cart?.total && cart.total > 0) {
            console.log("[zarinpal-payment-session] FALLBACK: using cart.total instead of payment_collection.amount=0")
            amount = cart.total
          }
        } catch (e) {
          console.warn("[zarinpal-payment-session] Could not fetch cart for amount fallback:", e)
        }
      }
    }

    // If amount is still 0 or missing, return 400 and DO NOT create payment session
    if (!amount || amount === 0) {
      console.error("[zarinpal-payment-session] ABORT: amount is 0 after all fallbacks. cart_id=", cartId || "unknown")
      return res.status(400).json({
        message: "Cannot create payment session with amount=0. Cart total is missing or zero.",
      })
    }

    // Use the provider_id from the API response of /store/payment-providers
    const finalProviderId = ZARINPAL_PROVIDER_ID

    console.log("[zarinpal-payment-session] provider_id used (copied from /store/payment-providers response):", finalProviderId)

    console.log("[zarinpal-payment-session] payment_collection_id:", payment_collection_id)

    const paymentSession = await paymentModuleService.createPaymentSession(
      payment_collection_id,
      {
        provider_id: finalProviderId,
        amount,
        currency_code,
        data: {

          provider_id_original: body?.provider_id,
          forced_provider_id: finalProviderId,
          // PROD-HOTFIX-1/B3 — restart-survivable authority/cart mapping.
          // The in-memory authority map dies with the process; if the gateway
          // callback arrives after a pm2 restart, verify falls back to this
          // payment_session and reads cart_id + the exact amounts. The
          // authority is written later by /store/payment/zarinpal once the
          // gateway returns it.
          zarinpal_persist: {
            cart_id: cartId,
            gateway_amount: currency_code.toLowerCase() === "irt" ? Math.round(amount / 10) : Math.round(amount),
            amount_rial: Math.round(amount),
          },
        },
        context: {},
      }
    )

    console.log("[zarinpal-payment-session] created:", paymentSession?.id)
    console.log("[zarinpal-payment-session] created session amount:", paymentSession?.amount)

    return res.status(200).json({
      payment_session: paymentSession,
    })
  } catch (error: any) {
    console.error("[zarinpal-payment-session] MESSAGE:", error?.message)

    return res.status(500).json({
      message: "Zarinpal payment session failed",
    })
  }
}
