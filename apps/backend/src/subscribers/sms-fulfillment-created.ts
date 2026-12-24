import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
import { dispatchSmsEvent } from "../lib/sms/send";
import { fetchOrderSmsContext, resolveTrackingCode } from "../lib/sms/order-data";

/**
 * G50 — fulfillment.created → order_shipped (فقط در صورت موجود بودن کد رهگیری؛
 * در غیر این صورت لایهٔ ارسال skip('empty_tracking_code') لاگ می‌کند).
 * هرگز throw نمی‌کند (ضد طوفان پیامک).
 */
export default async function smsFulfillmentCreatedHandler({
  event: { data },
  container,
}: SubscriberArgs<{ id: string }>) {
  try {
    const fulfillmentId = data?.id;
    if (!fulfillmentId) return;

    // پیدا کردن سفارش مرتبط از طریق رابطهٔ fulfillments
    const query = container.resolve(ContainerRegistrationKeys.QUERY);
    const { data: orders } = await query.graph({
      entity: "order",
      fields: ["id"],
      filters: { fulfillments: { id: fulfillmentId } } as any,
    });
    const orderRow = Array.isArray(orders) ? (orders[0] as any) : null;
    if (!orderRow?.id) return;

    const context = await fetchOrderSmsContext(container, orderRow.id);
    if (!context || !context.phone) return;

    // D3: metadata سفارش ← کد رهگیری fulfillment
    const tracking = await resolveTrackingCode(container, context.order, fulfillmentId);

    void dispatchSmsEvent(
      {
        eventKey: "order_shipped",
        to: context.phone,
        orderId: orderRow.id,
        trackingCode: tracking || null,
        params: context.rawParams,
      },
      container
    ).catch(() => {});
  } catch (error: any) {
    console.warn("[G50] order_shipped handler error:", error?.message || error);
  }
}

export const config: SubscriberConfig = {
  event: ["fulfillment.created"],
};