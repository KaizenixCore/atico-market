import { createHmac } from "node:crypto"
import { AsyncLocalStorage } from "node:async_hooks"

/**
 * PROD-HOTFIX-1/B3 — single source of truth for the restart-survivable
 * Zarinpal authority→cart mapping persisted in the payment_session `data`
 * column. Imported by BOTH the writer (payment-session +
 * /store/payment/zarinpal) and the reader (verify) so the shape can never
 * drift between them.
 *
 * Semantics (the known 10x rial/toman split is encoded here and only here):
 *   - gateway_amount : the value sent to / received from the Zarinpal gateway
 *                      (Toman when currency is IRT). THIS is what verify sends
 *                      back to the gateway for the verify.json call.
 *   - amount_rial    : the Medusa stored value (Rial). Used ONLY for order
 *                      totals / display, never for the gateway verify call.
 *   - authority      : written later, once the gateway returns it.
 */
export interface ZarinpalPersist {
  cart_id: string
  gateway_amount: number
  amount_rial: number
  authority?: string
}

export const ZARINPAL_PERSIST_KEY = "zarinpal_persist"

/** Merge a partial persist into existing session data without clobbering the
 * provider fields (forced_provider_id, etc.). */
export function mergeZarinpalPersist(
  existingData: Record<string, any> | null | undefined,
  patch: ZarinpalPersist
): Record<string, any> {
  const base = existingData && typeof existingData === "object" ? { ...existingData } : {}
  const prev = (base[ZARINPAL_PERSIST_KEY] as ZarinpalPersist | undefined) || {}
  return {
    ...base,
    [ZARINPAL_PERSIST_KEY]: { ...prev, ...patch },
  }
}
// Only the server-side callback enters this context after gateway verification.
export const verifiedPaymentSession = new AsyncLocalStorage<string>()

export function paymentBinding(sessionId: string, record: ZarinpalPersist): string {
  const key = process.env.JWT_SECRET
  if (!key || key.length < 32) throw new Error("Missing payment binding secret")
  return createHmac("sha256", key).update(JSON.stringify([
    "atico/zarinpal/v1", sessionId, record.authority, record.cart_id,
    Number(record.gateway_amount), Number(record.amount_rial)
  ])).digest("hex")
}
