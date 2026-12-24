import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MODULES_MODULE } from "../../../modules/modules"

/**
 * GET /admin/modules
 *
 * لیست همهٔ ماژول‌ها (soft-deleted به‌صورت خودکار حذف شده‌اند).
 * احراز هویت ادمین توسط مدوسا؛ preflight OPTIONS توسط middlewares.ts.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(MODULES_MODULE)
  const modules = await service.getModules()
  res.json({ modules, count: modules.length })
}