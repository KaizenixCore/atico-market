/**
 * ATICO-CHAT-P1 — منطق خالص (بدون DB) لایهٔ چت.
 *
 * این توابع عمداً از سرویس جدا شده‌اند تا بتوان آن‌ها را بدون اتصال به
 * دیتابیس به‌صورت ایزوله تست کرد. سرویس فقط این توابع را صدا می‌زند و
 * نتیجه را در پایگاه داده می‌نویسد.
 *
 * ⚠️ تست این توابع، تأیید امنیت کامل سرویس یا idempotency در دیتابیس
 * نیست؛ آن‌ها نیازمند تست یکپارچه با DB واقعی هستند که در این گام
 * انجام نمی‌شود (مجوز migration روی دیتابیس زنده نداریم).
 */

/** حداکثر طول پیام کاربر (کاراکتر). */
export const MAX_MESSAGE_LENGTH = 2000

/** حداکثر طول نام نمایشی مهمان. */
export const MAX_GUEST_NAME_LENGTH = 60

/** طول توکن مهمان به بایت (قبل از hex). */
export const GUEST_TOKEN_BYTES = 32

/** طول رشتهٔ hex توکن مهمان (هر بایت دو کاراکتر). */
export const GUEST_TOKEN_HEX_LENGTH = GUEST_TOKEN_BYTES * 2

/** نام نمایشی پیش‌فرض وقتی مهمان نامی ارائه نمی‌کند. */
export const DEFAULT_GUEST_DISPLAY_NAME = "مهمان"

export type ChatRole = "customer" | "operator" | "system"
export type ChatStatus = "ai_active" | "awaiting_operator" | "operator_active" | "closed"
export type MessageStatus = "sent" | "delivered" | "failed"

/**
 * escape کردن HTML برای جلوگیری از XSS.
 * کاراکترهای خطرناک و کنترلی حذف/جایگزین می‌شوند تا محتوای کاربر
 * هرگز به‌صورت HTML خام در مرورگر رندر نشود.
 */
export function escapeHtml(input: string): string {
  return String(input ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/\//g, "&#47;")
    // حذف کاراکترهای کنترلی (شامل null byte) که می‌توانند رندر را بشکنند
    // یا برای bypass کردن sanitize استفاده شوند.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
}

/**
 * اعتبارسنجی متن پیام.
 * @returns پیام نرمال‌شده یا خطای فارسی با کد مشخص.
 */
export function validateMessageContent(content: unknown): {
  ok: true
  value: string
} | {
  ok: false
  code: "EMPTY" | "TOO_LONG" | "INVALID_TYPE"
  message: string
} {
  if (typeof content !== "string") {
    return {
      ok: false,
      code: "INVALID_TYPE",
      message: "متن پیام باید یک رشته باشد.",
    }
  }

  const trimmed = content.trim()
  if (trimmed.length === 0) {
    return {
      ok: false,
      code: "EMPTY",
      message: "متن پیام نمی‌تواند خالی باشد.",
    }
  }

  if (trimmed.length > MAX_MESSAGE_LENGTH) {
    return {
      ok: false,
      code: "TOO_LONG",
      message: `متن پیام نباید بیش از ${MAX_MESSAGE_LENGTH.toLocaleString("fa-IR")} کاراکتر باشد.`,
    }
  }

  return { ok: true, value: trimmed }
}

/**
 * نرمال‌سازی client_message_id.
 * فقط رشته‌های غیرخالی و با طول معقول پذیرفته می‌شوند؛
 * هر چیز دیگری به null تبدیل می‌شود (یعنی idempotency اعمال نمی‌شود).
 */
export function normalizeClientId(input: unknown): string | null {
  if (typeof input !== "string") return null
  const trimmed = input.trim()
  if (trimmed.length === 0 || trimmed.length > 100) return null
  return trimmed
}

/**
 * بررسی مالکیت یک گفتگو توسط فراخوان‌کننده.
 *
 * - اگر مشتری لاگین کرده باشد باید customer_id مطابقت داشته باشد.
 * - در غیر این صورت guest_token باید مطابقت داشته باشد.
 *
 * نکته امنیتی: در صورت عدم مالکیت، فراخواننده نباید بفهمد گفتگو
 * وجود دارد یا نه (404 به جای 403) — این بررسی فقط منطق تطابق را انجام
 * می‌دهد و کد HTTP توسط route تعیین می‌شود.
 */
export function ownsConversation(args: {
  conversation: { customer_id: string | null; guest_token: string | null }
  customerId?: string | null
  guestToken?: string | null
}): boolean {
  const { conversation, customerId, guestToken } = args

  // مشتری لاگین‌شده: تطابق customer_id کافی است.
  if (typeof customerId === "string" && customerId.length > 0) {
    return conversation.customer_id === customerId
  }

  // مهمان: تطابق توکن لازم است. توکن خالی هرگز مالکیت نمی‌سازد.
  if (typeof guestToken === "string" && guestToken.length > 0) {
    return conversation.guest_token === guestToken
  }

  // هیچ شناسه‌ای ارائه نشده → مالکیت رد می‌شود.
  return false
}

/**
 * آیا مشتری می‌تواند در این گفتگو پیام بفرستد؟
 * گفتگوی بسته‌شده پیام جدید نمی‌پذیرد.
 */
export function canCustomerSend(status: ChatStatus): boolean {
  return status !== "closed"
}

/**
 * انتقال وضعیت بر اساس رویداد «درخواست مشاور انسانی».
 * هر وضعیتی به awaiting_operator ختم می‌شود مگر اینکه گفتگو بسته باشد.
 */
export function transitionOnRequestHuman(status: ChatStatus): ChatStatus {
  if (status === "closed") return "closed"
  return "awaiting_operator"
}

/**
 * متن پیام سیستمی استاندارد برای رویداد «درخواست مشاور انسانی».
 */
export function systemMessageRequestHuman(): string {
  return "کاربر درخواست مشاور انسانی کرد"
}

const GUEST_TOKEN_HEX_RE = /^[0-9a-f]+$/

/**
 * اعتبارسنجی «قالب» توکن مهمان.
 *
 * ⚠️ این تابع فقط ساختار توکن را بررسی می‌کند (طول دقیق و کاراکترهای
 * hex کوچک). این بررسی به‌تنهایی «احراز هویت» نیست و «اثبات مالکیت
 * گفتگو» هم نیست: مالکیت واقعی تنها با تطابق توکن ارائه‌شده با
 * guest_token ذخیره‌شده در دیتابیس (ownsConversation) اثبات می‌شود.
 * هدف این تابع رد کردن زودهنگام ورودی‌های بدشکل (مثلاً کوکی دستکاری‌شده)
 * است تا درخواست نامعتبر بدون بارگذاری ردیف گفتگو رد شود.
 *
 * تولید توکن با `crypto.randomBytes(GUEST_TOKEN_BYTES).toString("hex")`
 * در مرز غیرخالص (route) انجام می‌شود و هرگز در این ماژول قرار ندارد:
 * تصادفی امن یک عارضهٔ جانبی است و این ماژول باید خالص بماند.
 */
export function validateGuestToken(token: unknown): boolean {
  if (typeof token !== "string") return false
  if (token.length !== GUEST_TOKEN_HEX_LENGTH) return false
  return GUEST_TOKEN_HEX_RE.test(token)
}

/**
 * نرمال‌سازی نام نمایشی مهمان.
 *
 * نام نمایشی اطلاعات عمومی و قابل‌افشاست (راز نیست)، بنابراین نیازی به
 * تصادفی بودن ندارد. این تابع فقط نام را پاک‌سازی می‌کند: کاراکترهای
 * کنترلی حذف می‌شوند، فضاهای اضافی جمع می‌شوند، طول محدود می‌شود و در
 * نبود نام معتبر، نام پیش‌فرض برمی‌گردد.
 */
export function deriveGuestDisplayName(input: unknown): string {
  if (typeof input !== "string") return DEFAULT_GUEST_DISPLAY_NAME

  const cleaned = input
    // حذف کاراکترهای کنترلی (همان الگوی escapeHtml).
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim()
    .replace(/\s+/g, " ")

  if (cleaned.length === 0) return DEFAULT_GUEST_DISPLAY_NAME
  if (cleaned.length > MAX_GUEST_NAME_LENGTH) {
    return cleaned.slice(0, MAX_GUEST_NAME_LENGTH).trimEnd()
  }
  return cleaned
}

/**
 * S3 — آیا چت «الان» باز است؟ (محاسبهٔ خالص، بدون DB و بدون throw)
 *
 * ورودی: تنظیمات چت (فیلدهای is_enabled / timezone / business_hours) و
 * یک Date. خروجی boolean.
 *
 * قواعد:
 *  - is_enabled=false ⇐ false
 *  - business_hours=null یا خالی ⇐ true (تنظیم نشده = همیشه باز)
 *  - روز/ساعت با Intl.DateTimeFormat در timeZone تنظیم (پشتیبانی از
 *    ساعت تابستانی و مرز روز بین منطقه‌ها — مثلاً جمعه 22:00 UTC ⇐ شنبه 01:30 تهران)
 *  - روزِ تعریف‌نشده یا disabled ⇐ false
 *  - باز ⇐ from <= "HH:mm" < to (مقایسهٔ دقیقه‌ای؛ مرز to بسته است)
 *  - timezone نامعتبر ⇐ Asia/Tehran (هرگز throw نمی‌کند)
 */
export function computeIsOpenNow(
  settings: {
    is_enabled?: unknown
    timezone?: unknown
    business_hours?: unknown
  } | null | undefined,
  now: Date
): boolean {
  if (settings && settings.is_enabled === false) return false

  const hours = settings?.business_hours
  if (
    hours === null ||
    hours === undefined ||
    typeof hours !== "object" ||
    Array.isArray(hours) ||
    Object.keys(hours as Record<string, unknown>).length === 0
  ) {
    return true
  }

  let timezone =
    typeof settings?.timezone === "string" && settings.timezone.length > 0
      ? settings.timezone
      : "Asia/Tehran"
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone })
  } catch {
    timezone = "Asia/Tehran"
  }

  let parts: Intl.DateTimeFormatPart[]
  try {
    parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      weekday: "long",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(now)
  } catch {
    return false
  }

  const weekday = parts.find((p) => p.type === "weekday")?.value ?? ""
  const hour = parts.find((p) => p.type === "hour")?.value ?? ""
  const minute = parts.find((p) => p.type === "minute")?.value ?? ""

  const dayKey = weekdayToKey(weekday)
  const day = (hours as Record<string, unknown>)[dayKey]
  if (!day || typeof day !== "object") return false

  const slot = day as { enabled?: unknown; from?: unknown; to?: unknown }
  if (slot.enabled !== true) return false
  if (typeof slot.from !== "string" || typeof slot.to !== "string") return false
  if (!/^\d{2}:\d{2}$/.test(slot.from) || !/^\d{2}:\d{2}$/.test(slot.to)) return false

  const current = Number(hour) * 60 + Number(minute)
  const from = Number(slot.from.slice(0, 2)) * 60 + Number(slot.from.slice(3, 5))
  const to = Number(slot.to.slice(0, 2)) * 60 + Number(slot.to.slice(3, 5))

  return current >= from && current < to
}

/** نگاشت weekday انگلیسی Intl → کلید روز فارسیِ business_hours. */
function weekdayToKey(weekday: string): string {
  switch (weekday) {
    case "Saturday":
      return "saturday"
    case "Sunday":
      return "sunday"
    case "Monday":
      return "monday"
    case "Tuesday":
      return "tuesday"
    case "Wednesday":
      return "wednesday"
    case "Thursday":
      return "thursday"
    case "Friday":
      return "friday"
    default:
      return ""
  }
}
