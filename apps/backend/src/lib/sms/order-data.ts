// ─── G50 — واکشی زمینهٔ سفارش برای پیامک (الگوی query.graph اثبات‌شده در پروژه) ─
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
import { pickTrackingCode } from "./normalize";

export interface OrderSmsContext {
  phone: string;
  rawParams: Record<string, unknown>;
  order: any;
}

/**
 * شمارهٔ موبایل + پارامترهای نام/شماره سفارش را از روی order می‌خواند.
 * هرگز throw نمی‌کند؛ در خطا → null.
 */
export async function fetchOrderSmsContext(
  container: any,
  orderId: string
): Promise<OrderSmsContext | null> {
  try {
    const query = container.resolve(ContainerRegistrationKeys.QUERY);
    const { data } = await query.graph({
      entity: "order",
      fields: [
        "id",
        "display_id",
        "metadata",
        "shipping_address.first_name",
        "shipping_address.last_name",
        "shipping_address.phone",
        "billing_address.first_name",
        "billing_address.last_name",
        "billing_address.phone",
      ],
      filters: { id: orderId },
    });
    const order = Array.isArray(data) ? (data[0] as any) : null;
    if (!order) return null;

    const sa = order.shipping_address || {};
    const ba = order.billing_address || {};
    const first = String(sa.first_name || ba.first_name || "");
    const last = String(sa.last_name || ba.last_name || "");
    const phone = String(sa.phone || ba.phone || "");

    return {
      phone,
      rawParams: {
        b_first_name: first,
        b_name: `${first} ${last}`.trim(),
        order_id: order.display_id || order.id,
      },
      order,
    };
  } catch (error: any) {
    console.warn("[G50-ORDER-CTX] fetch failed:", error?.message || error);
    return null;
  }
}

/** کد رهگیری از fulfillment/لیبل (پارامترهای دقیق ایونت آماده) */
export async function fetchFulfillmentTrackingCode(
  container: any,
  fulfillmentId: string
): Promise<string> {
  try {
    const query = container.resolve(ContainerRegistrationKeys.QUERY);
    const { data } = await query.graph({
      entity: "fulfillment",
      fields: ["id", "tracking_numbers", "tracking_links", "data"],
      filters: { id: fulfillmentId },
    });
    const fulfillment = Array.isArray(data) ? (data[0] as any) : null;
    if (!fulfillment) return "";
    const numbers = Array.isArray(fulfillment.tracking_numbers) ? fulfillment.tracking_numbers : [];
    const links = Array.isArray(fulfillment.tracking_links) ? fulfillment.tracking_links : [];
    return pickTrackingCode([
      numbers[0],
      fulfillment.data?.tracking_code,
      fulfillment.data?.tracking_number,
      links[0]?.tracking_number,
    ]);
  } catch (error: any) {
    console.warn("[G50-FULFILLMENT] tracking fetch failed:", error?.message || error);
    return "";
  }
}

/** ترتیب D3: کد UI ← metadata سفارش ← کد رهگیری fulfillment */
export async function resolveTrackingCode(
  container: any,
  order: any,
  fulfillmentId?: string
): Promise<string> {
  const fromOrder = pickTrackingCode([order?.metadata?.tracking_code]);
  if (fromOrder) return fromOrder;
  if (fulfillmentId) return fetchFulfillmentTrackingCode(container, fulfillmentId);
  return "";
}