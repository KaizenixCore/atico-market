import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { MODULES_MODULE } from "../../../../../modules/modules";

/**
 * DELETE /admin/telegram/queue/:id — حذف از صف
 */
export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(MODULES_MODULE);
  const { id } = req.params as { id: string };
  try {
    const result = await service.removeQueueItem(id);
    if (!result.removed) {
      return res.status(404).json({ message: "آیتم صف یافت نشد" });
    }
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ message: String(err?.message || "خطا در حذف") });
  }
}