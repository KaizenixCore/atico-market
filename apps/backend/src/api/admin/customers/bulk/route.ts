import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { Pool } from "pg"

/**
 * G49 — POST /admin/customers/bulk  →  { ids: string[], action }
 *
 * Bulk endpoint for the customer list, mirroring the existing bulk convention
 * of POST /admin/content/blog/posts/bulk: `{ ids, action }` in, a per-item
 * `{ action, success, failed[], requested }` contract out.
 *
 *   delete  → SOFT delete: `deleted_at = now()`.
 *             ⛔ The row is NEVER removed from the database and every relation
 *             (orders, addresses, groups) stays untouched — a soft-deleted
 *             customer simply disappears from the default list and shows up
 *             under «حذف‌شده‌ها».
 *   restore → `deleted_at = NULL` (inverse of the above).
 *
 * There is deliberately NO `permanent`/hard-delete action for customers in
 * this ticket (the task forbids hard-deleting a customer record).
 *
 * Same raw `pg` Pool convention as the G32 order soft-delete/restore routes.
 */

type BulkAction = "delete" | "restore"

const ACTIONS: BulkAction[] = ["delete", "restore"]

const dbPool = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    "postgres://atico:atico_pass@localhost/medusa-my-medusa-store",
  max: 2,
})

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = (req.body || {}) as Record<string, unknown>
  const ids = Array.isArray(body.ids)
    ? body.ids.filter((id): id is string => typeof id === "string" && id.length > 0)
    : []
  const action = typeof body.action === "string" ? (body.action as BulkAction) : null

  if (ids.length === 0) {
    return res.status(400).json({ message: "هیچ مشتری‌ای انتخاب نشده است." })
  }
  if (!action || !ACTIONS.includes(action)) {
    return res.status(400).json({ message: `action باید یکی از ${ACTIONS.join("، ")} باشد.` })
  }

  try {
    const found = await dbPool.query(
      `SELECT id, deleted_at FROM customer WHERE id = ANY($1::text[])`,
      [ids]
    )
    const byId = new Map<string, any>(found.rows.map((row: any) => [row.id, row]))

    const targets: string[] = []
    const failed: Array<{ id: string; error: string }> = []

    for (const id of ids) {
      const row = byId.get(id)
      if (!row) {
        failed.push({ id, error: "مشتری یافت نشد." })
        continue
      }
      if (action === "delete") {
        if (row.deleted_at) {
          failed.push({ id, error: "این مشتری قبلاً حذف شده است." })
          continue
        }
      } else if (!row.deleted_at) {
        failed.push({ id, error: "این مشتری در حالت حذف‌شده نیست." })
        continue
      }
      targets.push(id)
    }

    let success = 0
    if (targets.length > 0) {
      const updated =
        action === "delete"
          ? await dbPool.query(
              `UPDATE customer SET deleted_at = now(), updated_at = now()
                WHERE id = ANY($1::text[]) AND deleted_at IS NULL
              RETURNING id`,
              [targets]
            )
          : await dbPool.query(
              `UPDATE customer SET deleted_at = NULL, updated_at = now()
                WHERE id = ANY($1::text[]) AND deleted_at IS NOT NULL
              RETURNING id`,
              [targets]
            )
      const updatedIds = new Set<string>(updated.rows.map((row: any) => row.id))
      for (const id of targets) {
        if (updatedIds.has(id)) success++
        else
          failed.push({
            id,
            error:
              action === "delete"
                ? "این مشتری قبلاً حذف شده است."
                : "این مشتری در حالت حذف‌شده نیست.",
          })
      }
    }

    res.json({ action, success, failed, requested: ids.length })
  } catch (err: any) {
    console.error("[G49 BULK CUSTOMERS ERROR]", err)
    res.status(500).json({ message: err?.message || "خطا در انجام عملیات گروهی مشتریان" })
  }
}
