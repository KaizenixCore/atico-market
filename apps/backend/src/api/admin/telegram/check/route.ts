import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { MODULES_MODULE } from "../../../../modules/modules";

/**
 * POST /admin/telegram/check
 * تست اتصال با اجرای getMe به صورت on-demand (کش را force می‌کند).
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(MODULES_MODULE);
  try {
    const result = await service.testTelegramConnection();
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ message: String(err?.message || "خطا در تست اتصال") });
  }
}