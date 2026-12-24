import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { MODULES_MODULE } from "../../../../modules/modules";

/**
 * GET /admin/telegram/logs — لاگ سبک رویدادهای مهم (پیسجین‌شده + فیلتر نوع)
 * auth توسط مدوسا؛ preflight OPTIONS توسط middlewares.ts.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(MODULES_MODULE);
  const { limit, offset, eventType } = (req.query || {}) as {
    limit?: string;
    offset?: string;
    eventType?: string;
  };
  res.json(
    await service.listLogs({
      limit: Number(limit) || 20,
      offset: Number(offset) || 0,
      eventType: eventType || "all",
    })
  );
}

/**
 * F13.5 P3.1 — DELETE /admin/telegram/logs
 * body: { mode: 'older_than'|'all'|'by_type', days?, event_type? }
 * همیشه { deleted, remaining } واقعی برمی‌گرداند.
 */
export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(MODULES_MODULE);
  const { mode, days, event_type } = (req.body || {}) as { mode?: string; days?: number; event_type?: string };
  try {
    const result = await service.deleteLogs({ mode, days: Number(days), event_type });
    res.json({ deleted: result.deleted, remaining: result.remaining, mode: result.mode });
  } catch (err: any) {
    res.status(500).json({ message: String(err?.message || "خطا در حذف لاگ‌ها") });
  }
}