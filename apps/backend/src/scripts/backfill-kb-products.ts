import { MedusaContainer } from "@medusajs/framework/types"
import { Modules } from "@medusajs/framework/utils"
import { KB_MODULE } from "../modules/kb"
import {
  softDeleteProductDocument,
  syncProductToKb,
} from "../lib/kb/product-sync"

/**
 * K2 — اسکریپت backfill یک‌باره برای همگام‌سازی محصولات موجود.
 *
 * اجرا:
 *   npx medusa exec ./src/scripts/backfill-kb-products.ts
 *
 * چرا یک‌باره و idempotent؟
 *   - هر محصول از طریق همان `syncProductToKb` که subscriber استفاده می‌کند
 *     sync می‌شود، پس اگر hash محتوا عوض نشده باشد، سند اصلاً نوشته
 *     نمی‌شود (action = "unchanged").
 *   - اجرای دوم باید ۰ تغییر بدهد — این «اثبات dedupe» است.
 *
 * این اسکریپت فقط از ماژول‌های Medusa استفاده می‌کند:
 *   - محصول‌ها از Modules.PRODUCT
 *   - قیمت از pricing module
 *   - نوشتن از kb module
 * هیچ SQL خام، هیچ route، هیچ cron و هیچ AI در این مسیر نیست.
 */
export default async function backfillKbProducts({
  container,
}: {
  container: MedusaContainer
}) {
  const productModule = container.resolve(Modules.PRODUCT) as any
  const kb = container.resolve(KB_MODULE) as any

  const products = await productModule.listProducts(
    {},
    { fields: ["id", "title", "handle"], take: 1000 }
  )

  console.log(
    `[backfill-kb-products] found ${products.length} product(s) to sync`
  )

  const summary = {
    created: 0,
    updated: 0,
    unchanged: 0,
    skipped: 0,
    soft_deleted: 0,
  }

  const seenProductIds = new Set<string>()

  for (const product of products) {
    const result = await syncProductToKb(container, product.id)

    seenProductIds.add(product.id)

    if (result.action === "updated" && result.reason === "soft_deleted") {
      summary.soft_deleted++
    } else {
      summary[result.action] = (summary[result.action] ?? 0) + 1
    }

    console.log(
      `[backfill-kb-products] ${product.id} (${product.title}) → ${result.action}${
        result.reason ? ` (${result.reason})` : ""
      }`
    )
  }

  // سندهای محصولی که دیگر محصول زنده‌ای ندارند → soft-delete.
  const documents = await kb.listKbDocuments(
    { source: "product" },
    { fields: ["id", "source_id"], take: 1000 }
  )

  for (const document of documents ?? []) {
    const sourceId = document?.source_id

    if (!sourceId || seenProductIds.has(sourceId)) {
      continue
    }

    const result = await softDeleteProductDocument(container, sourceId)
    summary.soft_deleted++
    console.log(
      `[backfill-kb-products] orphan ${sourceId} → soft_deleted (${result.action})`
    )
  }

  console.log(
    `[backfill-kb-products] done — created=${summary.created} updated=${summary.updated} unchanged=${summary.unchanged} skipped=${summary.skipped} soft_deleted=${summary.soft_deleted}`
  )
}
