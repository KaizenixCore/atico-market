import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework";
import { dispatchSmsEvent } from "../lib/sms/send";
import { fetchOrderSmsContext } from "../lib/sms/order-data";

/**
 * G50 — order.placed → order_placed (پیامک «ثبت سفارش»)
 * 🤝 قاعدهٔ مرگ‌و‌زندگی: هرگز throw نمی‌کند (event bus با throw دوباره اجرا
 * می‌کند و خطر طوفان پیامک دارد). ارسال fire-and-forget و خارج از مسیر بحرانی.
 */
export default async function smsOrderPlacedHandler({
  event: { data },
  container,
}: SubscriberArgs<{ id: string }>) {
  try {
    const orderId = data?.id;
    if (!orderId) return;

    const context = await fetchOrderSmsContext(container, orderId);
    if (!context || !context.phone) return;

    void dispatchSmsEvent(
      { eventKey: "order_placed", to: context.phone, orderId, params: context.rawParams },
      container
    ).catch(() => {});
  } catch (error: any) {
    console.warn("[G50] order_placed handler error:", error?.message || error);
  }
}

export const config: SubscriberConfig = {
  event: ["order.placed"],
};