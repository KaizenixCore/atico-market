/**
 * G50 — Diag-3 (read-only): وضعیت واقعی کرِد/پاسخ دو provider
 * ⚠️ هیچ پیامکی ارسال نمی‌کند: فقط endpoint اعتبار (credit) صدا زده می‌شود.
 * خروجی‌ها ماسک می‌شوند (کلید/پسورد/یوزرنیم چاپ نمی‌شود).
 */
import { loadSmsSettings } from "../lib/sms/settings"
import { buildIppanelHeaders, normalizeIppanelApiKey } from "../lib/sms/ippanel-auth"

export default async function g50Diag3() {
  const s = loadSmsSettings() as any
  const ip = s?.providers?.ippanel || {}
  const mp = s?.providers?.melipayamak || {}

  const guard = (t: string) => {
    let out = t
    for (const secret of [String(ip.apiKey || ""), String(mp.password || ""), String(mp.username || "")]) {
      if (secret && secret.length > 3) out = out.split(secret).join("***")
    }
    return out.slice(0, 240)
  }

  const key = normalizeIppanelApiKey(ip.apiKey)
  const base = String(ip.baseUrl || "https://edge.ippanel.com/v1").replace(/\/+$/, "")
  console.log(`[D3-CFG] ippanel keyLen=${String(ip.apiKey || "").length} normLen=${key.length} sender=${ip.senderNumber} base=${base}`)
  console.log(`[D3-CFG] melipayamak userLen=${String(mp.username || "").length} passLen=${String(mp.password || "").length} from=${mp.from}`)

  try {
    const r = await fetch(`${base}/api/payment/credit/mine`, { headers: buildIppanelHeaders(key) })
    const t = await r.text()
    console.log(`[D3-IP] http=${r.status} body=${guard(t)}`)
  } catch (e: any) {
    console.log(`[D3-IP] EXCEPTION ${e?.name}: ${e?.message}`)
  }

  try {
    const form = new URLSearchParams({ username: String(mp.username || ""), password: String(mp.password || "") })
    const r2 = await fetch("https://rest.payamak-panel.com/api/SendSMS/GetCredit", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    })
    const t2 = await r2.text()
    console.log(`[D3-MP] http=${r2.status} body=${guard(t2)}`)
  } catch (e: any) {
    console.log(`[D3-MP] EXCEPTION ${e?.name}: ${e?.message}`)
  }
}
