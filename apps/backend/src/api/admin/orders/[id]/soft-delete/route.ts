import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { Pool } from "pg"

/**
 * G32 — POST /admin/orders/:id/soft-delete
 *
 * Soft-delete (sets `deleted_at`) an order regardless of its status.
 * The built-in POST /admin/orders/:id/archive REFUSES completed, canceled
 * and draft orders (verified live: "cannot be archived"), so this custom
 * endpoint is needed for the bulk/row «حذف» action to work on every order.
 * Same raw `pg` convention as the G31 permanent product route.

 * The order leaves the default list instantly (the core list hides deleted
 * rows) and appears in the «حذف‌شده‌ها» tab.
 */

const dbPool = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    "postgres://atico:atico_pass@localhost/medusa-my-medusa-store",
  max: 2,
})

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const { id } = req.params as { id: string }
  if (!id) {
    return res.status(400).json({ success: false, message: "شناسه سفارش ارسال نشده است" })
  }

  try {
    const found = await dbPool.query(
      `SELECT id, display_id, deleted_at FROM "order" WHERE id = $1`,
      [id]
    )
    const order = found.rows[0]
    if (!order) {
      return res.status(404).json({ success: false, message: "سفارش یافت نشد" })
    }
    if (order.deleted_at) {
      return res.status(400).json({
        success: false,
        type: "already_deleted",
        message: "این سفارش قبلاً حذف شده است.",
      })
    }

    await dbPool.query(
      `UPDATE "order" SET deleted_at = now(), updated_at = now() WHERE id = $1`,
      [id]
    )

    res.json({
      success: true,
      message: `سفارش #${order.display_id} با موفقیت حذف شد`,
      order_id: id,
    })
  } catch (err: any) {
    console.error("[G32 SOFT DELETE ORDER ERROR]", err)
    res.status(500).json({
      success: false,
      message: err?.message || "خطا در حذف سفارش",
    })
  }
}