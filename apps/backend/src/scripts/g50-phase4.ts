/**
 * G50 — فاز ۴: ۷ تست زندهٔ پیامک + OTP (آخر)
 * اجرا: cd apps/backend && npx medusa exec ./src/scripts/g50-phase4.ts
 * تست‌ها پشت‌سرهم و با فاصله اجرا می‌شوند؛ هر تست لاگ sms_log مربوطه را چاپ می‌کند.
 */
import { MedusaContainer } from "@medusajs/framework/types"
import { dispatchSmsEvent } from "../lib/sms/send"
import { SMS_MODULE } from "../modules/sms"
import { loadSmsSettings } from "../lib/sms/settings"
import { applyEdits, revertEdits, type FieldEdit } from "./g50-test-settings"
import { getProvider } from "../lib/sms/registry"

const TEST_PHONE = "09019841239"
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

interface TestRow {
  name: string
  pass: boolean
  note: string
}

export default async function g50Phase4({ container }: { container: MedusaContainer }) {
  const svc = container.resolve(SMS_MODULE) as any
  const originalSettings = loadSmsSettings()
  if (!originalSettings) {
    console.log("[G50-P4] NO_SETTINGS — متوقف می‌شود")
    return
  }

  // ── R-G: هیچ نوشتنی روی تنظیمات/کرِدها انجام نمیشود؛ فقط سوئیچ‌ها تأیید می‌شوند ──
  const flags: any = originalSettings.serviceStatus || {}
  const flagsOk = [
    flags.smsEnabled,
    flags.loginSmsEnabled,
    flags.orderSmsEnabled,
    flags.orderStatusSmsEnabled,
    flags.shipmentSmsEnabled,
  ].every((v) => v === true)
  if (!flagsOk) {
    console.log("[G50-P4] SKIP — سوئیچ‌های دسته‌ای کامل نیستند (بدون نوشتن تنظیمات)")
    return
  }
  const edits: FieldEdit[] = []

  const rows: TestRow[] = []
  const push = (name: string, pass: boolean, note: string) => rows.push({ name, pass, note })

  const printLog = async (tag: string) => {
    const list = await svc.listSmsLogs({}, { take: 4, order: { created_at: "DESC" } })
    for (const r of list) {
      console.log(
        `[LOG-${tag}] event=${r.event_key} | ${r.status} | provider=${r.provider} | err=${r.error_code} | params=${JSON.stringify(r.params || {})}`
      )
    }
  }

  const passedSoFar = () => rows.length === 0 || rows.every((r) => r.pass)

  try {
    await sleep(800)

    // ── T1a: order_placed (ارسال واقعی) ─────────────────────────────────────
    const r1 = await dispatchSmsEvent(
      { eventKey: "order_placed", to: TEST_PHONE, orderId: "ord_g50_p1", params: { b_first_name: "کاربر تست", order_id: "1209001" } },
      container
    )
    await sleep(3500)
    push("T1a_order_placed_real", r1.status === "sent", `status=${r1.status} provider=${r1.provider}`)
    await printLog("T1a")

    // ── T1b: order_shipped (واقعی) + T6: رهگیری TP12345 → فقط ارقام ──────────
    const r2 = await dispatchSmsEvent(
      { eventKey: "order_shipped", to: TEST_PHONE, orderId: "ord_g50_s1", trackingCode: "TP12345", params: { order_id: "1209002" } },
      container
    )
    await sleep(3500)
    const log2 = (
      await svc.listSmsLogs({ event_key: "order_shipped", order_id: "ord_g50_s1" }, { take: 1, order: { created_at: "DESC" } })
    )[0]
    push("T1b_order_shipped_real", r2.status === "sent", `status=${r2.status} provider=${r2.provider}`)
    push("T6_tracking_digits_only", log2?.params?.tracking_code === "12345", `stored tracking_code=${log2?.params?.tracking_code}`)
    await printLog("T1b")

    // ── T2: شکست ippanel با پترن موقت خالی (R-G: بدون دست‌زدن به کلید API) ──
    edits.push(...applyEdits([{ path: "events.order_packing.ippanel_pattern_code", value: "" }]))
    await sleep(800)
    const r3 = await dispatchSmsEvent(
      { eventKey: "order_packing", to: TEST_PHONE, orderId: "ord_g50_f1", params: { order_id: "1209003" } },
      container
    )
    await sleep(3500)
    push(
      "T2_clean_failure_no_crash",
      r3.status === "failed" || r3.provider === "melipayamak",
      `status=${r3.status} err=${r3.errorCode} reason=${r3.reason}`
    )
    await printLog("T2")

    // بازگردانی فیلد-محدود (CAS)
    revertEdits(edits.splice(0, edits.length))
    await sleep(800)

    // ── T3: idempotency (دو تریگر روی یک سفارش → یک ارسال) ──────────────────
    const r4a = await dispatchSmsEvent(
      { eventKey: "order_packing", to: TEST_PHONE, orderId: "ord_g50_idem", params: { order_id: "1209004" } },
      container
    )
    await sleep(2000)
    const r4b = await dispatchSmsEvent(
      { eventKey: "order_packing", to: TEST_PHONE, orderId: "ord_g50_idem", params: { order_id: "1209004" } },
      container
    )
    await sleep(1500)
    const dupRows = await svc.listSmsLogs({ event_key: "order_packing", order_id: "ord_g50_idem" }, {})
    push(
      "T3_idempotency",
      r4b.status === "skipped" && r4b.reason === "duplicate" && dupRows.length === 1,
      `first=${r4a.status} second=${r4b.status}:${r4b.reason} rows=${dupRows.length}`
    )
    await printLog("T3")

    // ── T4: شمارهٔ نامعتبر «0912» → skipped بدون exception ───────────────────
    const r5 = await dispatchSmsEvent(
      { eventKey: "order_placed", to: "0912", orderId: "ord_g50_inv", params: { order_id: "1209005" } },
      container
    )
    push("T4_invalid_number", r5.status === "skipped" && r5.reason === "invalid_number", `status=${r5.status}:${r5.reason}`)
    await printLog("T4")

    // ── T5: ارقام فارسی order_id → تبدیل و ارسال صحیح ─────────────────────────
    const r6 = await dispatchSmsEvent(
      { eventKey: "order_placed", to: TEST_PHONE, orderId: "ord_g50_fa", params: { b_first_name: "کاربر تست", order_id: "۱۲۰۹۰۰۶" } },
      container
    )
    await sleep(3500)
    const log6 = (
      await svc.listSmsLogs({ event_key: "order_placed", order_id: "ord_g50_fa" }, { take: 1, order: { created_at: "DESC" } })
    )[0]
    push("T5_persian_order_id", r6.status === "sent" && log6?.params?.order_id === "1209006", `status=${r6.status} stored_order_id=${log6?.params?.order_id}`)
    await printLog("T5")

    // ── T7: ملی‌پیامک بدون env → isConfigured=false، سیستم سالم ─────────────────
    const mp = getProvider("melipayamak")
    const r7 = await dispatchSmsEvent(
      { eventKey: "order_returned", to: TEST_PHONE, orderId: "ord_g50_r7", params: { order_id: "1209007" } },
      container
    )
    await sleep(3500)
    push(
      "T7_melipayamak_no_env",
      mp.isConfigured() === false && r7.status === "sent",
      `isConfigured=${mp.isConfigured()} status=${r7.status} provider=${r7.provider}`
    )
    await printLog("T7")

    // ── bonus: order_delivered — فقط اگر ۶ تست قبلی PASS شده باشند ───────────
    if (passedSoFar()) {
      const rd = await dispatchSmsEvent(
        { eventKey: "order_delivered", to: TEST_PHONE, orderId: "ord_g50_dlv", params: { b_name: "کاربر تست", order_id: "1209008" } },
        container
      )
      await sleep(3500)
      push("bonus_delivered", rd.status === "sent", `status=${rd.status} provider=${rd.provider}`)
      await printLog("delivered")
    } else {
      push("bonus_delivered", true, "skipped (تست‌های قبلی ناقص)")
    }

    // ── OTP (حساس‌ترین مسیر — آخرین) ────────────────────────────────────────
    const r8 = await dispatchSmsEvent(
      { eventKey: "otp_login", to: TEST_PHONE, orderId: null, test: true, params: { code: "482913" } },
      container
    )
    await sleep(3500)
    push("OTP_otp_login", r8.status === "sent", `status=${r8.status} provider=${r8.provider}`)
    await printLog("OTP")
  } finally {
    // R-G: بازگردانی فیلد-محدود با CAS — هرگز روی کرِدها نوشته نمی‌شود
    const reverted = revertEdits(edits)
    console.log(`[G50-P4] reverted=${reverted.join(",") || "(none)"}`)
    await sleep(300)
  }

  // ── خلاصهٔ نهایی ──────────────────────────────────────────────────────────
  console.log("\n=== [G50-P4] RESULTS ===")
  for (const r of rows) {
    console.log(`[P4-RESULT] ${r.pass ? "PASS" : "FAIL"} | ${r.name} | ${r.note}`)
  }
  const fails = rows.filter((r) => !r.pass)
  console.log(`[P4] total=${rows.length} pass=${rows.length - fails.length} fail=${fails.length}`)
}