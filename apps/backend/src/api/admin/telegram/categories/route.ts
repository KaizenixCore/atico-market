import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { MODULES_MODULE } from "../../../../modules/modules";

/**
 * GET  /admin/telegram/categories — دسته‌بندی‌های فعال برای ارسال
 * PUT  /admin/telegram/categories — فعال/غیرفعال کردن یک دسته
 *   body: { category_id: string, name: string, enabled: boolean }
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(MODULES_MODULE);
  const categories = await service.getCategoryToggles();
  res.json({ categories });
}

export async function PUT(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(MODULES_MODULE);
  const body = (req.body || {}) as {
    category_id?: string;
    name?: string;
    enabled?: boolean;
  };
  if (!body.category_id || typeof body.category_id !== "string") {
    return res.status(400).json({ message: "category_id الزامی است" });
  }
  try {
    const categories = await service.setCategoryToggle(
      body.category_id,
      String(body.name || body.category_id),
      Boolean(body.enabled)
    );
    res.json({ categories });
  } catch (err: any) {
    res.status(500).json({ message: String(err?.message || "خطا در تغییر وضعیت دسته") });
  }
}