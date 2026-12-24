import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CHAT_MODULE } from "../../../../modules/chat"
import { computeIsOpenNow } from "../../../../lib/chat/pure"
import { CHAT_SETTINGS_DEFAULTS } from "../../../admin/chat/settings/helpers"

/**
 * S3 — تنظیمات عمومی چت برای ویجت storefront.
 *
 * مسیر: GET /store/chat/settings
 *
 * فقط فیلدهای عمومی برمی‌گردد (بدون id/created_at/updated_at/deleted_at):
 *   is_enabled, welcome_message, offline_message, business_hours,
 *   contact_phone, social_links, timezone, is_open_now
 *
 * - نبود ردیف ⇒ پیش‌فرض‌ها + is_open_now:true (بدون خطا؛ رفتار فعلی ویجت
 *   عوض نمی‌شود چون storefront هنوز این endpoint را مصرف نمی‌کند).
 * - is_open_now توسط computeIsOpenNow خالص (lib/chat/pure) محاسبه می‌شود.
 * - هدر Cache-Control: public, max-age=30 (الگوی کش عمومی site-settings).
 * - احراز هویت: مثل /store/site-settings نیازی به bearer ندارد؛ کلید
 *   publishable هم برای این route لازم نیست (بدون میدلور اختصاصی).
 */

interface ChatSettingsServiceLike {
  getChatSettings(): Promise<Record<string, any> | null>
}

/** خروجی عمومی — عمداً فیلدهای internal حذف شده‌اند. */
function serializePublic(
  row: Record<string, any> | null
): Record<string, unknown> {
  const base = row ?? {}
  return {
    is_enabled: base.is_enabled === undefined || base.is_enabled === null
      ? CHAT_SETTINGS_DEFAULTS.is_enabled
      : base.is_enabled !== false,
    welcome_message:
      typeof base.welcome_message === "string" ? base.welcome_message : null,
    offline_message:
      typeof base.offline_message === "string" ? base.offline_message : null,
    business_hours:
      base.business_hours && typeof base.business_hours === "object"
        ? base.business_hours
        : null,
    contact_phone:
      typeof base.contact_phone === "string" ? base.contact_phone : null,
    social_links: Array.isArray(base.social_links) ? base.social_links : [],
    timezone:
      typeof base.timezone === "string" && base.timezone.length > 0
        ? base.timezone
        : CHAT_SETTINGS_DEFAULTS.timezone,
  }
}

export async function GET(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  try {
    const service = req.scope.resolve(CHAT_MODULE) as ChatSettingsServiceLike
    const row = await service.getChatSettings()

    const publicSettings = serializePublic(row)
    const is_open_now = computeIsOpenNow(
      publicSettings as { is_enabled?: unknown; timezone?: unknown; business_hours?: unknown },
      new Date()
    )

    res.setHeader("Cache-Control", "public, max-age=30")
    res.status(200).json({ chat_settings: { ...publicSettings, is_open_now } })
  } catch (error) {
    console.error(
      "[store/chat/settings GET] خطای پیش‌بینی‌نشده:",
      error instanceof Error ? error.message : String(error)
    )
    res.status(500).json({ message: "دریافت تنظیمات چت ناموفق بود." })
  }
}
