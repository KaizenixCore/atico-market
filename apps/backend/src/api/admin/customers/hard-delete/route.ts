import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { Pool } from "pg"

/**
 * G49.1 — POST /admin/customers/hard-delete  →  { ids: string[] }
 *
 * The ONE place where a customer row is really removed from the database.
 * Everything is enforced SERVER-SIDE (the UI is never trusted):
 *
 *  1. the customer must already be SOFT-deleted (`deleted_at IS NOT NULL`) —
 *     a live customer can never be purged straight from the «فعال» tab;
 *  2. the order count is re-read from the database INSIDE the delete
 *     transaction: `order_count > 0` ⇒ the row is REFUSED with
 *     `{ reason: "has_orders", order_count }` so financial/accounting documents
 *     keep their customer reference;
 *  3. only when that count is exactly 0 the row is removed — together with its
 *     own per-customer data (`favorite` rows, `cart.customer_id` set to NULL).
 *     `customer_address` and `customer_group_customer` cascade automatically
 *     (both FKs are ON DELETE CASCADE).
 *
 * Response (per the ticket):
 *   { action: "hard_delete", success: N,
 *     failed: [{ id, reason: "has_orders" | "not_deleted" | "not_found" | "error", order_count }],
 *     requested: M, removed: [ids] }
 *
 * ⛔ Orders are NEVER touched — the operator has to deal with them manually.
 */

const dbPool = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    "postgres://atico:atico_pass@localhost/medusa-my-medusa-store",
  max: 2,
})

type FailReason = "has_orders" | "not_deleted" | "not_found" | "error"

interface Failure {
  id: string
  reason: FailReason
  order_count: number
}

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = (req.body || {}) as Record<string, unknown>
  const ids = Array.isArray(body.ids)
    ? body.ids.filter((id): id is string => typeof id === "string" && id.length > 0)
    : []

  if (ids.length === 0) {
    return res.status(400).json({ message: "هیچ مشتری‌ای انتخاب نشده است." })
  }

  try {
    const found = await dbPool.query(
      `SELECT id, deleted_at FROM customer WHERE id = ANY($1::text[])`,
      [ids]
    )
    const byId = new Map<string, any>(found.rows.map((row: any) => [row.id, row]))

    const counted = await dbPool.query(
      `SELECT customer_id, count(*)::int AS order_count
         FROM "order"
        WHERE customer_id = ANY($1::text[])
        GROUP BY customer_id`,
      [ids]
    )
    const orderCounts = new Map<string, number>(
      counted.rows.map((row: any) => [row.customer_id, Number(row.order_count || 0)])
    )

    let success = 0
    const removed: string[] = []
    const failed: Failure[] = []

    for (const id of ids) {
      const row = byId.get(id)
      const order_count = orderCounts.get(id) || 0

      if (!row) {
        failed.push({ id, reason: "not_found", order_count })
        continue
      }
      if (!row.deleted_at) {
        // hard delete is only reachable from the «حذف‌شده‌ها» tab
        failed.push({ id, reason: "not_deleted", order_count })
        continue
      }
      if (order_count > 0) {
        failed.push({ id, reason: "has_orders", order_count })
        continue
      }

      const client = await dbPool.connect()
      try {
        await client.query("BEGIN")

        // source of truth re-check, inside the transaction
        const fresh = await client.query(
          `SELECT count(*)::int AS order_count FROM "order" WHERE customer_id = $1`,
          [id]
        )
        const freshCount = Number(fresh.rows[0]?.order_count || 0)
        if (freshCount > 0) {
          await client.query("ROLLBACK")
          failed.push({ id, reason: "has_orders", order_count: freshCount })
          continue
        }

        // the customer's own data only — never an order
        await client.query(`DELETE FROM favorite WHERE customer_id = $1`, [id])
        await client.query(
          `UPDATE cart SET customer_id = NULL, updated_at = now() WHERE customer_id = $1`,
          [id]
        )
        // customer_address + customer_group_customer cascade (ON DELETE CASCADE)
        const deleted = await client.query(
          `DELETE FROM customer WHERE id = $1 AND deleted_at IS NOT NULL RETURNING id`,
          [id]
        )
        if (deleted.rowCount !== 1) {
          throw new Error("customer row was not deleted")
        }

        await client.query("COMMIT")
        success++
        removed.push(id)
      } catch (err: any) {
        await client.query("ROLLBACK").catch(() => undefined)
        console.error(`[G49.1 HARD DELETE CUSTOMER ${id}]`, err?.message || err)
        failed.push({ id, reason: "error", order_count })
      } finally {
        client.release()
      }
    }

    res.json({ action: "hard_delete", success, failed, requested: ids.length, removed })
  } catch (err: any) {
    console.error("[G49.1 HARD DELETE CUSTOMERS ERROR]", err)
    res.status(500).json({ message: err?.message || "خطا در حذف دائم مشتریان" })
  }
}
