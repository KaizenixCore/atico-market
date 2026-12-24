import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CHAT_MODULE } from "../../../../../../modules/chat"

/**
 * ATICO-CHAT-P2 — پیام‌های یک گفتگو برای پنل ادمین (فقط خواندن).
 *
 * مسیر: GET /admin/chat/conversations/:id/messages?limit=&offset=
 *
 * احراز هویت و مجوز:
 *  - namespace `/admin` توسط فریم‌ورک با میدلور `user` محافظت می‌شود؛
 *    فقط کاربر ادمین (bearer/session/api-key) دسترسی دارد. کوکی مهمان
 *    یا کلید انتشار به‌عنوان جایگزین مجوز اپراتور پذیرفته نمی‌شوند.
 *  - برخلاف مسیر فروشگاه، اینجا مالکیت گفتگو محدود نمی‌شود: اپراتور
 *    مسئول پاسخ‌گویی به همهٔ گفتگوهاست.
 *
 * پاسخ:
 *   {
 *     conversation: { id, status, subject, ... },   // خلاصهٔ گفتگو
 *     messages: [{ id, role, content, status, created_at }],
 *     pagination: { limit, offset, has_more }
 *   }
 *   ترتیب پیام‌ها: created_at ASC سپس id ASC.
 *
 * امنیت: guest_token و metadata بازنگردانده می‌شوند.
 */

const MAX_LIMIT = 100
const DEFAULT_LIMIT = 50
const NOT_FOUND_MESSAGE = "گفتگو یافت نشد."
const INVALID_ID_MESSAGE = "شناسهٔ گفتگو نامعتبر است."
const SERVER_ERROR_MESSAGE = "دریافت پیام‌ها ناموفق بود."

interface AdminMessageRow {
  id: string
  role: string
  content: string
  status: string
  created_at: string | null
}

interface AdminConversationSummary {
  id: string
  status: string
  subject: string | null
  guest_display_name: string
  is_guest: boolean
  created_at: string | null
  last_message_at: string | null
}

function toIso(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString()
  if (typeof value === "string") return value
  return null
}

function toMessageRow(row: Record<string, any>): AdminMessageRow {
  return {
    id: String(row?.id ?? ""),
    role: typeof row?.role === "string" ? row.role : "customer",
    content: typeof row?.content === "string" ? row.content : "",
    status: typeof row?.status === "string" ? row.status : "sent",
    created_at: toIso(row?.created_at),
  }
}

export async function GET(
  req: MedusaRequest,
  res: MedusaResponse
): Promise<void> {
  const conversationId = String(req.params?.id ?? "").trim()
  if (conversationId.length === 0) {
    res.status(400).json({ message: INVALID_ID_MESSAGE })
    return
  }

  const rawLimit = Number(req.query?.limit ?? DEFAULT_LIMIT)
  const rawOffset = Number(req.query?.offset ?? 0)
  const limit = Math.min(
    Math.max(Number.isInteger(rawLimit) ? rawLimit : DEFAULT_LIMIT, 1),
    MAX_LIMIT
  )
  const offset = Math.max(Number.isInteger(rawOffset) ? rawOffset : 0, 0)

  try {
    const service = req.scope.resolve(CHAT_MODULE) as any

    // گفتگوی ناموجود → 404 یکنواخت (بدون افشای جزئیات).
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

    const rows = await service.listChatMessages(
      { conversation_id: conversationId },
      {
        take: limit + 1,
        skip: offset,
        order: { created_at: "ASC", id: "ASC" },
      }
    )
    const list = Array.isArray(rows) ? rows : []
    const hasMore = list.length > limit
    const page = hasMore ? list.slice(0, limit) : list

    const guestDisplayName =
      typeof conversation.guest_display_name === "string"
        ? conversation.guest_display_name
        : ""
    const hasCustomer =
      typeof conversation.customer_id === "string" &&
      conversation.customer_id.length > 0

    const summary: AdminConversationSummary = {
      id: String(conversation.id ?? conversationId),
      status:
        typeof conversation.status === "string"
          ? conversation.status
          : "awaiting_operator",
      subject: typeof conversation.subject === "string" ? conversation.subject : null,
      guest_display_name: guestDisplayName,
      is_guest: !hasCustomer,
      created_at: toIso(conversation.created_at),
      last_message_at: toIso(conversation.last_message_at),
    }

    res.status(200).json({
      conversation: summary,
      messages: page.map((row: Record<string, any>) => toMessageRow(row)),
      pagination: { limit, offset, has_more: hasMore },
    })
  } catch (error) {
    console.error(
      "[admin/chat/conversations/:id/messages] خطای پیش‌بینی‌نشده:",
      error instanceof Error ? error.message : String(error)
    )
    res.status(500).json({ message: SERVER_ERROR_MESSAGE })
  }
}

const SENT_REPLY_MESSAGE = "پاسخ اپراتور ثبت شد."
const CLOSED_MESSAGE = "این گفتگو بسته شده است و پاسخ جدید نمی‌پذیرد."
const INVALID_CONTENT_MESSAGE = "متن پیام نامعتبر است."
const INVALID_CLIENT_ID_MESSAGE =
  "شناسهٔ پیام کلاینت باید رشته‌ای غیرخالی و حداکثر ۱۰۰ کاراکتر باشد."
const DUPLICATE_REPLY_MESSAGE = "این پاسخ از قبل ثبت شده است."
const CONFLICT_REPLY_MESSAGE =
  "این شناسهٔ پیام قبلاً با محتوای دیگری ثبت شده است."

/**
 * نرمال‌سازی client_message_id از body: null/ناموجود → بدون idempotency؛
 * رشتهٔ غیرخالی (تا سقف ۱۰۰) → کلید؛ هر شکل دیگر (نوع نامعتبر، خالی یا
 * بلندتر از سقف) → ok=false که route همان 400 می‌فرستد — کلید پیشنهادیِ
 * نامعتبر هرگز بی‌صدا حذف نمی‌شود.
 */
const MAX_CLIENT_ID_LENGTH = 100

function readClientIdempotencyKey(input: unknown): {
  ok: boolean
  value: string | null
} {
  if (input === undefined || input === null) return { ok: true, value: null }
  if (typeof input !== "string") return { ok: false, value: null }
  const trimmed = input.trim()
  if (trimmed.length === 0 || trimmed.length > MAX_CLIENT_ID_LENGTH) {
    return { ok: false, value: null }
  }
  return { ok: true, value: trimmed }
}

/**
 * ATICO-CHAT-P2 — ارسال پاسخ واقعی اپراتور (ماندگار در دیتابیس).
 *
 * مسیر: POST /admin/chat/conversations/:id/messages   { content: string }
 *
 * احراز هویت و مجوز: همان قرارداد GET — namespace `/admin` توسط فریم‌ورک
 * با میدلور `user` محافظت می‌شود؛ فقط کاربر واردشدهٔ ادمین. کوکی مهمان
 * یا کلید انتشار پذیرفته نمی‌شوند.
 *
 * رفتار:
 *  - گفتگوی ناموجود → 404 یکنواخت؛ گفتگوی بسته → 400؛ متن خالی/نامعتبر → 400.
 *  - موفق: 201 با همان فیلدهای عمومی پیام که GET برمی‌گرداند.
 *    پیام با role=operator در تراکنش ثبت می‌شود و شمارنده unread_customer
 *    و وضعیت گفتگو در همان تراکنش به‌روز می‌شوند (appendOperatorMessage).
 *  - idempotency: client_message_id اختیاری است؛ اگر فراهم شود باید رشتهٔ
 *    غیرخالی و حداکثر ۱۰۰ کاراکتر باشد (نامعتبر → 400). پیام جدید → 201؛
 *    همان کلید با محتوای نرمال‌شده یکسان → 200 و همان پیام بدون درج مجدد؛
 *    همان کلید با محتوای متفاوت → 409. ریپلی شمارنده‌ها را دوباره افزایش
 *    نمی‌دهد (درج و شمارنده در یک تراکنش‌اند و روی نقض یکیت rollback
 *    می‌شوند).
 *  - بدون client_message_id هر POST یک پیام ثبت می‌کند؛ کلاینتِ پنل موظف
 *    است برای هر پیام منطقی کلید ثابت بسازد و در retry همان را نگه دارد.
 */
/**
 * پاسخ ریپلی idempotent: همان کلید با محتوای نرمال‌شده یکسان → 200؛
 * محتوای متفاوت → 409. هیچ درج یا افزایش شمارنده‌ای رخ نداده است.
 */
function replyForReplay(
  res: MedusaResponse,
  rawContent: unknown,
  data: AdminMessageRow
): void {
  const sameContent =
    typeof rawContent === "string" && rawContent.trim() === data.content
  if (!sameContent) {
    res.status(409).json({ message: CONFLICT_REPLY_MESSAGE, data })
    return
  }
  res.status(200).json({ message: DUPLICATE_REPLY_MESSAGE, data })
}

/**
 * آیا خطا نقض یکیت کلید idempotency است؟
 *
 * شکل واقعی مشاهده‌شده در DEV: MedusaError بدون code/constraint با متن
 * «Chat message with … conversation_id … client_message_id … already exists»
 * (خطای unique در زمان commit تراکنش رخ می‌دهد و به caller می‌رسد).
 * بنابراین علاوه بر کدهای 23505، به متن صریح هر دو ستون + «already exists»
 * تکیه می‌شود. تشخیص ضعیف‌تر از این، خطر تفسیر اشتباه خطای نامرتبط است.
 */
function isIdempotencyViolation(error: unknown): boolean {
  const e = error as Record<string, any> | null
  if (!e || typeof e !== "object") return false
  const code = e.code ?? e.sqlState ?? e.errno
  if (String(code) === "23505") return true
  const text = `${String(e.message ?? "")} ${String(e.detail ?? "")}`
  return (
    /already exists|duplicate key|unique constraint/i.test(text) &&
    /conversation_id/i.test(text) &&
    /client_message_id/i.test(text)
  )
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

  const body = (req.body ?? null) as { content?: unknown; client_message_id?: unknown } | null

  const clientId = readClientIdempotencyKey(body?.client_message_id)
  if (!clientId.ok) {
    res.status(400).json({ message: INVALID_CLIENT_ID_MESSAGE })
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
    if (conversation.status === "closed") {
      res.status(400).json({ message: CLOSED_MESSAGE })
      return
    }

    // بررسی تکرار پیش از درج (همان الگوی مسیر store) — رایج‌ترین حالت
    // retry پس از timeout را بدون رسیدن به خطای unique حل می‌کند.
    if (clientId.value !== null && typeof body?.content === "string") {
      const existing = await service.findCustomerMessageByClientKey({
        conversationId,
        clientMessageId: clientId.value,
      })
      if (existing) {
        replyForReplay(res, body.content, toMessageRow(existing))
        return
      }
    }

    // اعتبارسنجی نهایی متن داخل سرویس انجام می‌شود (دفاع در عمق)؛
    // خطاهای کددار همان 400 را می‌گیرند.
    const appended = await service.appendOperatorMessage({
      conversationId,
      content: body?.content,
      clientMessageId: clientId.value,
    })

    // پاسخ اپراتور بازگشتی از سرور (همان snapshot عمومی GET).
    const data = toMessageRow(appended.message)

    if (!appended.created) {
      // ریپلی idempotent: همان کلید با محتوای نرمال‌شده یکسان → 200؛
      // محتوای متفاوت → 409. هیچ درج یا افزایش شمارنده‌ای رخ نداده است.
      replyForReplay(res, body?.content, data)
      return
    }

    res.status(201).json({
      message: SENT_REPLY_MESSAGE,
      data,
    })
  } catch (error) {
    const code = (error as { code?: unknown })?.code
    if (
      code === "EMPTY" ||
      code === "TOO_LONG" ||
      code === "INVALID_TYPE"
    ) {
      const message =
        error instanceof Error && error.message.length > 0
          ? error.message
          : INVALID_CONTENT_MESSAGE
      res.status(400).json({ message })
      return
    }

    console.error(
      "[admin/chat/conversations/:id/messages POST] خطای پیش‌بینی‌نشده:",
      error instanceof Error ? error.message : String(error)
    )

    // بازیابی پس از نقض یکیت در زمان commit: درجِ بازنده rollback شده؛
    // اکنون در زمینه‌ای تازه پیام برنده خوانده می‌شود (هرگز تراکنش
    // abortشده). هم‌زمانی دو درخواست با یک کلید → دقیقاً یک پیام در DB.
    if (clientId.value !== null && isIdempotencyViolation(error)) {
      try {
        const svc = req.scope.resolve(CHAT_MODULE) as any
        const existing = await svc.findCustomerMessageByClientKey({
          conversationId,
          clientMessageId: clientId.value,
        })
        if (existing) {
          replyForReplay(res, body?.content, toMessageRow(existing))
          return
        }
      } catch {
        // بازخوانی ناموفق → پایین‌تر همان 500 صادقانه ارسال می‌شود.
      }
    }

    res.status(500).json({ message: SERVER_ERROR_MESSAGE })
  }
}
