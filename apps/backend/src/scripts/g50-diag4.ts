/**
 * G50 — Diag-4 (read-only از منظر production code): تأیید شاخهٔ duplicate مستقل از provider
 * یک ردیف با status='sent' درج می‌شود، سپس همان (event_key, order_id) دوباره dispatch می‌شود.
 * انتظار: skipped:duplicate و بدون هیچ ردیف جدید و بدون هیچ ارسال واقعی.
 */
import { MedusaContainer } from "@medusajs/framework/types"
import { dispatchSmsEvent } from "../lib/sms/send"
import { SMS_MODULE } from "../modules/sms"
import { loadSmsSettings } from "../lib/sms/settings"

const TEST_PHONE = "09019841239"
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

export default async function g50Diag4({ container }: { container: MedusaContainer }) {
  const svc = container.resolve(SMS_MODULE) as any
  const original = loadSmsSettings()
  if (!original) {
    console.log("[D4] NO_SETTINGS")
    return
  }
  const flags = original.serviceStatus || {}
  const flagsOk =
    flags.smsEnabled === true &&
    flags.loginSmsEnabled === true &&
    flags.orderSmsEnabled === true &&
    flags.orderStatusSmsEnabled === true &&
    flags.shipmentSmsEnabled === true
  if (!flagsOk) {
    console.log(`[D4] SKIP — سوئیچ‌های دسته‌ای کامل نیستند (بدون هیچ نوشتنی روی تنظیمات)`)
    return
  }
  console.log("[D4] flags ok — بدون نوشتن تنظیمات اجرا می‌شود")

  {
    const pre = await svc.createSmsLogs({
      event_key: "order_returned",
      to: TEST_PHONE,
      provider: "ippanel",
      pattern_code: "xum9jz3ms7z9qmx",
      params: { order_id: "1209120" },
      status: "sent",
      order_id: "ord_g50r_dupsent",
    })
    const preId = (Array.isArray(pre) ? pre[0] : pre)?.id

    const res = await dispatchSmsEvent(
      { eventKey: "order_returned", to: TEST_PHONE, orderId: "ord_g50r_dupsent", params: { order_id: "1209120" } },
      container
    )
    await sleep(1200)

    const list = await svc.listSmsLogs({ order_id: "ord_g50r_dupsent" }, { take: 5 })
    let newRows = 0
    for (const r of list) if (r.id !== preId) newRows += 1

    console.log(
      `[D4-DUP] status=${res.status} reason=${res.reason} rows=${list.length} newRows=${newRows} sameId=${list[0]?.id === preId} rowStatus=${list[0]?.status}`
    )
  }
}
