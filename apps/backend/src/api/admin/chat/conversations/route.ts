import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CHAT_MODULE } from "../../../../modules/chat"
import { isCustomerTyping } from "../../../../lib/chat/typing"
import { markOperatorSeen } from "../../../../lib/chat/presence"

/**
 * ATICO-CHAT-P2 — فهرست گفتگوهای چت برای پنل ادمین (فقط خواندن).
 *
 * مسیر: GET /admin/chat/conversations?limit=&offset=
 *
 * احراز هویت و مجوز:
 *  - این مسیر در namespace `/admin` است؛ فریم‌ورک روی کل namespace
 *    میدلور `user` (bearer/session/api-key) را اعمال می‌کند، بنابراین
 *    فقط کاربر واردشدهٔ ادمین دسترسی دارد. کلید انتشار (x-publishable-api-key)
 *    و کوکی مهمان atico_chat_guest_token اینجا هیچ نقشی ندارند و
 *    جایگزین احراز هویت اپراتور نیستند.
 *
 * پاسخ:
 *   { conversations: AdminConversationSummary[], offset, limit, has_more }
 *   ترتیب پایدار: last_message_at نزولی، سپس created_at نزولی، سپس id.
 *
 * امنیت: guest_token، metadata و هیچ فیلد داخلی دیگری بازگردانده
 * نمی‌شود؛ فقط فیلدهای لازم برای نمایش در پنل.
 */

const MAX_LIMIT = 100
const DEFAULT_LIMIT = 50

interface AdminConversationSummary {
  id: string
  status: string
  subject: string | null
  display_name: string
  is_guest: boolean
  unread: number
  last_message_at: string | null
  last_message_preview: string | null
  last_message_role: string | null
  /** آیا مشتریِ همین گفتگو داخل TTL تایپ می‌کند؟ (از حافظهٔ سرور) */
  typing_customer: boolean
  /** فقط در نمای حذف‌شده‌ها پر می‌شود. */
  deleted_at?: string | null
}

/** پیش‌نمایش متنی آخرین پیام (همان منطق previewMessage ماژول). */
function previewOf(content: unknown): string {
  const text = typeof content === "string" ? content.trim() : ""
  if (!text) return ""
  const max = 60
  return text.length <= max ? text : text.slice(0, max).trimEnd() + "…"
}

function toIso(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString()
  if (typeof value === "string") return value
  return null
}

/** نام نمایشی گفتگو بدون افشای توکن یا فیلد حساس. */
function displayNameOf(row: Record<string, any>): {
  displayName: string
  isGuest: boolean
} {
  const guestName = typeof row.guest_display_name === "string" ? row.guest_display_name.trim() : ""
  const hasCustomer = typeof row.customer_id === "string" && row.customer_id.length > 0
  if (guestName) return { displayName: guestName, isGuest: !hasCustomer }
  return { displayName: hasCustomer ? "مشتری ثبت‌شده" : "مهمان", isGuest: !hasCustomer }
}

export async function GET(
  req: MedusaRequest,
  res: MedusaResponse
): Promise<void> {
  // S6-P1 — حضور اپراتور: هر poll ادمین (این route) آخرین دیده‌شدن را ثبت
  // می‌کند؛ فقط در حافظهٔ سرور — پاسخ ادمین هیچ تغییری نمی‌کند.
  markOperatorSeen()
  const rawLimit = Number(req.query?.limit ?? DEFAULT_LIMIT)
  const rawOffset = Number(req.query?.offset ?? 0)
  const limit = Math.min(
    Math.max(Number.isInteger(rawLimit) ? rawLimit : DEFAULT_LIMIT, 1),
    MAX_LIMIT
  )
  const offset = Math.max(Number.isInteger(rawOffset) ? rawOffset : 0, 0)
  const statusFilter = String(req.query?.status ?? "").trim()

  try {
    const service = req.scope.resolve(CHAT_MODULE) as any

    // ── نمای حذف‌شده‌ها (فقط ادمین، برای بازیابی) ─────────────────
    // ردیف‌های نرم‌حذف‌شده که در مسیر عادی هرگز دیده نمی‌شوند. هیچ فیلد
    // حساسی (guest_token، metadata) برنمی‌گردد. پیام‌های این گفتگوها
    // هم نرم‌حذف‌شده‌اند؛ پیش‌نمایش صادقانه null است (نه ساختگی).
    if (statusFilter === "deleted") {
      const rows = await service.listDeletedConversations({ limit: limit + 1, offset })
      const list = Array.isArray(rows) ? rows : []
      const hasMore = list.length > limit
      const page = hasMore ? list.slice(0, limit) : list

      const conversations: AdminConversationSummary[] = page.map(
        (row: Record<string, any>) => {
          const { displayName, isGuest } = displayNameOf(row)
          return {
            id: String(row?.id ?? ""),
            status: typeof row?.status === "string" ? row.status : "closed",
            subject: typeof row?.subject === "string" ? row.subject : null,
            display_name: displayName,
            is_guest: isGuest,
            unread: 0,
            last_message_at: toIso(row?.last_message_at),
            last_message_preview: null,
            last_message_role: null,
            // نمای حذف‌شده: تایپ معنا ندارد؛ صادقانه false (بدون ساختن وضعیت).
            typing_customer: false,
            deleted_at: toIso(row?.deleted_at),
          }
        }
      )

      res.status(200).json({
        conversations,
        offset,
        limit,
        has_more: hasMore,
        view: "deleted",
      })
      return
    }

    // یک ردیف بیشتر برای تشخیص وجود صفحهٔ بعد (بدون شمارش کل).
    const rows = await service.listChatConversations(
      {},
      {
        take: limit + 1,
        skip: offset,
        order: { last_message_at: "DESC", created_at: "DESC", id: "DESC" },
      }
    )
    const list = Array.isArray(rows) ? rows : []
    const hasMore = list.length > limit
    const page = hasMore ? list.slice(0, limit) : list
    const ids = page.map((c: Record<string, any>) => String(c?.id ?? ""))
      .filter((id: string) => id.length > 0)

    // آخرین پیام هر گفتگو در یک کوئری جداگانه (بدون N+1).
    const previews = new Map<
      string,
      { preview: string | null; role: string | null }
    >()
    if (ids.length > 0) {
      const messages = await service.listChatMessages(
        { conversation_id: { $in: ids } },
        {
          // پنج برابر اندازهٔ صفحه برای پوشش بدترین حالت (همهٔ پیام‌ها
          // از یک گفتگو باشند)؛ ترتیب نزولی است تا اولی = آخرین.
          take: Math.min(ids.length * 20, 1000),
          order: { created_at: "DESC", id: "DESC" },
        }
      )
      for (const message of Array.isArray(messages) ? messages : []) {
        const conversationId = String(
          (message as Record<string, any>)?.conversation_id ?? ""
        )
        if (!conversationId || previews.has(conversationId)) continue
        const row = message as Record<string, any>
        previews.set(conversationId, {
          preview: previewOf(row.content),
          role: typeof row.role === "string" ? row.role : null,
        })
      }
    }

    const conversations: AdminConversationSummary[] = page.map(
      (row: Record<string, any>) => {
        const id = String(row?.id ?? "")
        const preview = previews.get(id)
        const { displayName, isGuest } = displayNameOf(row)
        return {
          id,
          status: typeof row?.status === "string" ? row.status : "awaiting_operator",
          subject: typeof row?.subject === "string" ? row.subject : null,
          display_name: displayName,
          is_guest: isGuest,
          unread: Number(row?.unread_admin ?? 0) || 0,
          last_message_at: toIso(row?.last_message_at),
          last_message_preview: preview?.preview ?? null,
          last_message_role: preview?.role ?? null,
          // نشانگر «مشتری در حال نوشتن» از حافظهٔ سرور (TTL شش ثانیه).
          typing_customer: isCustomerTyping(id),
        }
      }
    )

    res.status(200).json({
      conversations,
      offset,
      limit,
      has_more: hasMore,
    })
  } catch (error) {
    // هیچ مقدار حساسی لاگ نمی‌شود.
    console.error(
      "[admin/chat/conversations] خطای پیش‌بینی‌نشده:",
      error instanceof Error ? error.message : String(error)
    )
    res.status(500).json({ message: "دریافت فهرست گفتگوها ناموفق بود." })
  }
}
