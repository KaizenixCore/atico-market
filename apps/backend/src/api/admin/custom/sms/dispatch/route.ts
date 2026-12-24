import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { dispatchSmsEvent } from "../../../../../lib/sms/send";
import { fetchOrderSmsContext } from "../../../../../lib/sms/order-data";
import { pickTrackingCode } from "../../../../../lib/sms/normalize";

/**
 * G50 — POST /admin/custom/sms/dispatch
 * body: { order_id, event_key, tracking_code? }
 * وضعیت سفارش را تغییر نمی‌دهد؛ فقط پیامک رویداد را dispatch می‌کند.
 * همیشه HTTP 200 برمی‌گرداند (حتی در شکست کامل).
 */
export async function POST(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  try {
    const body = (req.body || {}) as Record<string, any>;
    const orderId = typeof body.order_id === "string" ? body.order_id.trim() : "";
    const eventKey = typeof body.event_key === "string" ? body.event_key : "";

    if (!orderId || !eventKey) {
      res.status(200).json({ status: "skipped", reason: "missing_order_id_or_event" });
      return;
    }

    const ctx = await fetchOrderSmsContext((req as any).scope, orderId);
    if (!ctx) {
      res.status(200).json({ status: "skipped", reason: "order_not_found" });
      return;
    }

    // D3: کد UI ← metadata سفارش
    const tracking = pickTrackingCode([body.tracking_code, ctx.order?.metadata?.tracking_code]);

    const result = await dispatchSmsEvent(
      {
        eventKey,
        to: ctx.phone,
        orderId,
        trackingCode: tracking || null,
        params: ctx.rawParams,
      },
      (req as any).scope
    );

    res.status(200).json({
      status: result.status,
      reason: result.reason,
      provider: result.provider,
      errorCode: result.errorCode,
      errorMessage: result.errorMessage,
    });
  } catch (error: any) {
    // هیچ‌وقت 500 — همیشه 200 + وضعیت
    res.status(200).json({
      status: "failed",
      reason: "unexpected_error",
      errorMessage: error?.message || "خطای غیرمنتظره",
    });
  }
}