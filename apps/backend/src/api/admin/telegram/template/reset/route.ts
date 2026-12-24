import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { MODULES_MODULE } from "../../../../../modules/modules";

/**
 * POST /admin/telegram/template/reset — بازگردانی قالب و دکمه‌ها به seed پیش‌فرض
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(MODULES_MODULE);
  try {
    const tpl = await service.resetPostTemplate();
    res.json({ ok: true, template: tpl });
  } catch (err: any) {
    res.status(500).json({ message: String(err?.message || "خطا در بازگردانی") });
  }
}