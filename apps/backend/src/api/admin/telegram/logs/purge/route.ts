import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { MODULES_MODULE } from "../../../../../modules/modules";

/**
 * POST /admin/telegram/logs/purge — پاک‌سازی لاگ‌های قدیمی‌تر از N روز (پیش‌فرض ۳۰)
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(MODULES_MODULE);
  const { days } = (req.body || {}) as { days?: number };
  const safeDays = Math.min(Math.max(Number(days) || 30, 1), 365);
  try {
    res.json(await service.purgeLogs(safeDays));
  } catch (err: any) {
    res.status(500).json({ message: String(err?.message || "خطا در پاک‌سازی لاگ‌ها") });
  }
}