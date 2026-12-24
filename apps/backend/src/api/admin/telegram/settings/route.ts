import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { MODULES_MODULE } from "../../../../modules/modules";

/**
 * GET /admin/telegram/settings — تنظیمات ماژول (بدون توکن/سکرت؛ فقط وضعیت وجود آن‌ها)
 * PUT /admin/telegram/settings — ذخیره‌ی تنظیمات (channel، auto_send، schedule، ...)
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(MODULES_MODULE);
  res.json(await service.getPublicSettings());
}

export async function PUT(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(MODULES_MODULE);
  try {
    const body = (req.body || {}) as Record<string, unknown>;
    if (body.schedule && typeof body.schedule === "object") {
      const s = body.schedule as Record<string, unknown>;
      if (s.times && !Array.isArray(s.times)) {
        return res.status(400).json({ message: "schedule.times باید آرایه‌ای از ساعت‌ها باشد" });
      }
    }
    await service.saveTelegramConfig(body);
    res.json(await service.getPublicSettings());
  } catch (err: any) {
    res.status(500).json({ message: String(err?.message || "خطا در ذخیره تنظیمات") });
  }
}