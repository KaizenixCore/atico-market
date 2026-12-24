import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import {
  softDeleteProductDocument,
  syncProductToKb,
} from "../lib/kb/product-sync"

/**
 * K2 — همگام‌سازی خودکار محصولات Medusa با `kb_document`.
 *
 * جریان برای هر رویداد:
 *   1) شناسهٔ محصول از payload رویداد خوانده می‌شود.
 *   2) محصول از Modules.PRODUCT خوانده و سند آن ساخته می‌شود
 *      (`buildProductDoc` — تابع خالص، بدون AI).
 *   3) اگر `content_hash` سند موجود با هش جدید برابر بود → no-op
 *      (هیچ نوشتنی در DB انجام نمی‌شود).
 *   4) وگرنه upsert: سند به‌روزرسانی یا ساخته می‌شود.
 *
 * رویدادها:
 *   - product.created / product.updated → ساخت یا به‌روزرسانی سند
 *   - product.deleted                  → soft-delete سند (حذف نرم)
 *   - product.restored                 → ساخت دوبارهٔ سند
 *
 * نکته: subscriber موجود `product-updated.ts` دست‌نخورده باقی مانده است؛
 * این subscriber جدید و مستقل است.
 *
 * این subscriber هرگز نباید خطایUnhandled بدهد (چون خطای subscriber می‌تواند
 * جریان اصلی Medusa را متوقف کند) — پس خطاها لاگ می‌شوند و swallow می‌گردند.
 */
export default async function kbProductSyncHandler({
  event,
  container,
}: SubscriberArgs<{ id: string }>) {
  const productId = event?.data?.id

  if (!productId) {
    console.warn(`[kb-product-sync] ${event?.name}: missing product id — skipped`)
    return
  }

  try {
    if (event.name === "product.deleted") {
      // «deleted» در Medusa یعنی soft-delete — سند دانش هم soft-delete می‌شود.
      const result = await softDeleteProductDocument(container, productId)
      console.log(
        `[kb-product-sync] ${event.name} product_id=${productId} → ${result.action}${
          result.reason ? ` (${result.reason})` : ""
        }`
      )
      return
    }

    // created / updated / restored → ساخت یا به‌روزرسانی سند.
    const result = await syncProductToKb(container, productId)
    console.log(
      `[kb-product-sync] ${event.name} product_id=${productId} → ${result.action}${
        result.reason ? ` (${result.reason})` : ""
      }`
    )
  } catch (err: any) {
    // Non-fatal: شکست همگام‌سازی دانش نباید جریان اصلی Medusa را متوقف کند.
    console.warn(
      `[kb-product-sync] ${event?.name} failed for ${productId}:`,
      err?.message || err
    )
  }
}

export const config: SubscriberConfig = {
  event: [
    "product.created",
    "product.updated",
    "product.deleted",
    "product.restored",
  ],
}
