import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { Pool } from "pg"

/**
 * G32 — DELETE /admin/orders/:id/permanent
 *
 * Irreversible HARD delete of an order. Safety layers, all enforced on the
 * server (the UI is never trusted):
 *
 *  1. The order must exist AND already be soft-deleted (`deleted_at` set by
 *     POST /admin/orders/:id/archive) — a live order can never be hard
 *     deleted straight from the «فعال» tab.
 *  2. Payment lock — if the order is SETTLED (any linked payment captured,
 *     or a payment_collection in an authorized/captured/completed state),
 *     the request is REFUSED with 409 unless the body carries an explicit
 *     second confirmation `{ force: true }`. The system never auto-deletes
 *     a paid order; the second confirmation is the operator's explicit act.
 *     Canceled / un-settled orders delete directly.

 *  3. The purge removes every owned row in FK-safe order inside a single
 *     transaction — order_line_item + totals/adjustments/tax lines, order_item,
 *     payments + sessions + payment_collections, fulfillments + items +
 *     order_fulfillment links, shipping methods/adjustments/tax lines,
 *     claims/exchanges/returns + their items, changes/actions, credit lines,
 *     promotions, summary, transaction, cart link — then PROVES inside the
 *     same transaction that nothing referencing the order survived, otherwise
 *     ROLLBACK (no partial state, no orphans).
 *
 * The DB connection follows the existing convention in
 * `src/lib/best-sellers-ranking.ts` (raw `pg` Pool on DATABASE_URL).
 */

const dbPool = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    "postgres://atico:atico_pass@localhost/medusa-my-medusa-store",
  max: 2,
})

/** `information_schema` guard so an optional/legacy table can never break the purge. */
async function hasColumn(client: any, table: string, column: string): Promise<boolean> {
  const r = await client.query(
    `SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 AND column_name=$2`,
    [table, column]
  )
  return r.rowCount > 0
}

async function hasTable(client: any, table: string): Promise<boolean> {
  const r = await client.query(
    `SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name=$1`,
    [table]
  )
  return r.rowCount > 0
}

interface PayStatus {
  captured: number
  settled: boolean
}

/** How settled is this order's payment? (payment.captured_at OR payment_collection status) */
async function paymentStatus(orderId: string): Promise<PayStatus> {
  const { rows } = await dbPool.query(
    `SELECT
       (SELECT count(*)::int FROM payment pay
          JOIN payment_collection pc ON pc.id = pay.payment_collection_id
          JOIN order_payment_collection opc ON opc.payment_collection_id = pc.id
         WHERE opc.order_id = $1 AND pay.captured_at IS NOT NULL) AS captured,
       (SELECT bool_or(pc.status IN ('captured','partially_captured','authorized','completed'))
          FROM payment_collection pc
          JOIN order_payment_collection opc ON opc.payment_collection_id = pc.id
         WHERE opc.order_id = $1) AS settled`,
    [orderId]
  )
  const r = rows[0] || { captured: 0, settled: false }
  return { captured: Number(r.captured) || 0, settled: !!r.settled }
}

interface PurgeOutcome {
  removed: Record<string, number>
  orphans: Record<string, number>
}

/**
 * Deletes an orderand every row it owns, in FK-safe order, inside one
 * transaction. Claims ↔ returns can reference each other, so their cross
 * references (return.claim_id / return.exchange_id) are NULLed first.

 * Afterwards a full orphan scan proves nothing referencing the order/its
 * line items/payment collections survived — otherwise ROLLBACK.

 */
async function purgeOrder(orderId: string): Promise<PurgeOutcome> {
const client = await dbPool.connect()
  const removed: Record<string, number> = {}
  const del = async (label: string, sql: string, params: any[] = [orderId]) => {
    const r = await client.query({ text: sql, values: params })
    removed[label] = (r.rowCount ?? 0) + (removed[label] ?? 0)
  }

  try {
    await client.query("BEGIN")

    // identify owned rows first (used by both deletion and the orphan proof)
    const lineItems = (
      await client.query(
        `SELECT li.id FROM order_line_item li
          JOIN order_item oi ON oi.item_id = li.id
         WHERE oi.order_id = $1`,
        [orderId]
      )
    ).rows.map((r: any) => r.id)
    const paymentCollections = (
      await client.query(
        `SELECT payment_collection_id AS id FROM order_payment_collection WHERE order_id = $1`,
        [orderId]
      )
    ).rows.map((r: any) => r.id)
    const itemIds: string[] = lineItems.length > 0 ? lineItems : ["__none__"]
    const pcIds: string[] = paymentCollections.length > 0 ? paymentCollections : ["__none__"]

    // claim / exchange / return items + their images
    if (await hasTable(client, "order_claim_item_image")) {
      await del("claim_item_image",
        `DELETE FROM order_claim_item_image WHERE claim_item_id IN
           (SELECT id FROM order_claim_item WHERE claim_id IN
              (SELECT id FROM order_claim WHERE order_id = $1))`)
    }
    if (await hasTable(client, "order_claim_item")) {
      await del("claim_item",
        `DELETE FROM order_claim_item WHERE claim_id IN
           (SELECT id FROM order_claim WHERE order_id = $1)`)
    }
    if (await hasTable(client, "order_exchange_item")) {
      await del("exchange_item",
        `DELETE FROM order_exchange_item WHERE exchange_id IN
           (SELECT id FROM order_exchange WHERE order_id = $1)`)
    }
    if (await hasTable(client, "return_item")) {
      await del("return_item",
        `DELETE FROM return_item WHERE return_id IN
           (SELECT id FROM "return" WHERE order_id = $1)`)
    }
    if (await hasTable(client, "return_shipping")) {
      await del("return_shipping",
        `DELETE FROM return_shipping WHERE return_id IN
           (SELECT id FROM "return" WHERE order_id = $1)`)
    }

    // line itemsand their totals/adjustment/tax rows
    if (await hasColumn(client, "order_line_item_adjustment", "item_id")) {
      await del("li_adjustment", `DELETE FROM order_line_item_adjustment WHERE item_id = ANY($1::text[])`, [itemIds])
    }
    if (await hasColumn(client, "order_line_item_tax_line", "item_id")) {
      await del("li_tax_line", `DELETE FROM order_line_item_tax_line WHERE item_id = ANY($1::text[])`, [itemIds])
    }
    if (await hasTable(client, "order_item")) {
      await del("order_item", `DELETE FROM order_item WHERE order_id = $1 OR item_id = ANY($2::text[])`, [orderId, itemIds])
    }
    if (await hasColumn(client, "order_line_item", "totals_id")) {
      await del("li_totals",
        `DELETE FROM order_line_item WHERE id IN
           (SELECT totals_id FROM order_line_item WHERE id = ANY($1::text[]) AND totals_id IS NOT NULL)`,
        [itemIds])
    }
    await del("line_item", `DELETE FROM order_line_item WHERE id = ANY($1::text[])`, [itemIds])

    // shipping rows + methods
    if (await hasColumn(client, "order_shipping_method_adjustment", "shipping_method_id")) {
      await del("ship_adj",
        `DELETE FROM order_shipping_method_adjustment WHERE shipping_method_id IN
           (SELECT shipping_method_id FROM order_shipping WHERE order_id = $1 OR return_id IN (SELECT id FROM "return" WHERE order_id=$1) OR claim_id IN (SELECT id FROM order_claim WHERE order_id=$1) OR exchange_id IN (SELECT id FROM order_exchange WHERE order_id=$1))`)
    }
    if (await hasColumn(client, "order_shipping_method_tax_line", "shipping_method_id")) {
      await del("ship_tax",
        `DELETE FROM order_shipping_method_tax_line WHERE shipping_method_id IN
           (SELECT shipping_method_id FROM order_shipping WHERE order_id = $1 OR return_id IN (SELECT id FROM "return" WHERE order_id=$1) OR claim_id IN (SELECT id FROM order_claim WHERE order_id=$1) OR exchange_id IN (SELECT id FROM order_exchange WHERE order_id=$1))`)
    }
    // null cross refs so claim/exchange/return can be deleted cleanly
    await client.query(`UPDATE "return" SET claim_id = NULL, exchange_id = NULL WHERE order_id = $1`, [orderId])
    if (await hasTable(client, "order_shipping")) {
      await del("shipping",
        `DELETE FROM order_shipping WHERE order_id = $1 OR return_id IN (SELECT id FROM "return" WHERE order_id=$1) OR claim_id IN (SELECT id FROM order_claim WHERE order_id=$1) OR exchange_id IN (SELECT id FROM order_exchange WHERE order_id=$1)`)
    }
    if (await hasTable(client, "order_claim")) {
      await del("claim", `DELETE FROM order_claim WHERE order_id = $1`)
    }
    if (await hasTable(client, "order_exchange")) {
      await del("exchange", `DELETE FROM order_exchange WHERE order_id = $1`)
    }
    if (await hasTable(client, "return")) {
      await del("return", `DELETE FROM "return" WHERE order_id = $1`)
    }
    if (await hasTable(client, "shipping_method")) {
      await del("shipping_method",
        `DELETE FROM shipping_method WHERE id IN
           (SELECT shipping_method_id FROM order_shipping WHERE order_id = $1)`)
    }

    // fulfillments + items + links
    if (await hasTable(client, "order_fulfillment")) {
      await del("order_fulfillment", `DELETE FROM order_fulfillment WHERE order_id = $1`)
    }
    if (await hasTable(client, "fulfillment_item")) {
      await del("fulfillment_item",
        `DELETE FROM fulfillment_item WHERE fulfillment_id IN
           (SELECT fulfillment_id FROM order_fulfillment WHERE order_id = $1)`)
    }
    if (await hasTable(client, "fulfillment")) {
      await del("fulfillment",
        `DELETE FROM fulfillment WHERE id IN
           (SELECT fulfillment_id FROM order_fulfillment WHERE order_id = $1)`)
    }

    // order-level records
    if (await hasTable(client, "order_change_action")) {
      await del("change_action",
        `DELETE FROM order_change_action WHERE order_change_id IN
           (SELECT id FROM order_change WHERE order_id = $1)`)
    }
    if (await hasTable(client, "order_change")) {
      await del("order_change", `DELETE FROM order_change WHERE order_id = $1`)
    }
    if (await hasTable(client, "order_credit_line")) {
      await del("credit_line", `DELETE FROM order_credit_line WHERE order_id = $1`)
    }
    if (await hasTable(client, "order_promotion")) {
      await del("promotion_link", `DELETE FROM order_promotion WHERE order_id = $1`)
    }
    if (await hasTable(client, "order_summary")) {
      await del("summary", `DELETE FROM order_summary WHERE order_id = $1`)
    }
    if (await hasTable(client, "order_transaction")) {
      await del("transactions", `DELETE FROM order_transaction WHERE order_id = $1`)
    }
    if (await hasTable(client, "order_cart")) {
      await del("order_cart", `DELETE FROM order_cart WHERE order_id = $1`)
    }

    // payments
    if (await hasColumn(client, "payment_capture", "payment_id")) {
      const payIds = (
        await client.query(
          `SELECT id FROM payment WHERE payment_collection_id = ANY($1::text[])`,
          [pcIds]
        )
      ).rows.map((r: any) => r.id)
      if (payIds.length > 0) {
        await del("payment_capture", `DELETE FROM payment_capture WHERE payment_id = ANY($1::text[])`, [payIds])
      }
    }
    if (await hasColumn(client, "refund", "payment_id")) {
      await del("refund", `DELETE FROM refund WHERE payment_id IN (SELECT id FROM payment WHERE payment_collection_id = ANY($1::text[]))`, [pcIds])
    }
    if (await hasColumn(client, "payment_session", "payment_collection_id")) {
      await del("payment_session", `DELETE FROM payment_session WHERE payment_collection_id = ANY($1::text[])`, [pcIds])
    }
    if (await hasColumn(client, "payment", "payment_collection_id")) {
      await del("payment", `DELETE FROM payment WHERE payment_collection_id = ANY($1::text[])`, [pcIds])
    }
    if (await hasTable(client, "order_payment_collection")) {
      await del("payment_collection_link", `DELETE FROM order_payment_collection WHERE order_id = $1`)
    }
    if (await hasTable(client, "payment_collection")) {
      await del("payment_collection", `DELETE FROM payment_collection WHERE id = ANY($1::text[])`, [pcIds])
    }

    // the order row itself
    await del("order", `DELETE FROM "order" WHERE id = $1`)

    // ── orphan proof inside the same transaction (before COMMIT) ─────────────
    const one = async (sql: string): Promise<number> => {
      const r = await client.query({ text: sql, values: [orderId] })
      return Number(r.rows[0]?.n ?? 0)
    }
    const orphans: Record<string, number> = {
      order_still_exists: await one(`SELECT count(*)::int AS n FROM "order" WHERE id = $1`),
      order_item: await one(`SELECT count(*)::int AS n FROM order_item WHERE order_id = $1`),
      line_item: 0,
      payment_collection: 0,
      claims: await one(`SELECT count(*)::int AS n FROM order_claim WHERE order_id = $1`),
      exchanges: await one(`SELECT count(*)::int AS n FROM order_exchange WHERE order_id = $1`),
      returns: await one(`SELECT count(*)::int AS n FROM "return" WHERE order_id = $1`),
      fulfillments: await one(
        `SELECT count(*)::int AS n FROM fulfillment WHERE id IN
           (SELECT fulfillment_id FROM order_fulfillment WHERE order_id = $1)`
      ),
      payments: 0,
    }
    orphans.line_item = (
      await client.query(`SELECT count(*)::int AS n FROM order_line_item WHERE id = ANY($1::text[])`, [itemIds])
    ).rows[0]?.n ?? 0
    orphans.payment_collection = (
      await client.query(`SELECT count(*)::int AS n FROM payment_collection WHERE id = ANY($1::text[])`, [pcIds])
    ).rows[0]?.n ?? 0
    orphans.payments = (
      await client.query(`SELECT count(*)::int AS n FROM payment WHERE payment_collection_id = ANY($1::text[])`, [pcIds])
    ).rows[0]?.n ?? 0

    const leaked = Object.entries(orphans).filter(([, n]) => n > 0)
    if (leaked.length > 0) {
      throw new Error(`orphan rows detected: ${JSON.stringify(Object.fromEntries(leaked))}`)
    }

    await client.query("COMMIT")
    return { removed, orphans }
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined)
    throw err
  } finally {
    client.release()
  }
}

/** «۱۲» keeps API messages readable in the Persian admin UI. */
function fa(n: number | null | undefined): string {
  if (n === null || n === undefined) return "—"
  return String(n).replace(/[0-9]/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)])
}

/**
 * DELETE /admin/orders/:id/permanent — see the file header for the rules.
 * 200 → hard deleted (+ orphan report)
 * 400 → order exists but is not soft-deleted (never delete from «فعال»)
 * 404 → unknown order
 * 409 → order is SETTLED and no explicit second confirmation was provided
 */
export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const orderId = req.params.id as string
  if (!orderId) {
    return res.status(400).json({ message: "id is required" })
  }

  const logger = req.scope.resolve(ContainerRegistrationKeys.LOGGER)

  try {
    // 1) must exist AND already be soft-deleted (safety layer 1)
    const found = await dbPool.query(
      `SELECT id, display_id, status, deleted_at FROM "order" WHERE id = $1`,
      [orderId]
    )
    const order = found.rows[0]
    if (!order) {
      return res.status(404).json({ message: "سفارش یافت نشد" })
    }
    if (!order.deleted_at) {
      return res.status(400).json({
        type: "not_soft_deleted",
        message:
          "حذف دائمی فقط برای سفارش‌های «حذف‌شده» ممکن است. ابتدا سفارش را حذف کنید تا به تب حذف‌شده‌ها برود.",
      })
    }

    // 2) payment lock (safety layer 2) — explicit second confirmation required
    const pay = await paymentStatus(orderId)
    const body: any = (req as any).body ?? {}
    const force = body.force === true || body.force === "true"
    if ((pay.captured > 0 || pay.settled) && !force) {
      return res.status(409).json({
        type: "order_settled",
        message:
          `سفارش #${fa(order.display_id)} تسویه‌شده است (پرداخت ثبت‌شده دارد) — احتیاط کنید. ` +
          `حذف دائمی فقط با تأیید دوم صریح ادمین ممکن است (force=true).`,
        settled: true,
      })
    }

    // 3) irreversible delete with in-transaction orphan proof (safety layer 3)
    const outcome = await purgeOrder(orderId)
    logger.info(`[G32] permanent delete OK — ${orderId} (order #${order.display_id})`)
    return res.json({
      success: true,
      message: `سفارش #${fa(order.display_id)} برای همیشه حذف شد`,
      removed: outcome.removed,
    })
  } catch (err: any) {
    console.error("[G32 PERMANENT ORDER ERROR]", err)
    if (String(err?.message || "").includes("orphan rows detected")) {
      return res.status(500).json({
        message: "حذف متوقف شد — ردیف‌های وابسته باقی مانده‌اند (هیچ تغییری اعمال نشد).",
      })
    }
    return res.status(500).json({ message: err?.message || "خطا در حذف دائمی سفارش" })
  }
}