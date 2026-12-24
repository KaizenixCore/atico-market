import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CHAT_MODULE } from "../../../../../../modules/chat"
import {
  normalizeClientId,
  validateGuestToken,
  validateMessageContent,
} from "../../../../../../lib/chat/pure"
import { isOperatorTyping } from "../../../../../../lib/chat/typing"
import { isOperatorOnline } from "../../../../../../lib/chat/presence"
import type {
  AppendedCustomerMessage,
  CustomerMessageSnapshot,
  OwnedConversationRef,
} from "../../../../../../modules/chat/service"
import { runAiReply } from "../../../../../../lib/chat/ai-responder"

/**
 * ATICO-CHAT-P1 — مرحلهٔ ۵: ارسال پیام مشتری (POST).
 *
 * مسیر: POST /store/chat/conversations/:id/messages
 *
 * قرارداد مالکیت:
 *  - فقط کوکی HttpOnly به‌نام atico_chat_guest_token بررسی می‌شود
 *    (تطابق با guest_token ذخیره‌شده در سرویس)؛ هیچ توکنی در body یا
 *    query پذیرفته نمی‌شود و هرگز در پاسخ برنمی‌گردد.
 *  - نبود گفتگو، کوکی نامعتبر یا مالکیت نامعتبر همگی پاسخ **یکنواخت 404**
 *    می‌شوند تا وجود گفتگو افشا نشود.
 *  - بررسی مالکیت پیش از بررسی/بازگرداندن پیام تکراری انجام می‌شود.
 *
 * Idempotency:
 *  - client_message_id اختیاری است. اگر فراهم شود باید رشتهٔ غیرخالی و
 *    حداکثر ۱۰۰ کاراکتر باشد (null و انواع دیگر نامعتبر → 400).
 *  - کلید یکیت در دیتابیس (conversation_id, client_message_id) محافظ
 *    نهایی است؛ درخواست‌های هم‌زمان پیام تکراری ثبت نمی‌کنند.
 *  - پیام جدید → 201؛ همان کلید با محتوای نرمال‌شدهٔ یکسان → 200 و همان
 *    پیام بدون درج مجدد؛ همان کلید با محتوای متفاوت → 409.
 *  - شناسهٔ یکسان در دو گفتگوی مختلف تعارض ندارد (ایندکس مرکب است).
 *
 * GET (polling ویجت): قرارداد مالکیت دقیقاً مانند POST است — فقط کوکی
 * HttpOnly مهمان در برابر guest_token ذخیره‌شده؛ گفتگوی ناموجود یا متعلق
 * به مهمان دیگر → 404 یکنواخت. پاسخ: { messages, pagination } با ترتیب
 * created_at ASC سپس id ASC و سقف پیش‌فرض ۵۰ / حداکثر ۱۰۰ پیام.
 *  - messages فقط snapshot عمومی هر پیام است (بدون توکن یا فیلد داخلی).
 *  - pagination.has_more نشان می‌دهد صفحهٔ بعدی وجود دارد یا نه.
 *
 * امنیت:
 *  - هیچ مقدار توکن/کوکی/header در لاگ چاپ نمی‌شود.
 *  - پاسخ‌ها فقط snapshot عمومی پیام را برمی‌گردانند.
 */

const COOKIE_NAME = "atico_chat_guest_token"
const NOT_FOUND_MESSAGE = "گفتگو یافت نشد."
const INVALID_CLIENT_ID_MESSAGE =
  "شناسهٔ پیام کلاینت باید رشته‌ای غیرخالی و حداکثر ۱۰۰ کاراکتر باشد."
const DUPLICATE_MESSAGE = "این پیام از قبل ثبت شده است."
const CONFLICT_MESSAGE =
  "این شناسهٔ پیام قبلاً با محتوای دیگری ثبت شده است."
const SENT_MESSAGE = "پیام با موفقیت ارسال شد."
const SERVER_ERROR_MESSAGE = "ارسال پیام ناموفق بود."
const LIST_SERVER_ERROR_MESSAGE = "دریافت پیام‌ها ناموفق بود."
const INVALID_CONVERSATION_ID_MESSAGE = "شناسهٔ گفتگو نامعتبر است."
const INVALID_PAGINATION_MESSAGE = "پارامتر صفحه‌بندی نامعتبر است."

/** پیش‌فرض و سقف تعداد پیام در هر صفحهٔ GET. */
const MESSAGES_DEFAULT_LIMIT = 50
const MESSAGES_MAX_LIMIT = 100

interface ChatMessagesService {
  resolveOwnedConversation(args: {
    conversationId: string
    guestToken: string | null
  }): Promise<OwnedConversationRef | null>
  findCustomerMessageByClientKey(args: {
    conversationId: string
    clientMessageId: string
  }): Promise<CustomerMessageSnapshot | null>
  appendCustomerMessage(args: {
    conversationId: string
    content: unknown
    clientMessageId: string | null
  }): Promise<AppendedCustomerMessage>
  listCustomerMessages(args: {
    conversationId: string
    limit: number
    offset: number
  }): Promise<{
    messages: CustomerMessageSnapshot[]
    has_more: boolean
  }>
}

/**
 * خواندن کوکی مهمان از header. فقط مقدار را برمی‌گرداند و هرگز
 * محتوای کوکی را لاگ نمی‌کند.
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

/**
 * آیا محتوای ذخیره‌شده با محتوای ورودی (هر دو نرمال‌شده) یکسان است؟
 * برای تصمیم 200 (تکرار سالم) در برابر 409 (تعارض محتوا).
 */
function isSameContent(stored: unknown, incoming: string): boolean {
  const parsed = validateMessageContent(stored)
  return parsed.ok && parsed.value === incoming
}

/** data پاسخ مستقیماً خود snapshot پیام است (id، content، ...). */
function toMessageData(snapshot: CustomerMessageSnapshot) {
  return snapshot
}

/**
 * پارامتر صفحه‌بندی GET: فقط عدد صحیح نامنفی (رشته یا عدد) پذیرفته
 * می‌شود. خالی یعنی «ارسال نشده» → پیش‌فرض؛ مقدار نامعتبر → خطای 400
 * (نه پیش‌فرض خاموش تا قرارداد API مبهم نشود).
 */
function parsePaginationParam(raw: unknown): number | null {
  if (raw === undefined || raw === null || raw === "") return null
  const value = Number(raw)
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(INVALID_PAGINATION_MESSAGE)
  }
  return value
}


export async function POST(
  req: MedusaRequest,
  res: MedusaResponse
): Promise<void> {
  const conversationId = String(req.params?.id ?? "").trim()
  const body = (req.body ?? null) as {
    content?: unknown
    client_message_id?: unknown
    metadata?: unknown
  } | null

  // ۱) اعتبارسنجی بدنه — پیش از هر دسترسی به دادهٔ گفتگو.
  if (conversationId.length === 0) {
    res.status(400).json({ message: "شناسهٔ گفتگو نامعتبر است." })
    return
  }

  const contentValidation = validateMessageContent(body?.content)
  if (!contentValidation.ok) {
    res.status(400).json({ message: contentValidation.message })
    return
  }

  // client_message_id اختیاری است؛ اما اگر کلید وجود داشت (حتی null)
  // باید رشتهٔ معتبر باشد.
  let clientMessageId: string | null = null
  if (body?.client_message_id !== undefined) {
    const normalized = normalizeClientId(body.client_message_id)
    if (!normalized) {
      res.status(400).json({ message: INVALID_CLIENT_ID_MESSAGE })
      return
    }
    clientMessageId = normalized
  }

  // metadata از بدنه message می‌آید؛ فقط در مسیر consult_result consumed می‌شود،
  // هرگز در chat_message ذخیره نمی‌شود و Migrationی لازم نیست.
  const rawMetadata = body?.metadata !== undefined ? body.metadata : undefined
  const isConsultResultMeta =
    typeof rawMetadata === "object" && rawMetadata !== null &&
    (rawMetadata as { type?: unknown }).type === "consult_result"
  const messageContent = isConsultResultMeta
    ? buildConsultSummary(rawMetadata)
    : contentValidation.value

  try {
    const service = req.scope.resolve(CHAT_MODULE) as ChatMessagesService

    // ۲) مالکیت — فقط کوکی + دادهٔ ذخیره‌شده. هر سه حالتِ شکست
    //    پاسخ یکسان 404 می‌دهند.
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

    // ۳) گفتگوی پایان‌یافته (closed) پیام جدید مشتری را نمی‌بندد: پایان
    //    «حل‌شده» است نه مسدودکردن. بازشدن اتمیک در همان تراکنش درج پیام
    //    انجام می‌شود (bumpConversationForCustomerMessage: closed →
    //    awaiting_operator). حذف‌شدهٔ نرم اینجا 404 گرفته است (مالکیت).

    // ۴) بررسی تکرار پیش از درج (فقط وقتی کلید یکیت ارائه شده).
    if (clientMessageId !== null) {
      const existing = await service.findCustomerMessageByClientKey({
        conversationId,
        clientMessageId,
      })
      if (existing) {
        if (isSameContent(existing.content, contentValidation.value)) {
          res.status(200).json({
            message: DUPLICATE_MESSAGE,
            data: toMessageData(existing),
          })
          return
        }
        res.status(409).json({ message: CONFLICT_MESSAGE })
        return
      }
    }

    // ۵) درج. در صورت رقابت هم‌زمان، سرویس تراکنش را rollback می‌کند،
    //    در زمینه‌ای تازه پیام برنده را برمی‌گرداند و تصمیم 200/409
    //    همراه محتوا گرفته می‌شود.
    const appended = await service.appendCustomerMessage({
      conversationId,
      content: messageContent,
      clientMessageId,
    })

    if (appended.created) {
      // پاسخ AIasync — خطا یا سر준، چت را کند/خراب نمی‌کند.
      const delaySeconds = 60
      void runAiReply(req.scope, conversationId, messageContent, delaySeconds, rawMetadata).catch(
        () => {}
      )

      res.status(201).json({
        message: SENT_MESSAGE,
        data: toMessageData(appended.message),
      })
      return
    }

    if (isSameContent(appended.message.content, contentValidation.value)) {
      res.status(200).json({
        message: DUPLICATE_MESSAGE,
        data: toMessageData(appended.message),
      })
      return
    }

    res.status(409).json({ message: CONFLICT_MESSAGE })
    return
  } catch (error) {
    // خطاهای اعتبارسنجی دفاعی سرویس (نباید رخ دهد چون بدنه پیش‌تر بررسی
    // شده) همان 400 فارسی را برمی‌گردانند.
    const code = (error as { code?: unknown })?.code
    if (
      code === "EMPTY" ||
      code === "TOO_LONG" ||
      code === "INVALID_TYPE"
    ) {
      const message =
        error instanceof Error && error.message.length > 0
          ? error.message
          : "متن پیام نامعتبر است."
      res.status(400).json({ message })
      return
    }

    // هیچ مقدار توکن/کوکی در لاگ قرار نمی‌گیرد.
    console.error(
      "[chat/messages] خطای پیش‌بینی‌نشده:",
      error instanceof Error ? error.message : String(error)
    )
    res.status(500).json({ message: SERVER_ERROR_MESSAGE })
  }
}

/**
 * GET /store/chat/conversations/:id/messages?limit=&offset=
 *
 * polling ویجت: فقط snapshot عمومی پیام‌ها با ترتیب پایدار
 * (created_at ASC سپس id ASC) و صفحه‌بندی offset-based.
 *
 * نسبت به POST هیچ نوشتنی ندارد: روی خواندن هیچ side-effectی
 * (شمارندهٔ خوانده‌نشده، last_message_at) تغییر نمی‌کند.
 *
 * پاسخ ۲۰۰:
 *   {
 *     "messages": CustomerMessageSnapshot[],   // فقط فیلدهای عمومی
 *     "pagination": { "limit": 50, "offset": 0, "has_more": false }
 *   }
 */
export async function GET(
  req: MedusaRequest,
  res: MedusaResponse
): Promise<void> {
  const conversationId = String(req.params?.id ?? "").trim()
  if (conversationId.length === 0) {
    res.status(400).json({ message: INVALID_CONVERSATION_ID_MESSAGE })
    return
  }

  // اعتبارسنجی صفحه‌بندی پیش از هر دسترسی به دادهٔ گفتگو.
  let limit: number
  let offset: number
  try {
    const limitParam = parsePaginationParam(req.query?.limit)
    const offsetParam = parsePaginationParam(req.query?.offset)
    if (limitParam !== null && (limitParam < 1 || limitParam > MESSAGES_MAX_LIMIT)) {
      res.status(400).json({ message: INVALID_PAGINATION_MESSAGE })
      return
    }
    limit = limitParam ?? MESSAGES_DEFAULT_LIMIT
    offset = offsetParam ?? 0
  } catch (error) {
    res.status(400).json({
      message: error instanceof Error ? error.message : INVALID_PAGINATION_MESSAGE,
    })
    return
  }

  try {
    const service = req.scope.resolve(CHAT_MODULE) as ChatMessagesService

    // مالکیت — دقیقاً مانند POST: فقط کوکی + دادهٔ ذخیره‌شده. هر سه
    // حالت شکست (بدون کوکی / کوکی نامعتبر / گفتگوی نگفته یا متعلق به
    // مهمان دیگر) پاسخ یکسان 404 می‌گیرند تا وجود گفتگو افشا نشود.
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

    const page = await service.listCustomerMessages({
      conversationId,
      limit,
      offset,
    })

    res.status(200).json({
      messages: page.messages,
      pagination: {
        limit,
        offset,
        has_more: page.has_more,
      },
      // وضعیت گفتگوی خودِ مشتری (فقط از مالکیت اثبات‌شده) — برای بنر
      // «پایان گفتگو» در ویجت. بدون هیچ فیلد حساس (توکن/ metadata).
      status: owned.status,
      // آیا اپراتور داخل TTL شش‌ثانیه‌ای تایپ می‌کند؟ (نشانگر «در حال
      // تایپ» ویجت؛ فقط boolean — بدون هیچ فیلد حساس)
      peer_typing: isOperatorTyping(conversationId),
      // S6-P1 — حضور اپراتور: آیا پنل ادمین در ۱۲ ثانیهٔ اخیر poll شده؟
      // (فقط افزودنی؛ هیچ رفتار poll را تغییر نمی‌دهد — فقط boolean)
      operator_online: isOperatorOnline(),
    })
  } catch (error) {
    // هیچ مقدار توکن/کوکی در لاگ قرار نمی‌گیرد.
    console.error(
      "[chat/messages] خطای پیش‌بینی‌نشده در دریافت پیام‌ها:",
      error instanceof Error ? error.message : String(error)
    )
    res.status(500).json({ message: LIST_SERVER_ERROR_MESSAGE })
  }
}

/** لیبل‌های خوانای فارسی برای شناسه‌های گزینه مشاوره (فقط خلاصهٔ پیام برای اپراتور). */
const CONSULT_OPTION_LABELS: Record<string, string> = {
  dry: "خشک",
  oily: "چرب",
  combination: "مختلط",
  normal: "نرمال",
  sensitive: "حساس",
  dont_know: "نمی‌دانم",
  acne: "جوش",
  spot: "لک",
  wrinkle: "چین‌وچروک",
  dehydration: "کم‌آبی",
  pores: "منافذ باز",
  redness: "قرمزی",
  dark_circles: "دور چشم",
  cleanser: "شوینده",
  serum: "سرم",
  moisturizer: "مرطوب‌کننده",
  sunscreen: "ضدآفتاب",
  mask: "ماسک",
  routine: "روتین کامل",
  pregnancy: "بارداری-شیردهی",
  fragrance: "حساسیت به عطر",
  medication: "داروی پوستی",
  straight: "صاف",
  wavy: "موج‌دار",
  curly: "فر",
  dandruff: "شوره",
  itchy: "خارش",
  loss: "ریزش",
  dandruff_hair: "مخورده",
  volume: "وز",
  dryness: "خشکی",
  flatness: "کم‌پشتی",
  dullness: "بی‌حالتی",
  color: "رنگ-دکلره",
  keratin: "کراتین",
  heat: "حرارت",
  budget_under_300k: "زیر ۳۰۰ هزار",
  budget_300k_700k: "۳۰۰-۷۰۰ هزار",
  budget_over_700k: "بالای ۷۰۰ هزار",
}

/**
 * جمع‌بندی خوانای فارسی پاسخ مشاوره برای نمایش به اپراتور در پنل ادمین.
 * metadata هرگز در chat_message ذخیره نمی‌شود (بدون migration).
 */
function buildConsultSummary(meta: unknown): string {
  const m = meta && typeof meta === "object" ? (meta as Record<string, any>) : {}
  const domain = m.domain === "hair" ? "مو" : "پوست"
  const seen: string[] = []
  for (const val of Object.values(m.answers ?? {})) {
    const arr = Array.isArray(val) ? val : [val]
    for (const v of arr) {
      const lab =
        typeof v === "string" ? (CONSULT_OPTION_LABELS[v] ?? v) : String(v ?? "")
      if (lab && !seen.includes(lab)) seen.push(lab)
    }
  }
  return `مشاوره ${domain}: ${seen.join(" | ")}` || `ثبت نتیجه مشاوره: ${domain}`
}
