/**
 * ATICO-CHAT-P6 — لایهٔ API واقعی ویجت چت (مرحلهٔ ۶، فقط DEV).
 *
 * قرارداد:
 *  - آدرس بک‌اند از getPublicBackendUrl() ساخته می‌شود و همهٔ درخواست‌ها
 *    credentials: "include" دارند تا کوکی HttpOnly مهمان
 *    (atico_chat_guest_token) خودکار ارسال شود. این لایه هرگز کوکی یا
 *    توکن را از document.cookie نمی‌خواند و در JS نگه نمی‌دارد.
 *  - کلید انتشار (x-publishable-api-key) از env عمومی پروژه خوانده
 *    می‌شود؛ بدون هاردکد و بدون هیچ کلید محرمانه‌ای.
 *  - خطاها با ChatApiError تفکیک می‌شوند: شبکه جدا از اعتبارسنجی،
 *    404، 409، 429 (با احترام به Retry-After) و خطای سرور.
 */

import { getPublicBackendUrl } from "@lib/public-urls"

export type ChatRole = "customer" | "operator" | "system"
export type ChatMessageStatus = "sent" | "delivered" | "failed"

/** snapshot عمومی پیام — دقیقاً همان قرارداد پاسخ بک‌اند. */
export interface ChatApiMessage {
  id: string
  conversation_id: string
  role: ChatRole
  content: string
  content_html: string | null
  status: ChatMessageStatus
  client_message_id: string | null
  created_at: string | null
}

/** وضعیت ارسال پیام در UI. */
export type ChatSendStatus = "sending" | "sent" | "failed"

/** پیام ویجت: سرور (id پر) یا خوش‌بینانه (id تهی). */
export interface ChatUiMessage {
  id: string | null
  clientMessageId: string
  role: ChatRole
  content: string
  createdAt: string | null
  status: ChatSendStatus
}

export type ChatErrorKind =
  | "network"
  | "validation"
  | "not_found"
  | "conflict"
  | "rate_limit"
  | "auth"
  | "server"

/** خطای قابل نمایش به کاربر؛ متن‌ها فارسی و بدون توکن/کوکی هستند. */
export class ChatApiError extends Error {
  readonly kind: ChatErrorKind
  readonly status: number | null
  readonly retryAfterMs: number | null

  constructor(
    kind: ChatErrorKind,
    message: string,
    status: number | null = null,
    retryAfterMs: number | null = null
  ) {
    super(message)
    this.name = "ChatApiError"
    this.kind = kind
    this.status = status
    this.retryAfterMs = retryAfterMs
  }
}

const MESSAGE_NETWORK_ERROR = "ارتباط با سرور برقرار نشد. اتصال اینترنت خود را بررسی کنید."
const MESSAGE_SERVER_ERROR = "خطای سرور رخ داد. کمی بعد دوباره تلاش کنید."
const MESSAGE_VALIDATION_ERROR = "پیام معتبر نیست. متن را بررسی کنید."
const MESSAGE_NOT_FOUND_ERROR = "گفتگو یافت نشد. صفحه را بازآوری کنید."
const MESSAGE_CONFLICT_ERROR = "این پیام قبلاً با محتوای دیگری ثبت شده است."
const MESSAGE_RATE_LIMIT_ERROR = "تعداد درخواست‌ها زیاد است. لطفاً کمی صبر کنید."
const MESSAGE_AUTH_ERROR = "احراز هویت چت ناموفق بود. صفحه را بازآوری کنید."

/** طول هر صفحهٔ خواندن پیام‌ها (سقف بک‌اند ۱۰۰ است). */
export const CHAT_PAGE_LIMIT = 50

async function chatRequest(path: string, init: RequestInit): Promise<Response> {
  return fetch(`${getPublicBackendUrl()}${path}`, {
    credentials: "include",
    ...init,
    headers: {
      "Content-Type": "application/json",
      "x-publishable-api-key":
        process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY || "",
      ...(init.headers ?? {}),
    },
  })
}

/** تبدیل پاسخ ناموفق به ChatApiError با پیام فارسی. */
async function toChatApiError(res: Response): Promise<ChatApiError> {
  let serverMessage = ""
  try {
    const body = (await res.json()) as { message?: unknown }
    if (body && typeof body.message === "string") serverMessage = body.message
  } catch {
    // بدنهٔ غیر-JSON نادیده گرفته می‌شود؛ پیام پیش‌فرض کافی است.
  }

  if (res.status === 429) {
    const retryAfter = Number(res.headers.get("Retry-After"))
    return new ChatApiError(
      "rate_limit",
      serverMessage || MESSAGE_RATE_LIMIT_ERROR,
      429,
      Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : null
    )
  }
  if (res.status === 404) {
    return new ChatApiError(
      "not_found",
      serverMessage || MESSAGE_NOT_FOUND_ERROR,
      404
    )
  }
  if (res.status === 409) {
    return new ChatApiError(
      "conflict",
      serverMessage || MESSAGE_CONFLICT_ERROR,
      409
    )
  }
  if (res.status === 400) {
    // بک‌اند برای بدنهٔ نامعتبر (و گفتگوی بسته) پیام فارسی خودش را می‌فرستد.
    return new ChatApiError(
      "validation",
      serverMessage || MESSAGE_VALIDATION_ERROR,
      400
    )
  }
  if (res.status === 401 || res.status === 403) {
    return new ChatApiError("auth", MESSAGE_AUTH_ERROR, res.status)
  }
  if (res.status >= 500) {
    return new ChatApiError(
      "server",
      serverMessage || MESSAGE_SERVER_ERROR,
      res.status
    )
  }
  return new ChatApiError(
    "validation",
    serverMessage || MESSAGE_VALIDATION_ERROR,
    res.status
  )
}

/**
 * گفتگوی توکن مهمان فعلی را می‌گیرد (ساخت در صورت نبود) و conversation_id
 * را برمی‌گرداند. توکن فقط در کوکی HttpOnly می‌ماند و در بدنه نمی‌آید.
 */
export async function ensureChatConversation(): Promise<string> {
  let res: Response
  try {
    res = await chatRequest("/store/chat/guest-token", { method: "POST" })
  } catch {
    throw new ChatApiError("network", MESSAGE_NETWORK_ERROR)
  }
  if (!res.ok) {
    throw await toChatApiError(res)
  }
  const data = (await res.json()) as { conversation_id?: unknown }
  const conversationId =
    typeof data?.conversation_id === "string" ? data.conversation_id : ""
  if (!conversationId) {
    throw new ChatApiError("server", MESSAGE_SERVER_ERROR)
  }
  return conversationId
}

/** وضعیت گفتگو (همان enum سمت سرور — بدون فیلد حساس). */
export type ChatConversationStatus =
  | "ai_active"
  | "awaiting_operator"
  | "operator_active"
  | "closed"

/** یک صفحه از پیام‌های گفتگو (ترتیب قدیمی‌ترین→جدیدترین). */
export async function fetchMessagesPage(
  conversationId: string,
  offset: number,
  limit: number = CHAT_PAGE_LIMIT
): Promise<{
  messages: ChatApiMessage[]
  hasMore: boolean
  status: ChatConversationStatus | null
  peerTyping: boolean
  /** P2 — وضعیت آنلاین بودن اپراتور (از همان poll موجود؛ نبودِ فیلد ⇐ undefined). */
  operatorOnline?: boolean
}> {
  let res: Response
  try {
    res = await chatRequest(
      `/store/chat/conversations/${encodeURIComponent(conversationId)}/messages?limit=${limit}&offset=${offset}`,
      { method: "GET" }
    )
  } catch {
    throw new ChatApiError("network", MESSAGE_NETWORK_ERROR)
  }
  if (!res.ok) {
    throw await toChatApiError(res)
  }
  const data = (await res.json()) as {
    messages?: unknown
    pagination?: { has_more?: unknown }
    status?: unknown
    peer_typing?: unknown
    operator_online?: unknown
  }
  const messages = Array.isArray(data?.messages)
    ? (data.messages as ChatApiMessage[])
    : []
  const status =
    typeof data?.status === "string" &&
    (["ai_active", "awaiting_operator", "operator_active", "closed"] as const).includes(
      data.status as ChatConversationStatus
    )
      ? (data.status as ChatConversationStatus)
      : null
  return {
    messages,
    hasMore: data?.pagination?.has_more === true,
    status,
    // نشانگر «اپراتور در حال تایپ» از همان poll (فقط boolean).
    peerTyping: data?.peer_typing === true,
    // P2 — وضعیت حضور اپراتور از همان poll؛ اگر فیلد نبود ⇒ undefined (بدون چیپ).
    operatorOnline:
      typeof data?.operator_online === "boolean" ? data.operator_online : undefined,
  }
}

/**
 * ارسال پیام با کلید یکتای کلاینت. client_message_id در retry ثابت است
 * تا بک‌اند درخواست تکراری را همان پیام تشخیص دهد (201/200).
 */
export async function sendChatMessage(
  conversationId: string,
  args: {
    content: string
    clientMessageId: string
    metadata?: unknown
  }
): Promise<ChatApiMessage> {
  let res: Response
  try {
    res = await chatRequest(
      `/store/chat/conversations/${encodeURIComponent(conversationId)}/messages`,
      {
        method: "POST",
        body: JSON.stringify({
          content: args.content,
          client_message_id: args.clientMessageId,
          ...(args.metadata !== undefined ? { metadata: args.metadata } : {}),
        }),
      }
    )
  } catch {
    throw new ChatApiError("network", MESSAGE_NETWORK_ERROR)
  }
  if (!res.ok) {
    throw await toChatApiError(res)
  }
  const data = (await res.json()) as { data?: unknown }
  const message = (data?.data ?? null) as ChatApiMessage | null
  if (!message || typeof message.id !== "string") {
    throw new ChatApiError("server", MESSAGE_SERVER_ERROR)
  }
  return message
}

/**
 * S5 — تنظیمات عمومی چت (GET /store/chat/settings).
 *
 * قرارداد:
 *  - فقط یک‌بار در mount ویجت فراخوانی می‌شود (بدون polling).
 *  - timeout پنج‌ثانیه‌ای؛ در خطا/timeout/پاسخ نامعتبر «null» برمی‌گردد
 *    و هرگز throw نمی‌کند تا ویجت بدون تنظیمات هم مثل قبل کار کند.
 *  - هیچ دادهٔ حساسی در کار نیست؛ همان هدرهای chatRequest (کلید انتشار
 *    + کوکی مهمان) استفاده می‌شود.
 */
export interface ChatSettingsPublic {
  is_enabled: boolean
  welcome_message: string | null
  offline_message: string | null
  business_hours: unknown
  contact_phone: string | null
  social_links: Array<{ platform: string; url: string }>
  timezone: string
  is_open_now: boolean
}

export async function getChatSettings(): Promise<ChatSettingsPublic | null> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 5000)
  try {
    const res = await chatRequest("/store/chat/settings", {
      method: "GET",
      signal: controller.signal,
    })
    if (!res.ok) return null
    const data = (await res.json()) as { chat_settings?: unknown }
    const s = data?.chat_settings
    if (!s || typeof s !== "object") return null
    const r = s as Record<string, unknown>
    return {
      is_enabled: r.is_enabled !== false,
      welcome_message:
        typeof r.welcome_message === "string" && r.welcome_message.trim().length > 0
          ? r.welcome_message
          : null,
      offline_message:
        typeof r.offline_message === "string" && r.offline_message.trim().length > 0
          ? r.offline_message
          : null,
      business_hours: r.business_hours ?? null,
      contact_phone:
        typeof r.contact_phone === "string" && r.contact_phone.trim().length > 0
          ? r.contact_phone
          : null,
      social_links: Array.isArray(r.social_links)
        ? (r.social_links as Array<{ platform: unknown; url: unknown }>)
            .filter(
              (l) =>
                l &&
                typeof l === "object" &&
                typeof l.platform === "string" &&
                typeof l.url === "string"
            )
            .map((l) => ({ platform: l.platform as string, url: l.url as string }))
        : [],
      timezone:
        typeof r.timezone === "string" && r.timezone.length > 0
          ? r.timezone
          : "Asia/Tehran",
      is_open_now: r.is_open_now !== false,
    }
  } catch {
    return null
  } finally {
    window.clearTimeout(timer)
  }
}

/**
 * ارسال نشانگر «مشتری در حال تایپ» (POST typing).
 *
 * قرارداد:
 *  - فقط برای گفتگوی معتبر (کوکی HttpOnly مهمان) معنا دارد؛ هیچ متن یا
 *    فیلد حساسی فرستاده یا برگردانده نمی‌شود.
 *  - هرگز throw نمی‌کند: شکست شبکه/سرور بی‌صدا «failed» برمی‌گرداند و
 *    هیچ تأثیری روی ارسال پیام ندارد. 404 جداگانه «gone» برمی‌گردد تا
 *    کالر بتواند تایپ را برای همان گفتگو متوقف کند (بدون ریکاوری/لوپ).
 */
export async function sendChatTyping(
  conversationId: string
): Promise<"ok" | "gone" | "failed"> {
  try {
    const res = await chatRequest(
      `/store/chat/conversations/${encodeURIComponent(conversationId)}/typing`,
      { method: "POST", body: JSON.stringify({}) }
    )
    if (res.ok) return "ok"
    if (res.status === 404) return "gone"
    return "failed"
  } catch {
    return "failed"
  }
}
