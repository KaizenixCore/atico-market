import { MedusaRequest, MedusaResponse, refetchEntities } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { Pool } from "pg"

/**
 * G31 — DELETE /admin/products/:id/permanent
 *
 * Irreversible HARD delete of a product, allowed ONLY when the product is
 * already soft-deleted AND no order/invoice references any of its variants
 * or its line items.
 *
 * Safety layers (all enforced here, server-side — the UI is not trusted):
 *  1. The product must exist and MUST already be soft-deleted
 *     (`deleted_at IS NOT NULL`) — a live product can never be hard deleted
 *     straight from the «فعال» tab.
 *  2. Referential-integrity lock: if ANY `order_line_item` (matched by
 *     `product_id` OR `variant_id`) exists, the request is rejected with 409
 *     and the exact order numbers (`order.display_id`) are returned. Orders
 *     registered through claim/exchange/return items are checked too.
 *     ⛔ The system NEVER deletes an order — the operator resolves it manually.
 *  3. When allowed: the product row and every owned row are removed
 *     (variants, variant options, options + values, prices + price rules +
 *     price sets, images, variant↔image links, category links, tag links,
 *     sales-channel links, shipping-profile links, spec-attribute links and
 *     the variant↔inventory-item links + the inventory items that belong
 *     exclusively to this product). Nothing is left behind as an orphan —
 *     proven by a count inside the same transaction, otherwise ROLLBACK.
 *
 * The DB connection follows the existing convention in
 * `src/lib/best-sellers-ranking.ts` (raw `pg` Pool on DATABASE_URL) because
 * the guard and the cleanup need plain, auditable SQL.
 */

const dbPool = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    "postgres://atico:atico_pass@localhost/medusa-my-medusa-store",
  max: 2,
})

interface RefOrder {
  kind: "order" | "claim" | "exchange" | "return"
  id: string
  display_id: number | null
  status: string | null
}

/**
 * Every order (including claim/exchange/return flows) that references this
 * product through one of its variants or through its own line items.
 */
async function findOrderReferences(productId: string): Promise<RefOrder[]> {
  const { rows } = await dbPool.query(
    `WITH prod_variants AS (
       SELECT id FROM product_variant WHERE product_id = $1
     ), line_items AS (
       SELECT id FROM order_line_item
        WHERE product_id = $1
           OR variant_id IN (SELECT id FROM prod_variants)
     ), item_ids AS (
       SELECT id FROM line_items
       UNION
       SELECT oi.id FROM order_item oi WHERE oi.item_id IN (SELECT id FROM line_items)
     )
     SELECT * FROM (
       SELECT 'order'::text AS kind, o.id, o.display_id, o.status
         FROM order_item oi
         JOIN "order" o ON o.id = oi.order_id
        WHERE oi.item_id IN (SELECT id FROM line_items)
       UNION
       SELECT 'claim'::text, o.id, o.display_id, o.status
         FROM order_claim_item ci
         JOIN order_claim c ON c.id = ci.claim_id
         JOIN "order" o ON o.id = c.order_id
        WHERE ci.item_id IN (SELECT id FROM item_ids)
       UNION
       SELECT 'exchange'::text, o.id, o.display_id, o.status
         FROM order_exchange_item ei
         JOIN order_exchange e ON e.id = ei.exchange_id
         JOIN "order" o ON o.id = e.order_id
        WHERE ei.item_id IN (SELECT id FROM item_ids)
       UNION
       SELECT 'return'::text, o.id, o.display_id, o.status
         FROM return_item ri
         JOIN "return" r ON r.id = ri.return_id
         JOIN "order" o ON o.id = r.order_id
        WHERE ri.item_id IN (SELECT id FROM item_ids)
     ) refs
     ORDER BY display_id NULLS LAST`,
    [productId]
  )
  return rows as RefOrder[]
}

interface PurgeOutcome {
  removed: Record<string, number>
  orphans: Record<string, number>
  kept_shared: { price_sets: string[]; inventory_items: string[] }
}

/** `information_schema` guard so an optional/legacy table can never break the purge. */
async function hasColumn(client: any, table: string, column: string): Promise<boolean> {
  const r = await client.query(
    `SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 AND column_name=$2`,
    [table, column]
  )
  return r.rowCount > 0
}

/**
 * Hard-deletes the product and every row it owns, in FK-safe order, inside a
 * single transaction — then proves inside the same transaction that nothing
 * product-owned is left behind. Rows that are SHARED with another (live)
 * product are deliberately kept: only the link rows are removed.
 */
async function purgeProduct(productId: string): Promise<PurgeOutcome> {
  const client = await dbPool.connect()
  const removed: Record<string, number> = {}
  try {
    await client.query("BEGIN")

    const variantIds: string[] = (
      await client.query(`SELECT id FROM product_variant WHERE product_id = $1`, [productId])
    ).rows.map((r: any) => r.id)
    const optionIds: string[] = (
      await client.query(`SELECT id FROM product_option WHERE product_id = $1`, [productId])
    ).rows.map((r: any) => r.id)
    const allPriceSetIds: string[] = (
      await client.query(
        `SELECT DISTINCT price_set_id AS id FROM product_variant_price_set WHERE variant_id = ANY($1::text[])`,
        [variantIds]
      )
    ).rows.map((r: any) => r.id)
    const allInvItemIds: string[] = (
      await client.query(
        `SELECT DISTINCT inventory_item_id AS id FROM product_variant_inventory_item WHERE variant_id = ANY($1::text[])`,
        [variantIds]
      )
    ).rows.map((r: any) => r.id)

    // price sets / inventory items that are NOT shared with another product
    const exclusivePriceSets: string[] = []
    for (const psId of allPriceSetIds) {
      const r = await client.query(
        `SELECT count(*)::int n FROM product_variant_price_set pvps
           JOIN product_variant pv ON pv.id = pvps.variant_id
          WHERE pvps.price_set_id = $1 AND pv.product_id <> $2`,
        [psId, productId]
      )
      if ((r.rows[0]?.n ?? 0) === 0) exclusivePriceSets.push(psId)
    }
    const exclusiveInvItems: string[] = []
    for (const iiId of allInvItemIds) {
      const shared = await client.query(
        `SELECT count(*)::int n FROM product_variant_inventory_item pvii
           JOIN product_variant pv ON pv.id = pvii.variant_id
          WHERE pvii.inventory_item_id = $1 AND pv.product_id <> $2`,
        [iiId, productId]
      )
      const reserved = await client.query(
        `SELECT count(*)::int n FROM reservation_item WHERE inventory_item_id = $1`,
        [iiId]
      )
      if ((shared.rows[0]?.n ?? 0) === 0 && (reserved.rows[0]?.n ?? 0) === 0) exclusiveInvItems.push(iiId)
    }

    const exec = async (label: string, sql: string) => {
      const r = await client.query(sql, [productId])
      removed[label] = r.rowCount ?? 0
    }


    // 1) prices / price rules / price sets (only the exclusive ones)
    await client.query(
      `DELETE FROM price_rule WHERE price_id IN (SELECT id FROM price WHERE price_set_id = ANY($1::text[]))`,
      [exclusivePriceSets]
    )
    await client.query(`DELETE FROM price WHERE price_set_id = ANY($1::text[])`, [exclusivePriceSets])
    await client.query(`DELETE FROM price_set WHERE id = ANY($1::text[])`, [exclusivePriceSets])

    // 2) stock rows of the exclusive inventory items, then the items themselves
    await client.query(`DELETE FROM inventory_level WHERE inventory_item_id = ANY($1::text[])`, [exclusiveInvItems])
    await client.query(
      `DELETE FROM inventory_item
         WHERE id = ANY($1::text[])
           AND NOT EXISTS (SELECT 1 FROM reservation_item ri WHERE ri.inventory_item_id = inventory_item.id)`,
      [exclusiveInvItems]
    )

    // 3) link rows that carry NO database-level FK (they would otherwise be orphaned)
    if (await hasColumn(client, "product_variant_price_set", "variant_id")) {
      await client.query(`DELETE FROM product_variant_price_set WHERE variant_id = ANY($1::text[])`, [variantIds])
    }
    if (await hasColumn(client, "product_variant_inventory_item", "variant_id")) {
      await client.query(`DELETE FROM product_variant_inventory_item WHERE variant_id = ANY($1::text[])`, [variantIds])
    }
    if (await hasColumn(client, "product_variant_product_image", "variant_id")) {
      await client.query(`DELETE FROM product_variant_product_image WHERE variant_id = ANY($1::text[])`, [variantIds])
    }
    const optionalProductTables = [
      "product_sales_channel",
      "product_shipping_profile",
      "product_spec_attribute_value",
      "product_product_productattributes_product_attribute",
    ]
    for (const t of optionalProductTables) {
      if (await hasColumn(client, t, "product_id")) await exec(t, `DELETE FROM ${t} WHERE product_id = $1`)
    }

    // 4) product-owned rows (their FKs cascade, but they are deleted explicitly
    //    so the operation is deterministic and self-documenting)
    if (await hasColumn(client, "image", "product_id")) await exec("image", `DELETE FROM image WHERE product_id = $1`)
    if (await hasColumn(client, "product_tags", "product_id")) {
      await exec("product_tags", `DELETE FROM product_tags WHERE product_id = $1`)
    }
    if (await hasColumn(client, "product_category_product", "product_id")) {
      await exec("product_category_product", `DELETE FROM product_category_product WHERE product_id = $1`)
    }
    if (optionIds.length > 0) {
      await client.query(`DELETE FROM product_option_value WHERE option_id = ANY($1::text[])`, [optionIds])
    }
    if (variantIds.length > 0) {
      await client.query(`DELETE FROM product_variant_option WHERE variant_id = ANY($1::text[])`, [variantIds])
    }
    await exec("product_option", `DELETE FROM product_option WHERE product_id = $1`)
    if (variantIds.length > 0) {
      await client.query(`DELETE FROM product_variant WHERE id = ANY($1::text[])`, [variantIds])
    }
    await exec("product", `DELETE FROM product WHERE id = $1`)


    // 5) proof — inside the same transaction — that nothing product-owned survives
    const one = async (sql: string, params: any[]) => (await client.query(sql, params)).rows[0]?.n ?? 0
    const orphans: Record<string, number> = {
      product: await one(`SELECT count(*)::int n FROM product WHERE id = $1`, [productId]),
      product_variant: await one(`SELECT count(*)::int n FROM product_variant WHERE id = ANY($1::text[])`, [variantIds]),
      product_variant_option: await one(`SELECT count(*)::int n FROM product_variant_option WHERE variant_id = ANY($1::text[])`, [variantIds]),
      product_option: await one(`SELECT count(*)::int n FROM product_option WHERE id = ANY($1::text[])`, [optionIds]),
      product_option_value: await one(`SELECT count(*)::int n FROM product_option_value WHERE option_id = ANY($1::text[])`, [optionIds]),
      image: await one(`SELECT count(*)::int n FROM image WHERE product_id = $1`, [productId]),
      product_tags: await one(`SELECT count(*)::int n FROM product_tags WHERE product_id = $1`, [productId]),
      product_category_product: await one(`SELECT count(*)::int n FROM product_category_product WHERE product_id = $1`, [productId]),
      product_variant_price_set: await one(`SELECT count(*)::int n FROM product_variant_price_set WHERE variant_id = ANY($1::text[])`, [variantIds]),
      product_variant_inventory_item: await one(`SELECT count(*)::int n FROM product_variant_inventory_item WHERE variant_id = ANY($1::text[])`, [variantIds]),
      product_variant_product_image: await one(`SELECT count(*)::int n FROM product_variant_product_image WHERE variant_id = ANY($1::text[])`, [variantIds]),
      price_of_removed_sets: await one(`SELECT count(*)::int n FROM price WHERE price_set_id = ANY($1::text[])`, [exclusivePriceSets]),
      removed_price_sets: await one(`SELECT count(*)::int n FROM price_set WHERE id = ANY($1::text[])`, [exclusivePriceSets]),
      removed_inventory_items: await one(`SELECT count(*)::int n FROM inventory_item WHERE id = ANY($1::text[])`, [exclusiveInvItems]),
    }
    const leaked = Object.entries(orphans).filter(([, n]) => n > 0)
    if (leaked.length > 0) {
      // never commit a half-deleted product
      throw new Error(`orphan rows detected: ${JSON.stringify(Object.fromEntries(leaked))}`)
    }

    await client.query("COMMIT")
    return {
      removed,
      orphans,
      kept_shared: {
        price_sets: allPriceSetIds.filter((id) => !exclusivePriceSets.includes(id)),
        inventory_items: allInvItemIds.filter((id) => !exclusiveInvItems.includes(id)),
      },
    }
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined)
    throw err
  } finally {
    client.release()
  }
}


/** «۳» — keeps the API message readable in the Persian admin UI. */
function fa(n: number | null | undefined): string {
  if (n === null || n === undefined) return "—"
  return String(n).replace(/[0-9]/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)])
}

/**
 * DELETE /admin/products/:id/permanent — see the file header for the rules.
 * 200 → hard deleted (+ orphan report)
 * 400 → product exists but is not soft-deleted (never delete from «فعال»)
 * 404 → unknown product
 * 409 → referenced by orders/invoices (the offending order numbers come back)
 */
export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const productId = req.params.id as string
  if (!productId) {
    return res.status(400).json({ message: "id is required" })
  }

  const logger = req.scope.resolve(ContainerRegistrationKeys.LOGGER)

  try {
    // 1) the product must exist AND already be soft-deleted (safety layer 1)
    const { data } = await refetchEntities({
      entity: "product",
      idOrFilter: { id: productId },
      scope: req.scope,
      fields: ["id", "title", "deleted_at"],
      withDeleted: true,
    })
    const product: any = Array.isArray(data) ? data[0] : data
    if (!product) {
      return res.status(404).json({ message: "محصول یافت نشد" })
    }
    if (product.deleted_at === null) {
      return res.status(400).json({
        type: "not_soft_deleted",
        message:
          "حذف دائمی فقط برای محصولات «حذف‌شده» ممکن است. ابتدا محصول را حذف کنید تا به تب حذف‌شده‌ها برود.",
      })
    }

    // 2) referential-integrity lock (safety layer 2) — orders are NEVER deleted here
    const orders = await findOrderReferences(productId)
    if (orders.length > 0) {
      const numbers = orders.map((o) => o.display_id).filter((d) => d !== null)
      const shown = numbers.slice(0, 12)
      const more = numbers.length > shown.length ? ` و ${fa(numbers.length - shown.length)} سفارش دیگر` : ""
      return res.status(409).json({
        type: "product_in_orders",
        message:
          `این محصول در ${fa(orders.length)} سفارش/فاکتور استفاده شده است (شماره: ${shown.map(fa).join("، ")}${more}). ` +
          `ابتدا تکلیف آن سفارش‌ها را روشن کنید — سیستم هیچ سفارشی را حذف نمی‌کند.`,
        orders,
      })
    }

    // 3) irreversible delete with an in-transaction orphan proof (safety layer 3)
    const outcome = await purgeProduct(productId)
    logger.info(`[G31] permanent delete OK — ${productId} («${product.title}»)`)
    return res.json({
      id: productId,
      title: product.title,
      permanent: true,
      ...outcome,
    })
  } catch (error: any) {
    logger.error(`[admin products/:id/permanent error] ${error?.stack || error}`)
    return res.status(500).json({ message: error?.message || "Unknown error" })
  }
}

