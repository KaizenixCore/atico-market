/**
 * G50 — تست مجدد (v2) — مطابق R-G
 * اجرا: cd apps/backend && npx medusa exec ./src/scripts/g50-retest.ts
 *
 * ⛔ هیچگاه روی کرِدها نوشته نمی‌شود (ippanel.apiKey/senderNumber، melipayamak.*).
 *    تغییرها فقط فیلد-محدود و بازگردانی با CAS است (g50-test-settings.ts).
 * پوشش: تست ۱ (order_placed) · تست ۵ (ارقام فارسی) · تست ۳ (idempotency) ·
 *       B3 (reuse ردیف queued) · تست ۲ب (ملی‌پیامک به‌عنوان اصلی) ·
 *       R-C (تجمیع error_code یا fallback واقعی با شکست ippanel)
 */
import { MedusaContainer } from "@medusajs/framework/types"
import { dispatchSmsEvent } from "../lib/sms/send"
import { SMS_MODULE } from "../modules/sms"
import { loadSmsSettings } from "../lib/sms/settings"
import { applyEdits, revertEdits, type FieldEdit } from "./g50-test-settings"

const TEST_PHONE = "09019841239"
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

interface Row {
  name: string
  pass: boolean
  note: string
}

export default async function g50Retest({ container }: { container: MedusaContainer }) {
  const svc = container.resolve(SMS_MODULE) as any
  const original = loadSmsSettings()
  if (!original) {
    console.log("[G50-RT] NO_SETTINGS")
    return
  }

  const flags: any = original.serviceStatus || {}
  const flagsOk = [
    flags.smsEnabled,
    flags.loginSmsEnabled,
    flags.orderSmsEnabled,
    flags.orderStatusSmsEnabled,
    flags.shipmentSmsEnabled,
  ].every((v) => v === true)
  if (!flagsOk) {
    console.log("[G50-RT] SKIP — سوئیچ‌های دسته‌ای کامل نیستند (بدون هیچ نوشتنی روی تنظیمات)")
    return
  }

  const rows: Row[] = []
  const push = (name: string, pass: boolean, note: string) => rows.push({ name, pass, note })
  const edits: FieldEdit[] = []

  const logRows = async (tag: string, selector: any) => {
    const list = await svc.listSmsLogs(selector, { take: 3, order: { created_at: "DESC" } })
    for (const r of list) {
      console.log(
        `[RT-LOG-${tag}] id=${r.id} | ${r.event_key} | ${r.status} | provider=${r.provider} | err=${r.error_code} | oid=${r.order_id} | params=${JSON.stringify(r.params || {})}`
      )
    }
    return list
  }

  try {
    // ── تست ۱: order_placed (ارسال واقعی) ────────────────────────────────────
    const r1 = await dispatchSmsEvent(
      { eventKey: "order_placed", to: TEST_PHONE, orderId: "ord_g50r_p1", params: { b_first_name: "کاربر تست", order_id: "1209110" } },
      container
    )
    await sleep(3500)
    push("T1_order_placed_real", r1.status === "sent", `status=${r1.status} provider=${r1.provider} err=${r1.errorCode || "-"}`)
    await logRows("T1", { order_id: "ord_g50r_p1" })

    // ── تست ۵: ارقام فارسی در order_id ───────────────────────────────────────
    const r5 = await dispatchSmsEvent(
      { eventKey: "order_placed", to: TEST_PHONE, orderId: "ord_g50r_fa", params: { b_first_name: "کاربر تست", order_id: "۱۲۰۹۱۱۲" } },
      container
    )
    await sleep(3500)
    const l5 = (await logRows("T5", { order_id: "ord_g50r_fa" }))[0]
    push(
      "T5_persian_order_id",
      r5.status === "sent" && l5?.params?.order_id === "1209112",
      `status=${r5.status} stored=${l5?.params?.order_id}`
    )
    // ── تست ۳: idempotency (دو تریگر روی یک سفارش) ───────────────────────────
    const r3a = await dispatchSmsEvent(
      { eventKey: "order_packing", to: TEST_PHONE, orderId: "ord_g50r_idem", params: { order_id: "1209111" } },
      container
    )
    await sleep(2000)
    const r3b = await dispatchSmsEvent(
      { eventKey: "order_packing", to: TEST_PHONE, orderId: "ord_g50r_idem", params: { order_id: "1209111" } },
      container
    )
    await sleep(1500)
    const dup = await logRows("T3", { order_id: "ord_g50r_idem" })
    push(
      "T3_idempotency",
      r3b.status === "skipped" && r3b.reason === "duplicate" && dup.length === 1,
      `first=${r3a.status} second=${r3b.status}:${r3b.reason} rows=${dup.length}`
    )

    // ── B3: ردیف گیرکرده در queued باید reuse شود ────────────────────────────
    const pre = await svc.createSmsLogs({
      event_key: "order_customizing",
      to: TEST_PHONE,
      provider: null,
      pattern_code: "38911awog151nfr",
      params: { order_id: "1209113" },
      status: "queued",
      order_id: "ord_g50r_b3",
    })
    const preId = (Array.isArray(pre) ? pre[0] : pre)?.id
    const rb3 = await dispatchSmsEvent(
      { eventKey: "order_customizing", to: TEST_PHONE, orderId: "ord_g50r_b3", params: { order_id: "1209113" } },
      container
    )
    await sleep(3500)
    const b3rows = await logRows("B3", { order_id: "ord_g50r_b3" })
    push(
      "B3_queued_reuse_and_send",
      rb3.status === "sent" && b3rows.length === 1 && b3rows[0]?.id === preId,
      `status=${rb3.status} rows=${b3rows.length} sameId=${b3rows[0]?.id === preId}`
    )

    // ── تست ۲ب: ملی‌پیامک به‌عنوان اصلی (بدون دست‌زدن به کرِدها) ─────────────
    edits.push(...applyEdits([{ path: "activeProvider", value: "melipayamak" }]))
    await sleep(800)
    const rFb = await dispatchSmsEvent(
      { eventKey: "order_confirmed", to: TEST_PHONE, orderId: "ord_g50r_fb", params: { order_id: "1209115" } },
      container
    )
    await sleep(4000)
    const fbRows = await logRows("T2b", { order_id: "ord_g50r_fb" })
    push(
      "T2b_melipayamak_primary",
      rFb.status === "sent" && rFb.provider === "melipayamak",
      `status=${rFb.status} provider=${rFb.provider} err=${rFb.errorCode || "-"} log_provider=${fbRows[0]?.provider}`
    )
    const rev1 = revertEdits(edits.splice(0, edits.length))
    console.log(`[G50-RT] reverted(activeProvider)=${rev1.join(",") || "(none)"}`)
    await sleep(500)

    // ── R-C: شکست ippanel (پترن موقت خالی) → تجمیع خطا یا fallback واقعی ─────
    edits.push(
      ...applyEdits([
        { path: "activeProvider", value: "ippanel" },
        { path: "events.order_confirmed.ippanel_pattern_code", value: "" },
      ])
    )
    await sleep(800)
    const rAgg = await dispatchSmsEvent(
      { eventKey: "order_confirmed", to: TEST_PHONE, orderId: "ord_g50r_agg", params: { order_id: "1209114" } },
      container
    )
    await sleep(4000)
    const aggRows = await logRows("RC", { order_id: "ord_g50r_agg" })
    const aggErr = String(aggRows[0]?.error_code || "")
    const aggOk = rAgg.status === "failed" ? aggErr.includes("|") : rAgg.provider === "melipayamak"
    push("RC_agg_or_real_fallback", aggOk, `status=${rAgg.status} provider=${rAgg.provider} error_code=${aggErr}`)
  } catch (error: any) {
    console.log("[G50-RT] unexpected:", error?.message || error)
  } finally {
    const reverted = revertEdits(edits)
    console.log(`[G50-RT] reverted=${reverted.join(",") || "(none)"}`)
    await sleep(300)
  }

  console.log("\n=== [G50-RT] RESULTS ===")
  for (const r of rows) console.log(`[RT-RESULT] ${r.pass ? "PASS" : "FAIL"} | ${r.name} | ${r.note}`)
  const fails = rows.filter((r) => !r.pass)
  console.log(`[G50-RT] total=${rows.length} pass=${rows.length - fails.length} fail=${fails.length}`)
}
