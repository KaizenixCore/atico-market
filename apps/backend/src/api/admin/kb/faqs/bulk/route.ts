import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import {
  KB_MODULE,
  bulkUpdateActive,
  bulkDelete,
  resolveManualIds,
} from "../../../../../lib/kb/faq-admin"

/**
 * POST /admin/kb/faqs/bulk
 * Body: { action: "delete" | "activate" | "deactivate", ids: string[] }
 *
 * Only source="manual" documents are affected. Product documents and missing
 * ids are reported in `skipped`. Max 100 ids per request.
 */
export const POST = async (req: MedusaRequest, res: MedusaResponse) => {
  const body = (req.body ?? {}) as { ids?: unknown; action?: unknown }
  const action = typeof body.action === "string" ? body.action : null

  if (!Array.isArray(body.ids) || body.ids.length === 0) {
    return res.status(400).json({ message: "ids الزامی است" })
  }
  const ids = body.ids.filter((id): id is string => typeof id === "string" && id.length > 0)
  if (ids.length === 0) {
    return res.status(400).json({ message: "ids معتبری ارسال نشده است" })
  }
  if (ids.length > 100) {
    return res.status(400).json({ message: "حداکثر ۱۰۰ مورد در هر عملیات مجاز است" })
  }
  if (!action || !["delete", "activate", "deactivate"].includes(action)) {
    return res.status(400).json({ message: "action نامعتبر است" })
  }

  const { manual, skipped } = await resolveManualIds(ids)

  let affected = 0
  if (manual.length) {
    if (action === "delete") {
      affected = await bulkDelete(manual)
    } else {
      affected = await bulkUpdateActive(manual, action === "activate")
    }
  }

  res.json({ affected, skipped })
}
