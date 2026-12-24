import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework";
import { dispatchSmsEvent } from "../lib/sms/send";
import { fetchOrderSmsContext } from "../lib/sms/order-data";

/**
 * G50 — order.completed → order_delivered
 *
 * مپینگ قفل‌شده: «completed → order_delivered» در جدول تأییدشده ❌ خاموش است.
 * این subscriber آماده می‌ماند (کد کامل) اما با TRIGGER_ENABLED=false اجرا نمی‌شود.
 * اگر روزی روشن شد، unique index (event_key, order_id) از ارسال دوباره جلوگیری
 * می‌کند (هیچ ارسال تکراری اتفاق نمی‌افتد).
 */
const TRIGGER_ENABLED = false;

export default async function smsOrderCompletedHandler({
  event: { data },
  container,
}: SubscriberArgs<{ id: string }>) {
  try {
    if (!TRIGGER_ENABLED) return;

    const orderId = data?.id;
    if (!orderId) return;

    const context = await fetchOrderSmsContext(container, orderId);
    if (!context || !context.phone) return;

    void dispatchSmsEvent(
      { eventKey: "order_delivered", to: context.phone, orderId, params: context.rawParams },
      container
    ).catch(() => {});
  } catch (error: any) {
    console.warn("[G50] order_delivered handler error:", error?.message || error);
  }
}

export const config: SubscriberConfig = {
  event: ["order.completed"],
};