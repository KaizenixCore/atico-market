import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CHAT_MODULE } from "../../../../../../modules/chat"

/**
 * ATICO-CHAT-P2 — علامت‌گذاری گفتگو به‌عنوان خوانده‌شده توسط اپراتور.
 *
 * مسیر: POST /admin/chat/conversations/:id/read
 *
 * احراز هویت و مجوز: namespace `/admin` با میدلور `user` فریم‌ورک محافظت
 * می‌شود؛ فقط کاربر واردشدهٔ ادمین. کوکی مهمان یا کلید انتشار پذیرفته نمی‌شوند.
 *
 * رفتار:
 *  - گفتگوی ناموجود → 404 یکنواخت.
 *  - موفق → 200؛ شمارنده unread_admin در دیتابیس صفر می‌شود (resetUnreadFor
 *    با reader=operator) و تا زمانی که مشتری پیام جدید نفرستد صفر می‌ماند.
 *  - گفتگوی بسته هم پذیرفته می‌شود: خواندنِ گفتگوی بسته مجاز است.
 *
 * امنیت: هیچ فیلد حساسی (guest_token، metadata) بازنمی‌گردد.
 */

const NOT_FOUND_MESSAGE = "گفتگو یافت نشد."
const MARKED_MESSAGE = "گفتگو به‌عنوان خوانده‌شده علامت خورد."
const SERVER_ERROR_MESSAGE = "علامت‌گذاری خوانده‌شده ناموفق بود."

export async function POST(
  req: MedusaRequest,
  res: MedusaResponse
): Promise<void> {
  const conversationId = String(req.params?.id ?? "").trim()
  if (conversationId.length === 0) {
    res.status(400).json({ message: "شناسهٔ گفتگو نامعتبر است." })
    return
  }

  try {
    const service = req.scope.resolve(CHAT_MODULE) as any

    let conversation: Record<string, any> | null = null
    try {
      conversation = await service.retrieveChatConversation(conversationId)
    } catch {
      conversation = null
    }
    if (!conversation) {
      res.status(404).json({ message: NOT_FOUND_MESSAGE })
      return
    }

    await service.resetUnreadFor({
      conversationId,
      reader: "operator",
    })

    res.status(200).json({ message: MARKED_MESSAGE })
  } catch (error) {
    console.error(
      "[admin/chat/conversations/:id/read] خطای پیش‌بینی‌نشده:",
      error instanceof Error ? error.message : String(error)
    )
    res.status(500).json({ message: SERVER_ERROR_MESSAGE })
  }
}
