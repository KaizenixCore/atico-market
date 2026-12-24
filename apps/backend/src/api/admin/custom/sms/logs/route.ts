import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { SMS_MODULE } from "../../../../../modules/sms";

/**
 * G50 — GET /admin/custom/sms/logs?status=&limit=
 * آخرین رکوردهای sms_log برای تب «لاگ و تست» (حداکثر ۵۰).
 */
const VALID_STATUS = ["queued", "sent", "failed", "skipped"];

function toIso(value: unknown): string | null {
  if (!value) return null;
  try {
    const d = value instanceof Date ? value : new Date(String(value));
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  } catch {
    return null;
  }
}

export async function GET(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  try {
    const service = (req as any).scope?.resolve?.(SMS_MODULE);
    if (!service || typeof service.listSmsLogs !== "function") {
      res.status(500).json({ success: false, message: "ماژول پیامک در دسترس نیست." });
      return;
    }

    const statusRaw = typeof req.query?.status === "string" ? req.query.status : "";
    const limitRaw = Number(req.query?.limit);
    const take = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 50) : 50;

    const filters: Record<string, any> = {};
    if (statusRaw && VALID_STATUS.includes(statusRaw)) filters.status = statusRaw;

    const logs = await service.listSmsLogs(filters, { take, order: { created_at: "DESC" } });

    res.json({
      success: true,
      logs: (Array.isArray(logs) ? logs : []).map((log: any) => ({
        id: log.id,
        event_key: log.event_key,
        to: log.to,
        provider: log.provider,
        pattern_code: log.pattern_code,
        params: log.params || null,
        status: log.status,
        provider_message_id: log.provider_message_id,
        error_code: log.error_code,
        error_message: log.error_message,
        order_id: log.order_id,
        created_at: toIso(log.created_at),
      })),
    });
  } catch {
    res.status(500).json({ success: false, message: "خطا در دریافت لاگ‌های پیامک." });
  }
}
