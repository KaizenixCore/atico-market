import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { Pool } from "pg"

/**
 * G32 — GET /admin/orders/deleted
 *
 * The built-in GET /admin/orders list hard-ignores both `with_deleted` and
 * `deleted_at[$ne]` (verified live: always returns only live rows), so the
 * «حذف‌شده‌ها» tab needs its own read. This returns soft-deleted orders in
 * the same shape the active list uses (display_id, status, customer,
 * payment_status, fulfillment_status, total), computed from the payment /
 * fulfillment / summary tables so the existing OrdersTable renders unchanged.
 */

const dbPool = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    "postgres://atico:atico_pass@localhost/medusa-my-medusa-store",
  max: 2,
})

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  try {
    const { rows } = await dbPool.query(
      `SELECT
         o.id,
         o.display_id,
         o.status,
         o.email,
         o.currency_code,
         o.created_at,
         o.updated_at,
         o.deleted_at,
         o.version,
         COALESCE((os.totals->>'total'), '0')::bigint AS total,
         cu.first_name AS customer_first_name,
         cu.last_name  AS customer_last_name,
         (SELECT count(*)::int FROM payment pay
            JOIN payment_collection pc ON pc.id = pay.payment_collection_id
            JOIN order_payment_collection opc ON opc.payment_collection_id = pc.id
           WHERE opc.order_id = o.id AND pay.captured_at IS NOT NULL) AS captured_payments,
         (SELECT count(*)::int FROM payment pay
            JOIN payment_collection pc ON pc.id = pay.payment_collection_id
            JOIN order_payment_collection opc ON opc.payment_collection_id = pc.id
           WHERE opc.order_id = o.id) AS payment_count,
         (SELECT bool_or(pc.status IN ('captured','partially_captured','authorized','completed'))
            FROM payment_collection pc
            JOIN order_payment_collection opc ON opc.payment_collection_id = pc.id
           WHERE opc.order_id = o.id) AS pc_settled,
         (SELECT count(*)::int FROM fulfillment f
            JOIN order_fulfillment of2 ON of2.fulfillment_id = f.id
           WHERE of2.order_id = o.id) AS fulfillment_count,
         (SELECT bool_or(f.shipped_at IS NOT NULL) FROM fulfillment f
            JOIN order_fulfillment of2 ON of2.fulfillment_id = f.id
           WHERE of2.order_id = o.id) AS any_shipped,
         (SELECT bool_or(f.delivered_at IS NOT NULL) FROM fulfillment f
            JOIN order_fulfillment of2 ON of2.fulfillment_id = f.id
           WHERE of2.order_id = o.id) AS any_delivered,
         (SELECT bool_or(f.canceled_at IS NOT NULL) FROM fulfillment f
            JOIN order_fulfillment of2 ON of2.fulfillment_id = f.id
           WHERE of2.order_id = o.id) AS any_fulfillment_canceled
       FROM "order" o
       LEFT JOIN order_summary os ON os.order_id = o.id
       LEFT JOIN customer cu ON cu.id = o.customer_id
       WHERE o.deleted_at IS NOT NULL
       ORDER BY o.deleted_at DESC, o.display_id DESC`
    )

    res.json({
      orders: rows.map((r: any) => {
        const payment_status =
          r.captured_payments > 0 || r.pc_settled
            ? "captured"
            : r.payment_count > 0
              ? "awaiting"
              : "not_paid"
        const fulfillment_status =
          r.fulfillment_count === 0
            ? "not_fulfilled"
            : r.any_delivered
              ? "fulfilled"
              : r.any_shipped
                ? "shipped"
                : r.any_fulfillment_canceled
                  ? "canceled"
                  : "partially_fulfilled"
        return {
          id: r.id,
          display_id: r.display_id,
          status: r.status,
          payment_status,
          fulfillment_status,
          email: r.email,
          currency_code: r.currency_code,
          total: Number(r.total || 0),
          customer: {
            id: r.customer_first_name ? null : null,
            first_name: r.customer_first_name,
            last_name: r.customer_last_name,
            email: r.email,
            has_account: false,
          },
          created_at: r.created_at,
          updated_at: r.updated_at,
          deleted_at: r.deleted_at,
        }
      }),
      count: rows.length,
      offset: 0,
      limit: rows.length,
    })
  } catch (err: any) {
    console.error("[G32 DELETED ORDERS ERROR]", err)
    res.status(500).json({ message: err?.message || "خطا در دریافت سفارش‌های حذف‌شده" })
  }
}