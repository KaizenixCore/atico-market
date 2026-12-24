"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Heart, MessageCircle, Moon, Phone, X } from "lucide-react"
import { usePathname } from "next/navigation"

/**
 * S5.1 — بازطراحی ظاهری حباب راهنمای چت (teaser) چسبیده به لانچر.
 *
 * منطق (دست‌نخورده از S5):
 *  - ۳ ثانیه بعد از mount ظاهر می‌شود؛ ۱۵ ثانیه بعد مخفی خودکار.
 *  - ✕ ⇒ sessionStorage["atico_chat_teaser_dismissed"]="1" (در همان تب، refresh).
 *  - چت باز ⇒ حباب پنهان؛ تنظیمات null ⇒ بدون حباب؛ بدون هیچ fetch/poll اضافه.
 *
 * محتوا (S5.2 — دو حالت جدا، هرگز ترکیبی):
 *  - آنلاین: تیتر «میخوای باهات صحبت کنیم؟» (Heart) + متن پیش‌فرض یا پیام صفحه‌ای؛
 *    دکمه‌ها: «شروع گفتگو» + «فعلاً بعداً ✕» + «📞 تماس» (فقط اگر phone باشد).
 *  - آفلاین: تیتر = offline_message (fallback: «خارج از ساعت کاری پاسخ می‌دهیم»)
 *    با آیکن Moon؛ دکمه‌ها: «ارسال پیام» + «فعلاً بعداً ✕»؛ تماس رندر نمی‌شود.
 *  - پیام صفحه‌ای فقط تیتر/متن را عوض می‌کند؛ در آفلاین تیتر همیشه offline است.
 *  - ماسکات: نبود/خرابی mascot.png ⇐ هیچ تصویری (حباب فقط متن؛ layout سر جایش).
 *
 * ظاهر (S5.1):
 *  - absolutely positioned بالای لانچر (bottom: 100% + 12px)، راست‌چین؛
 *    دم مثلثی دقیقاً به وسط لانچر 64px اشاره می‌کند (راست: 32px ⇐ وسط).
 *  - کارت شیشه‌ای تیره rgba(20,18,40,.85) + backdrop-blur، گوشه 28px،
 *    بوردر گرادیانی بنفش→نارنجی با glow ملایم.
 *  - ورود: scale(.6)+opacity0+translateY(10px) → عادی، 420ms فنری؛
 *    خروج: معکوس 200ms. ماسکات: تکان دست کوچک بعد از ورود.
 *  - موبایل: max-w-[calc(100vw-32px)].
 */

const DISMISS_KEY = "atico_chat_teaser_dismissed"
/** تأخیر نمایش (ms). */
const SHOW_DELAY_MS = 3000
/** مدت نمایش (ms) تا پنهان‌سازی خودکار. */
const VISIBLE_MS = 15000
/** مدت انیمیشن خروج (ms). */
const EXIT_MS = 200

/** تیتر/متن پیش‌فرض حالت آنلاین (گام ۱). */
const ONLINE_TITLE_DEFAULT = "میخوای باهات صحبت کنیم؟"
const ONLINE_BODY_DEFAULT =
  "من اینجام تا کمکت کنم؛ سؤال بپرسی، راهنمایی بگیری یا هر چیزی که تو ذهنته رو با من در میون بذاری."
/** fallback تیتر حالت آفلاین وقتی offline_message خالی است. */
const OFFLINE_TITLE_FALLBACK = "خارج از ساعت کاری پاسخ می‌دهیم"
/** متن پیش‌فرض حالت آفلاین (وقتی پیام صفحه‌ای وجود ندارد). */
const OFFLINE_BODY_DEFAULT =
  "الان آنلاین نیستیم، ولی پیامت رو بذار؛ اولین فرصت جوابت رو می‌دیم 💬"

/** تیتر/متن یک پیام صفحه‌ای. */
export interface TeaserContext {
  title: string
  text: string
}

/**
 * پیام هوشمند صفحه‌ای — تابع خالص، فقط بر اساس pathname.
 * بدون observer، بدون event listener، بدون fetch. بقیهٔ مسیرها ⇒ null
 * (یعنی متن پیش‌فرض گام ۱ استفاده شود).
 */
export function getContextMessage(pathname: string): TeaserContext | null {
  if (pathname.includes("/cart")) {
    return {
      title: "سؤالی درباره سفارشت داری؟",
      text: "قبل از نهایی کردن خرید، اگه ابهامی داری بپرس 🛒",
    }
  }
  if (pathname.includes("/checkout")) {
    return {
      title: "تو پرداخت کمک لازم داری؟",
      text: "هر مشکلی تو ثبت سفارش یا پرداخت بود، همین‌جا بگو.",
    }
  }
  if (pathname.includes("/products/")) {
    return {
      title: "درباره این محصول سؤال داری؟",
      text: "برای انتخاب درست، مشاوره بگیر ✨",
    }
  }
  return null
}

const TEASER_CSS = `
@keyframes aticoTeaserIn {
  from { opacity: 0; transform: translateY(10px) scale(0.6); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes aticoTeaserOut {
  from { opacity: 1; transform: translateY(0) scale(1); }
  to { opacity: 0; transform: translateY(10px) scale(0.6); }
}
@keyframes aticoMascotWave {
  0%, 100% { transform: rotate(0deg); }
  25% { transform: rotate(12deg); }
  50% { transform: rotate(-6deg); }
  75% { transform: rotate(9deg); }
}
[data-testid="chat-teaser"] .atico-teaser-card {
  animation: aticoTeaserIn 420ms cubic-bezier(0.34, 1.56, 0.64, 1);
  transform-origin: bottom right;
}
[data-testid="chat-teaser"].atico-teaser-exit .atico-teaser-card {
  animation: aticoTeaserOut 200ms ease-in forwards;
}
[data-testid="chat-teaser"] .atico-mascot {
  animation: aticoMascotWave 900ms ease-in-out 480ms 1;
  transform-origin: bottom left;
}
@media (prefers-reduced-motion: reduce) {
  [data-testid="chat-teaser"] .atico-teaser-card,
  [data-testid="chat-teaser"] .atico-mascot {
    animation: none !important;
  }
}
`

interface Props {
  /** متن نمایشی (welcome یا offline از پدر). خالی/null ⇒ بدون حباب. */
  text: string | null
  /** چت الان باز است؟ (حباب در این حالت پنهان می‌شود) */
  chatOpen: boolean
  /** باز کردن چت از دکمهٔ حباب. */
  onOpenChat: () => void
  /** شمارهٔ تماس معتبر (فقط در حالت آنلاین دکمهٔ تماس رندر می‌شود؛ آفلاین ⇐ بدون tel:). */
  phone: string | null
  /** آیا چت الان باز است (از نظر ساعات کاری)؟ */
  isOpenNow: boolean
}

export default function ChatTeaser({ text, chatOpen, onOpenChat, phone, isOpenNow }: Props) {
  const [visible, setVisible] = useState(false)
  /** true ⇐ انیمیشن خروج در حال اجراست؛ بعد از EXIT_MS کامل مخفی می‌شود. */
  const [exiting, setExiting] = useState(false)
  /** S5.3+ — mascot.png نبود/خراب ⇐ هیچ تصویری رندر نشود (حباب فقط متن). */
  const [mascotOk, setMascotOk] = useState(true)
  /** S5.2 — فقط pathname؛ بدون observer/event/fetch (مشتق از render، بدون setState). */
  const pathname = usePathname()
  const contextMessage = getContextMessage(pathname)
  /** دو حالت جدا (هرگز ترکیبی): آفلاین ⇐ تیتر همیشه offline_message. */
  const isOffline = !isOpenNow
  const timersRef = useRef<number[]>([])
  const visibleRef = useRef(false)

  const clearTimers = useCallback(() => {
    for (const t of timersRef.current) window.clearTimeout(t)
    timersRef.current = []
  }, [])

  /** مخفی‌سازی با انیمیشن خروج ۲۰۰ms (اگر مخفی است، بی‌درنگ). */
  const hideAnimated = useCallback(() => {
    if (!visibleRef.current) return
    setExiting(true)
    const t = window.setTimeout(() => {
      visibleRef.current = false
      setVisible(false)
      setExiting(false)
    }, EXIT_MS)
    timersRef.current.push(t)
  }, [])

  useEffect(() => {
    // S5.3: تنظیمات null ⇒ بدون حباب؛ خالی بودن متن ⇐ متن پیش‌فرض نمایش داده می‌شود
    if (text === null) return
    try {
      if (window.sessionStorage.getItem(DISMISS_KEY) === "1") return
    } catch {
      // sessionStorage در دسترس نیست؛ با وجود آن حباب را نشان بده.
    }
    clearTimers()
    setExiting(false)
    const show = window.setTimeout(() => {
      visibleRef.current = true
      setVisible(true)
    }, SHOW_DELAY_MS)
    const hide = window.setTimeout(() => hideAnimated(), SHOW_DELAY_MS + VISIBLE_MS)
    timersRef.current = [show, hide]
    return clearTimers
  }, [text, isOpenNow, clearTimers, hideAnimated])

  // چت باز شد ⇒ حباب جمع می‌شود (dismiss نیست؛ فقط مخفی).
  useEffect(() => {
    if (chatOpen) {
      clearTimers()
      hideAnimated()
    }
  }, [chatOpen, clearTimers, hideAnimated])

  const dismiss = useCallback(() => {
    clearTimers()
    hideAnimated()
    try {
      window.sessionStorage.setItem(DISMISS_KEY, "1")
    } catch {
      // ذخیره ممکن نشد — فقط همین بار پنهان می‌شود.
    }
  }, [clearTimers, hideAnimated])

  const openChat = useCallback(() => {
    clearTimers()
    hideAnimated()
    onOpenChat()
  }, [clearTimers, hideAnimated, onOpenChat])

  const trimmedText = text?.trim() ?? ""
  /** تنظیمات null ⇒ بدون حباب؛ خالی بودن متن ⇐ متن پیش‌فرض (S5.3). */
  if (text === null || (!visible && !exiting) || chatOpen) return null

  /** تیتر: آفلاین ⇐ همیشه offline_message؛ آنلاین ⇐ پیام صفحه‌ای یا پیش‌فرض. */
  const titleText = isOffline
    ? trimmedText || OFFLINE_TITLE_FALLBACK
    : (contextMessage?.title ?? ONLINE_TITLE_DEFAULT)
  /**
   * S5.3 — بدنهٔ حباب از تنظیمات پنل: آنلاین=welcome_message، آفلاین=offline_message
   * (text همین دو مقدار را از پدر می‌گیرد)؛ خالی/فاصله ⇒ متن پیش‌فرض فعلی.
   * پیام صفحه‌ای (cart/checkout/products) همیشه اولویت دارد و hardcode می‌ماند.
   */
  const bodyText = contextMessage
    ? contextMessage.text
    : trimmedText || (isOffline ? OFFLINE_BODY_DEFAULT : ONLINE_BODY_DEFAULT)
  /** برچسب دکمهٔ اصلی: «ارسال پیام» فقط برچسب است — رفتار همان باز کردن چت. */
  const primaryLabel = isOffline ? "ارسال پیام" : "شروع گفتگو"

  return (
    <div
      dir="rtl"
      role="status"
      aria-label="پیام راهنمای چت پشتیبانی"
      data-testid="chat-teaser"
      className={[
        // absolute بالای لانچر: راست‌چین با لانچر (right-0)؛ دم ⇐ وسط لانچر 64px
        "absolute bottom-[calc(100%+12px)] right-0 z-[75]",
        "w-[300px] max-w-[calc(100vw-32px)]",
        exiting ? "atico-teaser-exit" : "",
      ].join(" ")}
    >
      <style>{TEASER_CSS}</style>

      {/* کارت شیشه‌ای با بوردر گرادیانی بنفش→نارنجی */}
      <div className="atico-teaser-card relative">
        {/* لایهٔ بوردر گرادیانی + glow ملایم */}
        <div
          aria-hidden="true"
          className="absolute -inset-px rounded-[28px] bg-[linear-gradient(135deg,rgba(168,85,247,0.85)_0%,rgba(124,58,237,0.5)_45%,rgba(255,77,0,0.9)_100%)] shadow-[0_0_18px_rgba(168,85,247,0.35),0_0_22px_rgba(255,77,0,0.25)]"
        />
        {/* بدنهٔ شیشه‌ای تیره */}
        <div className="relative rounded-[27px] bg-[rgba(20,18,40,0.85)] p-4 backdrop-blur-md">
          {/* ماسکات (S5.3+): فقط mascot.png؛ نبود/خرابی ⇐ هیچ تصویری — حباب فقط متن */}
          {mascotOk ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src="/chat/mascot.png"
              alt=""
              aria-hidden="true"
              onError={() => setMascotOk(false)}
              className="atico-mascot pointer-events-none absolute -top-7 -right-4 h-20 w-20 select-none object-contain drop-shadow-[0_4px_10px_rgba(255,77,0,0.45)] sm:h-24 sm:w-24"
            />
          ) : null}

          {/* تیتر: آنلاین ⇐ Heart + (پیام صفحه‌ای | پیش‌فرض)؛ آفلاین ⇐ Moon + offline_message */}
          <div className="flex items-start gap-2">
            {isOffline ? (
              <Moon
                className="mt-1 h-5 w-5 shrink-0 text-[#FF7A1A]"
                strokeWidth={2.2}
                aria-hidden="true"
              />
            ) : (
              <Heart
                className="mt-1 h-5 w-5 shrink-0 text-[#FF7A1A]"
                strokeWidth={2.2}
                aria-hidden="true"
              />
            )}
            <h3 className="min-w-0 flex-1 text-[15px] font-extrabold leading-snug text-white">
              {titleText}
            </h3>
          </div>

          {/* متن: پیش‌فرض وضعیت، یا پیام صفحه‌ای (فقط جای متن توضیح را می‌گیرد) */}
          <p className="mt-2 text-[12.5px] leading-relaxed text-white/65">{bodyText}</p>

          {/* دکمه‌ها */}
          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openChat}
              aria-label={primaryLabel}
              className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-full bg-[linear-gradient(145deg,#FF7A1A_0%,#FF4D00_100%)] px-4 text-[13px] font-extrabold text-white shadow-[0_4px_14px_rgba(255,77,0,0.45)] transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 motion-reduce:transition-none motion-reduce:hover:transform-none"
            >
              <MessageCircle className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
              {primaryLabel}
            </button>
            <button
              type="button"
              onClick={dismiss}
              aria-label="فعلاً بعداً"
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 text-[12.5px] font-bold text-white/75 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 motion-reduce:transition-none"
            >
              فعلاً بعداً
              <X className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
            </button>
            {/* دکمهٔ تماس: فقط در حالت آنلاین؛ در آفلاین اصلاً رندر نمی‌شود */}
            {isOpenNow && phone ? (
              <a
                href={`tel:${phone}`}
                aria-label="تماس با پشتیبانی"
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 text-[12.5px] font-bold text-white/85 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 motion-reduce:transition-none"
              >
                <Phone className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
                📞 تماس
              </a>
            ) : null}
          </div>
        </div>

        {/* دم مثلثی: وسط آن باید با وسط لانچر 64px (راست: 32px) هم‌راستا باشد */}
        <div
          aria-hidden="true"
          className="absolute -bottom-[7px] right-[26px] h-4 w-4 rotate-45 rounded-[3px] bg-[rgba(20,18,40,0.85)] shadow-[3px_3px_8px_rgba(255,77,0,0.2)]"
        />
      </div>
    </div>
  )
}

