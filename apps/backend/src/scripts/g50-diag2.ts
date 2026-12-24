import { MedusaContainer } from "@medusajs/framework/types"
import { SMS_MODULE } from "../modules/sms"

/**
 * G50 — Diag-2: شکل واقعی خطای collision در INSERT دوم (idempotency)
 */
export default async function g50Diag2({ container }: { container: MedusaContainer }) {
  const svc = container.resolve(SMS_MODULE) as any
  const key = `ord_diag_${Date.now()}`
  try {
    const a = await svc.createSmsLogs({
      event_key: "order_packing",
      to: "09019841239",
      provider: null,
      pattern_code: null,
      params: {},
      status: "queued",
      order_id: key,
    })
    const firstId = Array.isArray(a) ? a[0]?.id : a?.id
    console.log("[DIAG2] first insert ok id=", firstId)
    try {
      await svc.createSmsLogs({
        event_key: "order_packing",
        to: "09019841239",
        provider: null,
        pattern_code: null,
        params: {},
        status: "queued",
        order_id: key,
      })
      console.log("[DIAG2] second insert OK (constraint NOT enforced!)")
    } catch (e: any) {
      console.log(
        "[DIAG2] second insert error shape:",
        JSON.stringify({
          code: e?.code,
          name: e?.name,
          isDuplicate: /duplicate key|unique/i.test(e?.message || ""),
          message: (e?.message || "").slice(0, 200),
        })
      )
    }
  } catch (e: any) {
    console.log("[DIAG2] first insert error:", JSON.stringify({ code: e?.code, message: (e?.message || "").slice(0, 200) }))
  }
}