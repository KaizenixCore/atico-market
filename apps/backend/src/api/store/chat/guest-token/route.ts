import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import crypto from "crypto"
import { CHAT_MODULE } from "../../../../modules/chat"
import { validateGuestToken, GUEST_TOKEN_BYTES } from "../../../../lib/chat/pure"

/**
 * ATICO-CHAT-P1 — صدور توکن مهمان برای چت (مرحلهٔ ۴ پلن).
 *
 * قرارداد:
 *  - توکن با crypto.randomBytes(GUEST_TOKEN_BYTES) تولید می‌شود (مرز غیرخالص
 *    همین‌جاست؛ pure.ts خالص می‌ماند و فقط قالب را اعتبارسنجی می‌کند).
 *  - توکن خام هرگز در بدنهٔ پاسخ برنمی‌گردد؛ فقط در کوکی HttpOnly قرار
 *    می‌گیرد.
 *  - کوکی بدقالب یا توکن ناشناخته هرگز به گفتگوی دیگری دسترسی نمی‌دهند:
 *    در صورت نبود گفتگو برای توکنِ ارائه‌شده، یک گفتگوی جدید و خالی برای
 *    همان توکن ساخته می‌شود (نه گفتگوی شخص دیگری).
 *  - درخواست هم‌زمان با یک توکن یک گفتگو می‌سازد: ایندکس یکیت guest_token
 *    + بازخوانی در صورت تداخل (در سرویس).
 *
 * مسیرهای بعدی (ارسال/دریافت پیام) از همین کوکی برای مالکیت استفاده
 * می‌کنند؛ این endpoint هویت مهمان را صادر می‌کند و conversation_id
 * گفتگوی همان توکن را در بدنه برمی‌گرداند (بدون هیچ توکن/رازی).
 */

const COOKIE_NAME = "atico_chat_guest_token"
const COOKIE_PATH = "/store/chat"
// هویت مهمان باید بین نشست‌ها پایدار باشد تا مشتری بازگشتی گفتگوی خود را
// بشناسد؛ یک سال هم‌راستا با طول عمر مفید این توکن است.
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365

interface ChatGuestTokenService {
  findOrCreateConversationByGuestToken(args: {
    guestToken: string
  }): Promise<{ id: string }>
}

function readGuestCookie(req: MedusaRequest): string | null {
  const header = (req.headers as Record<string, string | string[] | undefined>)?.[
    "cookie"
  ]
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
 * تشخیص HTTPS واقعی: در DEV ساده‌ترین حالت plain HTTP است و نباید Secure
 *	set شود (در غیر این صورت مرورگر کوکی را ذخیره نمی‌کرد). در production
 *	پشت nginx، X-Forwarded-Proto معتبر است. با این شرط، امنیت production
 *	تضعیف نمی‌شود و DEV هم کار می‌کند.
 */
function isHttpsRequest(req: MedusaRequest): boolean {
  if (req.protocol === "https") return true
  const forwarded = String(
    (req.headers as Record<string, string | string[] | undefined>)?.[
      "x-forwarded-proto"
    ] ?? ""
  )
    .split(",")[0]
    .trim()
  return forwarded === "https"
}

function buildGuestCookie(token: string, secure: boolean): string {
  const attrs = [
    `${COOKIE_NAME}=${token}`,
    `Path=${COOKIE_PATH}`,
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${COOKIE_MAX_AGE_SECONDS}`,
  ]
  if (secure) attrs.push("Secure")
  return attrs.join("; ")
}

export async function POST(
  req: MedusaRequest,
  res: MedusaResponse
): Promise<void> {
  try {
    // ۱) توکن ارائه‌شده را فقط از نظر «قالب» بررسی می‌کنیم. اعتبارسنجی قالب
    //    ≠ احراز هویت و ≠ اثبات مالکیت؛ آن بررسی‌ها در مسیرهای پیام با
    //    تطابق توکن در برابر ردیف ذخیره‌شده انجام می‌شوند.
    const presented = readGuestCookie(req)
    const hasValidShape =
      typeof presented === "string" && validateGuestToken(presented)

    // ۲) کوکی بدقالب رد می‌شود و توکن تازه صادر می‌شود (بدون خطای ۵۰۰).
    //    توکن ناشناخته هم گفتگوی شخص دیگری را باز نمی‌کند: findOrCreate
    //    برای همین توکن یک گفتگوی جدید و خالی می‌سازد.
    const token = hasValidShape
      ? (presented as string)
      : crypto.randomBytes(GUEST_TOKEN_BYTES).toString("hex")

    const service = req.scope.resolve(CHAT_MODULE) as ChatGuestTokenService

    // ۳) find-or-create با مدیریت تداخل هم‌زمان (unique index + بازخوانی).
    //    همان گفتگوی قبلی برگردانده می‌شود و هرگز گفتگو بی‌دلیل عوض نمی‌شود.
    const conversation = await service.findOrCreateConversationByGuestToken({
      guestToken: token,
    })

    // ۴) توکن فقط در کوکی HttpOnly؛ هیچ رازی در بدنهٔ پاسخ نیست.
    //    فقط شناسهٔ گفتگو برگردانده می‌شود؛ دسترسی به آن همچنان به
    //    تطابق کوکی با guest_token ذخیره‌شده در مسیرهای پیام گره خورده
    //    است و شناسه به‌تنهایی هیچ محتوایی از گفتگو باز نمی‌کند.
    res.setHeader("Set-Cookie", buildGuestCookie(token, isHttpsRequest(req)))
    res.status(200).json({ ok: true, conversation_id: conversation.id })
  } catch (error) {
    console.error(
      "[chat/guest-token] خطای پیش‌بینی‌نشده:",
      error instanceof Error ? error.message : String(error)
    )
    res.status(500).json({ message: "صدور توکن چت ناموفق بود." })
  }
}
