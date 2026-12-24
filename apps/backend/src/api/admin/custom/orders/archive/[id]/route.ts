import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { updateOrderWorkflow } from "@medusajs/core-flows"

/**
 * ============================================================
 * POST /admin/custom/orders/archive/:id
 *
 * Archive (soft-delete) an order via metadata flag.
 *
 * Medusa v2 does NOT support hard-deleting orders, and the
 * built-in POST /admin/orders/:id/archive endpoint only works
 * for orders in certain statuses.
 *
 * This endpoint sets `metadata.archived: true` using the
 * standard updateOrderWorkflow, so it works for ALL order statuses.
 * ============================================================
 */

export async function POST(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
): Promise<void> {
  try {
    const { id } = req.params

    if (!id) {
      res.status(400).json({
        success: false,
        error: "شناسه سفارش ارسال نشده است",
      })
      return
    }

    // Use the standard updateOrderWorkflow to set archive metadata
    await updateOrderWorkflow(req.scope).run({
      input: {
        id,
        user_id: req.auth_context.actor_id,
        metadata: {
          archived: true,
          archived_at: new Date().toISOString(),
        },
      },
    })

    res.json({
      success: true,
      message: "سفارش با موفقیت حذف شد",
    })
  } catch (error: any) {
    console.error("[CUSTOM ARCHIVE ORDER ERROR]", error)

    if (error?.type === "not_found") {
      res.status(404).json({
        success: false,
        error: "سفارش مورد نظر یافت نشد",
      })
      return
    }

    res.status(500).json({
      success: false,
      error: error?.message || "خطا در حذف سفارش",
    })
  }
}
