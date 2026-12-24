import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { Pool } from "pg"

/**
 * G49 — GET /admin/customers/deleted
 *
 * The built-in GET /admin/customers list hides soft-deleted rows (the customer
 * model carries `deleted_at` since Migration20240124154000 and the read filter
 * is `deleted_at IS NULL`), so the «حذف‌شده‌ها» tab needs its own read — the
 * exact same reason G32 added GET /admin/orders/deleted.
 *
 * Response shape is IDENTICAL to the core list (`{ customers, count, offset,
 * limit }`) so the admin CustomersPage/DataTable render unchanged:
 *   - `hide` filters nothing extra: only rows with `deleted_at IS NOT NULL`
 *     are returned, newest deletion first;
 *   - `q`          → name / phone / email search (ILIKE),
 *   - `limit`      → rows per page (products/orders convention), default 1000,
 *                    capped at 1000; `page_size` is accepted as an alias,
 *   - `offset`     → skip.
 * `orders_count` is computed from the live `order` table so the existing
 * «تعداد سفارش» column and the drawer keep working for deleted customers —
 * ⛔ nothing here deletes or touches an order, it only counts them.
 *
 * Same raw `pg` Pool convention as src/api/admin/orders/deleted/route.ts.
 */

const dbPool = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    "postgres://atico:atico_pass@localhost/medusa-my-medusa-store",
  max: 2,
})

const MAX_LIMIT = 1000
const DEFAULT_LIMIT = 1000

function toInt(value: unknown, fallback: number): number {
  const n = Number.parseInt(String(value ?? ""), 10)
  return Number.isFinite(n) ? n : fallback
}

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  try {
    const query = (req.query || {}) as Record<string, any>
    const q = typeof query.q === "string" ? query.q.trim() : ""
    // `page_size` is an alias so a probe/consumer can ask for either name.
    const requested = query.page_size ?? query.limit
    let limit = toInt(requested, DEFAULT_LIMIT)
    if (limit <= 0) limit = DEFAULT_LIMIT
    if (limit > MAX_LIMIT) limit = MAX_LIMIT
    let offset = toInt(query.offset, 0)
    if (offset < 0) offset = 0

    const params: any[] = []
    const where: string[] = ["c.deleted_at IS NOT NULL"]
    if (q) {
      params.push(`%${q}%`)
      where.push(
        `(c.first_name ILIKE $${params.length} OR c.last_name ILIKE $${params.length} OR c.phone ILIKE $${params.length} OR c.email ILIKE $${params.length})`
      )
    }
    const whereSql = where.join(" AND ")

    const countRes = await dbPool.query(
      `SELECT count(*)::int AS count FROM customer c WHERE ${whereSql}`,
      params
    )
    const count = Number(countRes.rows[0]?.count || 0)

    const rowsRes = await dbPool.query(
      `SELECT
         c.id,
         c.email,
         c.first_name,
         c.last_name,
         c.phone,
         c.has_account,
         c.metadata,
         c.created_at,
         c.updated_at,
         c.deleted_at,
         (SELECT count(*)::int FROM "order" o WHERE o.customer_id = c.id) AS orders_count
       FROM customer c
       WHERE ${whereSql}
       ORDER BY c.deleted_at DESC, c.created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    )

    res.json({
      // G49.1 — `order_count` is the same value under the name the ticket (and
      // the hard-delete contract) uses; `orders_count` is kept for the admin
      // mapper that already reads it.
      customers: rowsRes.rows.map((row: any) => ({
        ...row,
        order_count: Number(row.orders_count || 0),
      })),
      count,
      offset,
      limit,
    })
  } catch (err: any) {
    console.error("[G49 DELETED CUSTOMERS ERROR]", err)
    res.status(500).json({ message: err?.message || "خطا در دریافت مشتریان حذف‌شده" })
  }
}
