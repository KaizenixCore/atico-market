import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CHAT_MODULE } from "../../../../../../modules/chat"
import { validateGuestToken } from "../../../../../../lib/chat/pure"
import { markCustomerTyping } from "../../../../../../lib/chat/typing"
import type { OwnedConversationRef } from "../../../../../../modules/chat/service"

/**
 * ATICO-CHAT-D — نشانگر «مشتری در حال تایپ» (POST).
 *
 * مسیر: POST /store/chat/conversations/:id/typing
 *
 * قرارداد مالکیت: دقیقاً مانند route پیام‌ها — فقط کوکی HttpOnly
 * atico_chat_guest_token در برابر guest_token ذخیره‌شده. نبود کوکی،
 * کوکی نامعتبر، گفتگوی ناموجود یا حذف‌شده همگی **404 یکنواخت** بدون
 * هیچ retry سمت سرور. body پذیرفته یا برگردانده نمی‌شود.
 *
 * اثر: مهر زمانی customer_at در حافظهٔ سرور (TTL شش ثانیه) ثبت
 * می‌شود؛ خواندن آن در پاسخ poll پنل ادمین (زیرگام D2) انجام می‌شود.
 * بدون DB، بدون migration، بدون dependency جدید.
 *
 * امنیت: هیچ فیلد حساس یا توکنی در پاسخ نیست؛ مقدار کوکی لاگ نمی‌شود.
 */

const COOKIE_NAME = "atico_chat_guest_token"
const NOT_FOUND_MESSAGE = "گفتگو یافت نشد."
const INVALID_ID_MESSAGE = "شناسهٔ گفتگو نامعتبر است."
const SERVER_ERROR_MESSAGE = "ثبت وضعیت تایپ ناموفق بود."

interface ChatOwnershipService {
  resolveOwnedConversation(args: {
    conversationId: string
    guestToken: string | null
  }): Promise<OwnedConversationRef | null>
}

/**
 * خواندن کوکی مهمان از header (الگوی route پیام‌ها). فقط مقدار را
 * برمی‌گرداند؛ محتوای کوکی هرگز لاگ نمی‌شود.
 */
function readGuestCookie(req: MedusaRequest): string | null {
  const header = (req.headers as Record<string, string | string[] | undefined>)
    ?.["cookie"]
  if (typeof header !== "string" || header.length === 0) return null
  for (const part of header.split(";")) {
    const idx = part.indexOf("=")
    if (idx === -1) continue
    if (part.slice(0, idx).trim() !== COOKIE_NAME) continue
    return part.slice(idx + 1).trim()
  }
  return null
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
    const service = req.scope.resolve(CHAT_MODULE) as ChatOwnershipService

    const cookieToken = readGuestCookie(req)
    const hasValidCookie =
      typeof cookieToken === "string" && validateGuestToken(cookieToken)
    if (!hasValidCookie) {
      res.status(404).json({ message: NOT_FOUND_MESSAGE })
      return
    }

    const owned = await service.resolveOwnedConversation({
      conversationId,
      guestToken: cookieToken,
    })
    if (!owned) {
      res.status(404).json({ message: NOT_FOUND_MESSAGE })
      return
    }

    markCustomerTyping(conversationId)
    res.status(200).json({ ok: true })
  } catch {
    // هیچ مقدار ورودی/کوکی در پاسخ یا لاگ قرار نمی‌گیرد.
    res.status(500).json({ message: SERVER_ERROR_MESSAGE })
  }
}
