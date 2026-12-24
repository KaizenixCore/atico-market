import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { MODULES_MODULE } from "../../../../../../modules/modules";

/**
 * POST /admin/telegram/queue/:id/delete-from-channel
 * حذف پیامِ ارسال‌شده از کانال (در صورت پشتیبانی Bot API و ادمین بودن بات).
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(MODULES_MODULE);
  const { id } = req.params as { id: string };
  try {
    await service.deleteFromChannel(id);
    res.json({ success: true });
  } catch (err: any) {
    res.status(400).json({ message: String(err?.message || "حذف از کانال ناموفق بود") });
  }
}