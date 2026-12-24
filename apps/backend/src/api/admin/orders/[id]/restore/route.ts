import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { Pool } from "pg"

/**
 * G32 — POST /admin/orders/:id/restore
 *
 * Soft-deleted orders (deleted_at NOT NULL, set by the built-in
 * POST /admin/orders/:id/archive workflow) are brought back to life:
 * deleted_at → NULL. The module service has no public `restoreOrders`,
 * so this uses the same raw `pg` pool convention as the G31 permanent
 * product route (`src/lib/best-sellers-ranking.ts`).
 *
 * No new dependency; the pool is local and small (max 2).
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
    if (!order.deleted_at) {
      return res.status(400).json({
        success: false,
        type: "not_deleted",
        message: "این سفارش در وضعیت حذف‌شده نیست تا بازیابی شود.",
      })
    }

    await dbPool.query(
      `UPDATE "order" SET deleted_at = NULL, updated_at = now() WHERE id = $1`,
      [id]
    )

    res.json({
      success: true,
      message: `سفارش #${order.display_id} با موفقیت بازیابی شد`,
      order_id: id,
    })
  } catch (err: any) {
    console.error("[G32 RESTORE ORDER ERROR]", err)
    res.status(500).json({
      success: false,
      message: err?.message || "خطا در بازیابی سفارش",
    })
  }
}