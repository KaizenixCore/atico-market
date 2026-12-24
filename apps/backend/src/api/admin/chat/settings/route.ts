import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CHAT_MODULE } from "../../../../modules/chat"
import { resolveAiConfig } from "../../../../lib/chat/ai-responder"
import {
  CHAT_SETTINGS_DEFAULTS,
  ChatSettingsUpdateSchema,
  serializeChatSettings,
  zodIssues,
} from "./helpers"

/**
 * S2 — تنظیمات چت برای پنل ادمین.
 *
 *  - GET  /admin/chat/settings
 *    اگر ردیفی نباشد: 200 با مقادیر پیش‌فرض (بدون خطا) تا رفتار فعلی
 *    ویجت عوض نشود. خروجی serialize شده (بدون deleted_at/id).
 *
 *  - POST /admin/chat/settings
 *    zod: strict (کلید ناشناخته ⇒ 400) + partial (فقط فیلدهای ارسالی merge).
 *    قرارداد خطا مثل suppliers: { message, errors:[{path, message}] }.
 *    فقط از getChatSettings/saveChatSettings استفاده می‌شود (upsert در سرویس).
 *
 * احراز هویت: عضویت در namespace /admin ⇒ میدلور user فریم‌ورک (bearer ادمین).
 * مسیرهای موجود چت (conversations/...) دست‌نخورده‌اند.
 */

interface ChatSettingsServiceLike {
  getChatSettings(): Promise<Record<string, any> | null>
  saveChatSettings(data: Record<string, any>): Promise<Record<string, any> | null>
}

export async function GET(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  try {
    const service = req.scope.resolve(CHAT_MODULE) as ChatSettingsServiceLike
    const row = await service.getChatSettings?.()

    // has_api_key از همان resolveAiConfig (DB/env) خوانده می‌شود.
    const aiConfig = await resolveAiConfig(service)

    // ردیف نبود ⇒ پیش‌فرض‌ها (200، بدون خطا).
    if (!row) {
      res.status(200).json({
        chat_settings: { ...CHAT_SETTINGS_DEFAULTS, has_api_key: Boolean(aiConfig.apiKey) },
      })
      return
    }

    res.status(200).json({
      chat_settings: { ...serializeChatSettings(row), has_api_key: Boolean(aiConfig.apiKey) },
    })
  } catch (error) {
    console.error(
      "[admin/chat/settings GET] خطای پیش‌بینی‌نشده:",
      error instanceof Error ? error.message : String(error)
    )
    res.status(500).json({ message: "دریافت تنظیمات چت ناموفق بود." })
  }
}

export async function POST(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  const parsed = ChatSettingsUpdateSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({
      message: "دادهٔ تنظیمات چت نامعتبر است",
      errors: zodIssues(parsed.error),
    })
    return
  }

  try {
    const service = req.scope.resolve(CHAT_MODULE) as ChatSettingsServiceLike

    const saved = await service.saveChatSettings(
      parsed.data as Record<string, any>
    )

    res.status(200).json({ chat_settings: serializeChatSettings(saved) })
  } catch (error) {
    console.error(
      "[admin/chat/settings POST] خطای پیش‌بینی‌نشده:",
      error instanceof Error ? error.message : String(error)
    )
    res.status(500).json({ message: "ذخیرهٔ تنظیمات چت ناموفق بود." })
  }
}

/** PUT — جایگزین full/partial upsert برای دکمه «ذخیره تنظیمات» در پنل AI. */
export async function PUT(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  const parsed = ChatSettingsUpdateSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({
      message: "دادهٔ تنظیمات چت نامعتبر است",
      errors: zodIssues(parsed.error),
    })
    return
  }

  try {
    const service = req.scope.resolve(CHAT_MODULE) as ChatSettingsServiceLike

    const saved = await service.saveChatSettings(
      parsed.data as Record<string, any>
    )

    res.status(200).json({ chat_settings: serializeChatSettings(saved) })
  } catch (error) {
    console.error(
      "[admin/chat/settings PUT] خطای پیش‌بینی‌نشده:",
      error instanceof Error ? error.message : String(error)
    )
    res.status(500).json({ message: "ذخیرهٔ تنظیمات چت ناموفق بود." })
  }
}

/** POST /admin/chat/settings/probe — تست اتصال به AI (فقط دکمهٔ تست در پنل ادمین). */
