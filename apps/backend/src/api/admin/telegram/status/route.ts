import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { MODULES_MODULE } from "../../../../modules/modules";

/**
 * GET /admin/telegram/status
 * وضعیت اتصال به Bot API/رله — سبک و با کش ۶۰ ثانیه سمت سرویس (نه polling مداوم).
 * احراز هویت ادمین توسط مدوسا (route پیش‌فرند admin) انجام می‌شود.
 * Preflight OPTIONS توسط middlewares.ts هندل می‌شود (بدون نیاز به AUTHENTICATE).
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(MODULES_MODULE);
  res.json(await service.getTelegramStatus(false));
}