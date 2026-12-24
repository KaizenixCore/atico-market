import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
import { MODULES_MODULE } from "../../../../../modules/modules";

/**
 * POST /admin/telegram/queue/send-now
 * ارسال فوری همه‌ی آیتم‌های pending — همه از طریق publishProduct (Single Source).
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(MODULES_MODULE);
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY);
  try {
    const result = await service.dispatchDue(query, { limit: 50 });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ message: String(err?.message || "خطا در ارسال") });
  }
}