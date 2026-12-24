import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CHAT_MODULE } from "../../../../../../modules/chat"
import { markOperatorTyping } from "../../../../../../lib/chat/typing"

/**
 * ATICO-CHAT-D — نشانگر «اپراتور در حال تایپ» (POST).
 *
 * مسیر: POST /admin/chat/conversations/:id/typing
 *
 * احراز هویت: namespace `/admin` با میدلور user فریم‌ورک محافظت می‌شود؛
 * فقط کاربر واردشدهٔ ادمین. body پذیرفته یا برگردانده نمی‌شود.
 *
 * اعتبارسنجی وضعیت انتقال: گفتگو باید موجود و غیرحذف‌شده باشد
 * (لیست‌گیری با فیلتر نرم‌حذف framework). در غیر این صورت 404 بدون
 * هیچ retry. اثر: مهر زمانی operator_at در حافظهٔ سرور (TTL شش ثانیه)؛
 * خواندن آن در پاسخ poll ویجت (زیرگام D2) انجام می‌شود.
 *
 * امنیت: بدون DB/migration/dependency؛ هیچ فیلد حساس در پاسخ نیست.
 */

const NOT_FOUND_MESSAGE = "گفتگو یافت نشد."
const INVALID_ID_MESSAGE = "شناسهٔ گفتگو نامعتبر است."
const SERVER_ERROR_MESSAGE = "ثبت وضعیت تایپ ناموفق بود."

interface ChatTypingAdminService {
  listChatConversations(args: { id: string }): Promise<{ id: string }[]>
}

export async function POST(
  req: MedusaRequest,
  res: MedusaResponse
): Promise<void> {
  const conversationId = String(req.params?.id ?? "").trim()
  if (conversationId.length === 0) {
    res.status(400).json({ message: INVALID_ID_MESSAGE })
    return
  }

  try {
    const service = req.scope.resolve(CHAT_MODULE) as ChatTypingAdminService

    // فقط گفتگوی موجود و غیرحذف‌شده تایپ اپراتور را می‌پذیرد.
    const rows = await service.listChatConversations({ id: conversationId })
    if (!Array.isArray(rows) || rows.length === 0) {
      res.status(404).json({ message: NOT_FOUND_MESSAGE })
      return
    }

    markOperatorTyping(conversationId)
    res.status(200).json({ ok: true })
  } catch {
    res.status(500).json({ message: SERVER_ERROR_MESSAGE })
  }
}
