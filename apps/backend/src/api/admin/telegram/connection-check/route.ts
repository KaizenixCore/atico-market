import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { MODULES_MODULE } from "../../../../modules/modules";

/**
 * POST /admin/telegram/connection-check
 * تست اتصال (force، بدون کش) و بازگشت پیام فارسی دقیق + diagnostic (بدون secret).
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(MODULES_MODULE);
  try {
    const st = await service.getTelegramStatus(true);

    let message: string;
    if (st.connected) {
      message = `متصل — ربات: ${st.detail.replace("اتصال برقرار است (", "").replace(")", "")}`;
    } else if (st.lastError?.includes("RELAY_SECRET") || st.lastError?.includes("احراز هویت رله")) {
      message = "احراز هویت رله ناموفق: RELAY_SECRET پنل با Worker یکی نیست";
    } else if (st.lastError?.includes("RELAY_MISCONFIGURED")) {
      message = "RELAY_SECRET روی Worker تعریف نشده";
    } else if (st.lastError?.includes("INVALID_TELEGRAM_PATH") || st.diagnostic?.includes("404")) {
      message = "مسیر رله نامعتبر — نسخهٔ Worker را بررسی کنید";
    } else if (st.diagnostic?.includes("502") || st.lastError?.includes("TELEGRAM_UPSTREAM")) {
      message = "رله به تلگرام دسترسی ندارد";
    } else if (st.lastError?.includes("توکن ربات نامعتبر")) {
      message = "توکن ربات نامعتبر است";
    } else {
      message = st.lastError || st.detail || "خطای ناشناخته";
    }

    res.json({
      ok: st.connected,
      connected: st.connected,
      message,
      diagnostic: st.diagnostic,
      username: st.connected ? st.detail : null,
    });
  } catch (err: any) {
    res.status(500).json({ ok: false, message: String(err?.message || "خطای تست اتصال") });
  }
}