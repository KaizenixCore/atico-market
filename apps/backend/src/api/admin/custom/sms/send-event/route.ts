import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { dispatchSmsEvent } from "../../../../../lib/sms/send";
import type { SmsDispatchResult } from "../../../../../lib/sms/types";

/**
 * G50 — POST /admin/custom/sms/send-event
 * ارسال تستی/دستی یک رویداد از پنل ادمین.
 * همیشه HTTP 200 برمی‌گرداند (حتی در شکست) + { status, reason }.
 */
function buildMessage(result: SmsDispatchResult): string {
  if (result.status === "sent") {
    return result.provider === "melipayamak"
      ? "پیامک از طریق ملی‌پیامک (پشتیبان) ارسال شد."
      : "پیامک با موفقیت ارسال شد.";
  }
  if (result.status === "skipped") {
    const map: Record<string, string> = {
      duplicate: "این پیامک قبلاً برای این سفارش ارسال شده است (جلوگیری از ارسال تکراری).",
      invalid_number: "شماره موبایل نامعتبر است.",
      empty_tracking_code: "کد رهگیری خالی است، پیامک ارسال نشد.",
      sms_disabled: "سامانه پیامک غیرفعال است.",
      event_disabled: "این رویداد غیرفعال است.",
      category_disabled: "دستهٔ این رویداد در وضعیت سرویس غیرفعال است.",
      unknown_event: "رویداد ناشناخته است.",
      no_settings: "تنظیمات پیامک یافت نشد.",
      missing_event_key: "رویداد انتخاب نشده است.",
    };
    return map[result.reason || ""] || "ارسال انجام نشد.";
  }
  return result.errorMessage ? `ارسال ناموفق: ${result.errorMessage}` : "ارسال پیامک ناموفق بود.";
}

export async function POST(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  try {
    const body = (req.body || {}) as Record<string, any>;
    const eventKey = typeof body.event_key === "string" ? body.event_key : "";

    if (!eventKey) {
      res.status(200).json({ success: false, status: "skipped", reason: "missing_event_key", message: buildMessage({ status: "skipped", reason: "missing_event_key" }) });
      return;
    }

    const result = await dispatchSmsEvent(
      {
        eventKey,
        to: String(body.phone || ""),
        // V1: تست‌ها همیشه order_id = null تا idempotency سوخت نشود
        orderId: null,
        trackingCode: body.tracking_code ?? null,
        test: true,
        params: (body.params && typeof body.params === "object" ? body.params : {}) as Record<string, any>,
      },
      (req as any).scope
    );

    res.status(200).json({ success: result.status === "sent", ...result, message: buildMessage(result) });
  } catch {
    res.status(200).json({ success: false, status: "failed", reason: "unexpected_error", message: "خطای غیرمنتظره در ارسال پیامک." });
  }
}
