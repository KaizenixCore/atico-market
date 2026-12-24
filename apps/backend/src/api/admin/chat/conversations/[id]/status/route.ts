import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CHAT_MODULE } from "../../../../../../modules/chat"

/**
 * ATICO-CHAT-OPS — عملیات وضعیت گفتگو برای پنل ادمین.
 *
 * مسیر: POST /admin/chat/conversations/:id/status   { action }
 * actionهای مجاز: "close" (پایان/حل‌شده) | "reopen" (بازگشایی)
 *                 | "delete" (حذف نرم) | "restore" (بازیابی نرم‌حذف)
 *
 * احراز هویت و مجوز: namespace `/admin` با میدلور user فریم‌ورک محافظت
 * می‌شود؛ فقط کاربر واردشدهٔ ادمین.
 *
 * کدهای پاسخ:
 *  - 200: موفق + { conversation: { id, status, deleted } }
 *  - 400: action نامعتبر یا انتقال نامعتبر (ALREADY_CLOSED / NOT_CLOSED)
 *  - 404: گفتگوی ناموجود (یا حذف‌شده برای close/reopen)
 *  - 409: RESTORE_CONFLICT — گفتگوی فعال دیگری با همین بازدیدکننده هست؛
 *         بدون هیچ تغییر داده.
 *
 * قواعد رفتاری (تثبیت‌شده در plan):
 *  - close = «حل‌شده»؛ مسدودکردن نیست: مشتری با پیام جدید گفتگو را اتمیک
 *    باز می‌کند (bumpConversationForCustomerMessage در سرویس).
 *  - حذف نرم در همهٔ مسیرهای store و مسیر عادی ادمین 404 می‌دهد؛ فهرست
 *    حذف‌شده‌ها و بازیابی فقط همین‌جاست (مسیر استثنای ادمین).
 *  - حذف دائمی وجود ندارد.
 *
 * امنیت: هیچ فیلد حساسی (guest_token، metadata) بازنمی‌گردد.
 */

const ACTIONS = ["close", "reopen", "delete", "restore"] as const
type Action = (typeof ACTIONS)[number]

const INVALID_ACTION_MESSAGE = "عملیات نامعتبر است."
const NOT_FOUND_MESSAGE = "گفتگو یافت نشد."
const SERVER_ERROR_MESSAGE = "عملیات روی گفتگو ناموفق بود."

function readAction(body: unknown): Action | null {
  const a = (body as { action?: unknown } | null)?.action
  return typeof a === "string" && (ACTIONS as readonly string[]).includes(a)
    ? (a as Action)
    : null
}

/** نگاشت کدهای خطای سرویس به HTTP status. */
function statusForCode(code: unknown): number {
  if (code === "NOT_FOUND") return 404
  if (code === "ALREADY_CLOSED" || code === "NOT_CLOSED") return 400
  if (code === "RESTORE_CONFLICT") return 409
  return 500
}

export async function POST(
  req: MedusaRequest,
  res: MedusaResponse
): Promise<void> {
  const conversationId = String(req.params?.id ?? "").trim()
  if (conversationId.length === 0) {
    res.status(400).json({ message: "شناسهٔ گفتگو نامعتبر است." })
    return
  }

  const action = readAction(req.body)
  if (!action) {
    res.status(400).json({ message: INVALID_ACTION_MESSAGE })
    return
  }

  try {
    const service = req.scope.resolve(CHAT_MODULE) as any

    let deleted = false
    switch (action) {
      case "close":
        await service.closeConversation({ conversationId })
        break
      case "reopen":
        await service.reopenConversation({ conversationId })
        break
      case "delete":
        await service.softDeleteConversation({ conversationId })
        deleted = true
        break
      case "restore":
        await service.restoreConversation({ conversationId })
        deleted = false
        break
    }

    // وضعیت نهایی برای پاسخ (پس از restore ردیف فعال است و filter عادی می‌بیندش).
    let status = action === "close" ? "closed" : "operator_active"
    try {
      const rows = await service.listChatConversations(
        { id: conversationId },
        { take: 1 }
      )
      if (rows?.[0]?.status) status = String(rows[0].status)
    } catch {
      // حذف‌شدهٔ تازه — همان deleted=true کافی است.
    }

    res.status(200).json({
      message: "عملیات با موفقیت انجام شد.",
      conversation: { id: conversationId, status, deleted },
    })
  } catch (error) {
    const code = (error as { code?: unknown })?.code
    const httpStatus = statusForCode(code)
    if (httpStatus !== 500) {
      const message =
        error instanceof Error && error.message.length > 0
          ? error.message
          : INVALID_ACTION_MESSAGE
      res.status(httpStatus).json({ message, code: String(code ?? "") })
      return
    }

    console.error(
      "[admin/chat/conversations/:id/status] خطای پیش‌بینی‌نشده:",
      error instanceof Error ? error.message : String(error)
    )
    res.status(500).json({ message: SERVER_ERROR_MESSAGE })
  }
}
