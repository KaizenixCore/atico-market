import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { Pool } from "pg"

/**
 * G49.1 — GET /admin/customers/order-counts?ids=cus_1,cus_2
 *
 * The core `GET /admin/customers` list does NOT return an order count, which
 * is why the «تعداد سفارش» column of the admin customers page always showed
 * ۰ (the field was simply missing from the response).
 *
 * This route counts the orders per customer with ONE grouped `COUNT(*)` on the
 * direct relation `"order".customer_id` (index `IDX_order_customer_id`) for the
 * requested ids only — the admin page sends the ids it actually displays, so
 * the whole `order` table is never scanned per render.
 *
 * Soft-deleted orders COUNT as well: the number is used both for the column and
 * for the hard-delete guard, and a deleted order is still a financial document.
 *
 * Response: `{ counts: { <customer_id>: number }, requested: N }`
 *
 * Same raw `pg` Pool convention as `orders/deleted/route.ts`.
 */

const dbPool = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    "postgres://atico:atico_pass@localhost/medusa-my-medusa-store",
  max: 2,
})

/** `?ids=a,b` or `?ids=a&ids=b` or `?ids[]=a&ids[]=b` — all three work. */
function parseIds(query: Record<string, any>): string[] {
  const raw = query.ids ?? query["ids[]"] ?? query.id
  const list = Array.isArray(raw) ? raw : String(raw ?? "").split(",")
  return Array.from(
    new Set(
      list
        .map((id) => String(id ?? "").trim())
        .filter((id) => id.length > 0)
    )
  )
}

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  try {
    const ids = parseIds((req.query || {}) as Record<string, any>).slice(0, 1000)
    if (ids.length === 0) {
      return res.json({ counts: {}, requested: 0 })
    }

    const { rows } = await dbPool.query(
      `SELECT customer_id, count(*)::int AS order_count
         FROM "order"
        WHERE customer_id = ANY($1::text[])
        GROUP BY customer_id`,
      [ids]
    )

    const counts: Record<string, number> = {}
    for (const id of ids) counts[id] = 0
    for (const row of rows) counts[row.customer_id] = Number(row.order_count || 0)

    res.json({ counts, requested: ids.length })
  } catch (err: any) {
    console.error("[G49.1 CUSTOMER ORDER COUNTS ERROR]", err)
    res.status(500).json({ message: err?.message || "خطا در شمارش سفارش‌های مشتریان" })
  }
}
