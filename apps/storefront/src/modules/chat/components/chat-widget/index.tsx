"use client"

import React, { useCallback, useEffect, useRef, useState } from "react"
import { usePathname } from "next/navigation"
import localFont from "next/font/local"

/** فونت فارسی فقط برای ریشه ویجت چت (نه کل سایت). */
const vazirmatn = localFont({ src: "../../../../../public/fonts/vazirmatn/Vazirmatn-Variable.woff2", weight: "100 900", display: "swap" })
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Baby,
  CheckCircle,
  Droplet,
  Droplets,
  Eye,
  Globe,
  Hand,
  Headset,
  HelpCircle,
  Home,
  Instagram,
  Layers,
  LayoutList,
  Linkedin,
  MessageCircle,
  MessageSquarePlus,
  Minus,
  Moon,
  PackageSearch,
  Phone,
  Plus,
  Pill,
  Scissors,
  Send,
  ShieldAlert,
  Sparkles,
  Sun,
  Target,
  Thermometer,
  TrendingDown,
  TrendingUp,
  UserCircle,
  Wand,
  Wind,
  X,
} from "lucide-react"
import ChatMessageBubble from "../chat-message"
import ChatTeaser from "./ChatTeaser"
import {
  CHAT_PAGE_LIMIT,
  ChatApiError,
  ensureChatConversation,
  fetchMessagesPage,
  getChatSettings,
  sendChatMessage,
  sendChatTyping,
  type ChatApiMessage,
  type ChatConversationStatus,
  type ChatSettingsPublic,
  type ChatUiMessage,
} from "../../data/api"
import {
  SAMPLE_STARTER_PROMPTS,
  SAMPLE_WELCOME_SUBTITLE,
  SAMPLE_WELCOME_TITLE,
  type SampleStarter,
} from "../../data/sample"
import {
  CONSULT_FLOWS,
  CUSTOM_QUESTION_LABEL,
  isConsultStarter,
  type ConsultDomain,
  type ConsultOption,
  type ConsultStep,
} from "../../data/chat-config"
import type { ChatContact, ChatContactIcon } from "../../data/contact"

/**
 * ATICO-CHAT-P6 — ویجت چت شناور (وصل‌شده به API واقعی، فقط dev).
 *
 * گفتگو با توکن مهمان (کوکی HttpOnly سمت مرورگر) مدیریت می‌شود: این کامپوننت
 * هرگز کوکی/توکن را نمی‌خواند یا ذخیره نمی‌کند؛ ensureChatConversation با
 * credentials: "include" کوکی را ارسال می‌کند و conversation_id را از JSON
 * می‌گیرد. با رفرش صفحه، همان توکن همان گفتگو را بازیابی می‌کند.
 *
 * ارسال: خوش‌بینانه با client_message_id = crypto.randomUUID() که در retry
 * ثابت می‌ماند (idempotency بک‌اند). وضعیت هر پیام: در حال ارسال / ارسال شد /
 * ارسال نشد + تلاش مجدد. پاسخ POST (201/200) و صفحه‌های GET با client_message_id
 * و id تطبیق داده می‌شوند تا پیام تکراری ساخته نشود و پیام pending ناپدید نشود.
 *
 * دریافت: polling تطبیقی — پایه ۲ ثانیه؛ بعد از ۳۰ ثانیه بی‌پیام تا ۸ ثانیه
 * تدریجی کند می‌شود و با پیام جدید به ۲ ثانیه برمی‌گردد. فقط وقتی ویجت باز
 * و تب visible است (visibilitychange → fetch فوری)؛ بدون درخواست هم‌پوشان
 * و با احترام به Retry-After روی 429. offset از تعداد پیام‌های تأییدشدهٔ سرور
 * محاسبه می‌شود و ادغام صفحه‌ها بر اساس id انجام می‌شود (پارامتر after/since
 * در سرور وجود ندارد و endpoint جدید ساخته نشده). ریکاوری 404: حداکثر یک‌بار
 * برای هر conversation id؛ گفتگوی تازه از همان مسیر guest-token ساخته می‌شود.
 *
 * ناوبری: دو نما (home = مسیرهای آغازین، chat = مکالمه) به‌همراه یک پشتهٔ
 * تاریخچه. «بازگشت» و «خانه» فقط نما را عوض می‌کنند و هرگز پیام‌ها را پاک
 * نمی‌کنند. وضعیت نما/مسیر از وضعیت پیام‌ها جدا است.
 *
 * چیدمان: در نمای شروع ارتفاع auto است و عرض دسکتاپ ~۳۵۰px است. composer فقط
 * در نمای گفت‌وگو هست و تنها لیست پیام‌ها اسکرول می‌شود. موبایل (<640px): پنل
 * تمام‌صفحه با 100dvh + safe-area + visualViewport (کیبورد مجازی)، focus trap،
 * قفل اسکرول پس‌زمینه و aria-modal واقعی. دسکتاپ (≥640px): پنل non-modal.
 */

type ChatView = "home" | "chat"

interface NavEntry {
  view: ChatView
  route: string | null
}

const MOBILE_MEDIA = "(max-width: 639.98px)"
const PDP_BAR_SELECTOR = "[data-atico-pdp-bar]"
/** فاصلهٔ پیش‌فرض launcher از پایین: بالای bottom-nav موبایل + ۱۲px. */
const NAV_OFFSET =
  "calc(var(--mobile-bottombar-h, 61px) + env(safe-area-inset-bottom, 0px) + 0.75rem)"

interface ConsultWizard {
  status: "idle" | "domain" | "active" | "done"
  domain: ConsultDomain | null
  stepIndex: number
  answers: Record<string, string[]>
}
/** فاصلهٔ launcher از لبهٔ بالایی نوار خرید PDP. */
const PDP_BAR_GAP = 12
const SCROLL_NEAR_THRESHOLD = 80
const DUPLICATE_SEND_WINDOW_MS = 600
/** فاصلهٔ پایهٔ polling (ثانیه‌ای ۲ — زیر سقف rate-limit با backoff تطبیقی). */
const POLL_BASE_MS = 2000

/* ConsultState حذف شد؛ از ConsultWizard استفاده می‌شود. */
/** سقف فاصلهٔ polling در حالت بی‌پیام. */
const POLL_MAX_MS = 8000
/** بعد از این مدت بی‌پیامی، هر بار یک پله به فاصله اضافه می‌شود. */
const POLL_BACKOFF_AFTER_MS = 30000
/** پلهٔ افزایش فاصله (۲ ثانیه). */
const POLL_BACKOFF_STEP_MS = 2000
/** توقف پیش‌فرض polling پس از 429 وقتی Retry-After نبود. */
const RATE_LIMIT_FALLBACK_MS = 10000
/** حداقل فاصلهٔ بین دو درخواست «در حال تایپ» (throttle فقط با timestamp). */
const TYPING_THROTTLE_MS = 3000

const BRAND_MARK_SRC = "/images/logo/logo-mobile-default.webp"

const STARTER_ICONS = {
  sparkles: Sparkles,
  package: PackageSearch,
  headset: Headset,
} satisfies Record<SampleStarter["icon"], React.ElementType>

const CONTACT_ICONS = {
  phone: Phone,
  instagram: Instagram,
  telegram: Send,
  whatsapp: MessageCircle,
  linkedin: Linkedin,
} satisfies Record<ChatContactIcon, React.ElementType>

/** S5 — نگاشت platform شبکهٔ اجتماعی (تنظیمات چت) به آیکون lucide. */
const SOCIAL_ICONS: Record<string, React.ElementType> = {
  instagram: Instagram,
  telegram: Send,
  whatsapp: MessageCircle,
  eitaa: MessageCircle,
  bale: MessageCircle,
  rubika: MessageCircle,
  website: Globe,
}

/** دکمهٔ آیکونی یکدست: ۴۴×۴۴ هدف لمسی + نام دسترس‌پذیر. */
const ICON_BTN_CLASS =
  "flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#4B5563] transition-colors hover:bg-[#F3F0EA] hover:text-[#1F2937] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/40 motion-reduce:transition-none"

/**
 * ادغام یک صفحهٔ پیام‌های سرور با وضعیت فعلی UI.
 *
 * - پیام سروری با id تطبیق داده می‌شود (به‌روزرسانی محتوا/زمان/وضعیت).
 * - پیام خوش‌بینانهٔ pending با client_message_id به ردیف سروری وصل می‌شود
 *   تا «در حال ارسال» به «ارسال شد» تبدیل شود و پیام تکراری ساخته نشود.
 * - پیام‌های تازه در انتها اضافه می‌شوند (ترتیب ASC پایدار می‌ماند).
 * - اگر تغییری نباشد، همان مرجع قبلی برگردانده می‌شود تا رندر تکراری نشود.
 */
function mergeServerMessages(
  prev: ChatUiMessage[],
  incoming: ChatApiMessage[]
): ChatUiMessage[] {
  if (incoming.length === 0) return prev

  const byId = new Map<string, ChatApiMessage>()
  const byClientId = new Map<string, ChatApiMessage>()
  for (const item of incoming) {
    if (typeof item.id === "string" && item.id) byId.set(item.id, item)
    if (typeof item.client_message_id === "string" && item.client_message_id) {
      byClientId.set(item.client_message_id, item)
    }
  }

  const used = new Set<string>()
  const merged: ChatUiMessage[] = prev.map((item) => {
    if (item.id) {
      const server = byId.get(item.id)
      if (server) {
        used.add(server.id)
        return {
          ...item,
          role: server.role,
          content: server.content,
          createdAt: server.created_at ?? item.createdAt,
          status: "sent" as const,
        }
      }
    }
    const byKey = byClientId.get(item.clientMessageId)
    if (byKey) {
      used.add(byKey.id)
      return {
        id: byKey.id,
        clientMessageId: item.clientMessageId,
        role: byKey.role,
        content: byKey.content,
        createdAt: byKey.created_at ?? item.createdAt,
        status: "sent" as const,
      }
    }
    return item
  })

  for (const server of incoming) {
    if (used.has(server.id)) continue
    merged.push({
      id: server.id,
      clientMessageId: server.client_message_id ?? server.id,
      role: server.role,
      content: server.content,
      createdAt: server.created_at,
      status: "sent" as const,
    })
  }

  if (merged.length === prev.length) {
    let unchanged = true
    for (let i = 0; i < merged.length; i++) {
      const a = merged[i]
      const b = prev[i]
      if (
        a.id !== b.id ||
        a.clientMessageId !== b.clientMessageId ||
        a.role !== b.role ||
        a.content !== b.content ||
        a.createdAt !== b.createdAt ||
        a.status !== b.status
      ) {
        unchanged = false
        break
      }
    }
    if (unchanged) return prev
  }
  return merged
}


const INITIAL_CONSULT: ConsultWizard = {
  status: "idle",
  domain: null,
  stepIndex: 0,
  answers: {} as Record<string, string[]>,
}

export default function ChatWidget({ contacts }: { contacts: ChatContact[] }) {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<ChatUiMessage[]>([])
  const [conversationId, setConversationId] = useState<string | null>(null)
  /** وضعیت گفتگو (از GET پیام‌ها) — برای بنر «پایان گفتگو». */
  const [conversationStatus, setConversationStatus] =
    useState<ChatConversationStatus | null>(null)
  /** کاربر «شروع گفتگوی جدید» را زده (هنوز پیام نفرستاده). */
  const [restartRequested, setRestartRequested] = useState(false)
  /** جداکنندهٔ «گفتگوی جدید» در لیست پیام‌ها. */
  const [splitAfterIndex, setSplitAfterIndex] = useState<number | null>(null)
  /** notice ریکاوری 404 (کوتاه و خودکار مخفی می‌شود). */
  const [recoveryNotice, setRecoveryNotice] = useState(false)
  /** آیا اپراتور طرف مقابل در حال تایپ است؟ (از poll موجود) */
  const [peerTyping, setPeerTyping] = useState(false)
  /** P2 — وضعیت آنلاین بودن اپراتور (از همان poll موجود؛ null ⇐ هنوز نامعلوم). */
  const [operatorOnline, setOperatorOnline] = useState<boolean | null>(null)
  /** نسل polling — برای شروع دوبارهٔ زنجیرهٔ timer بعد از توقف/ bootstrap. */
  const [pollGen, setPollGen] = useState(0)
  const [booting, setBooting] = useState(false)
  const [bootError, setBootError] = useState<string | null>(null)
  const [isVisible, setIsVisible] = useState(
    () => typeof document === "undefined" || document.visibilityState !== "hidden"
  )
  const [input, setInput] = useState("")
  const [view, setView] = useState<ChatView>("home")
  /** حباب لودینگ تا رسیدن پاسخ دستیار (و تایم‌اوت ۲۵ ثانیه‌ای). */
  const [sendingLoader, setSendingLoader] = useState<{ text: string } | null>(null)
  /** لودینگ خالص: فقط در finishConsulttrue/false است و فقط disabled دکمه‌ها را تغذیه می‌کند. */
  const isLoading = sendingLoader !== null
  const loaderTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const awaitingRef = useRef<{ at: string } | null>(null)
  /** isWaiting:true بعد از ارسال پیام کاربر یا دکمه مشاوره؛ false وقتی پاسخ assistant رسید یا تایم‌اوت ۴۵s. */
  const [isWaiting, setIsWaiting] = useState(false)
  const waitingStartRef = useRef<number | null>(null) // حداقل نمایش ۸۰۰ms
  const waitingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null) // ۴۵s تایم‌اوت
  const consultDebounceRef = useRef<number | null>(null) // debounce دکمه مشاوره دوباره

  const clearWaiting = useCallback(() => {
    if (waitingTimeoutRef.current) {
      clearTimeout(waitingTimeoutRef.current)
      waitingTimeoutRef.current = null
    }
    // حداقل ۸۰۰ms نمایش indicator
    const elapsed = waitingStartRef.current ? Date.now() - waitingStartRef.current : 0
    if (elapsed < 800) {
      setTimeout(() => setIsWaiting(false), 800 - elapsed)
    } else {
      setIsWaiting(false)
    }
    waitingStartRef.current = null
  }, [])

  const clearLoader = useCallback(() => {
    if (loaderTimerRef.current) {
      clearTimeout(loaderTimerRef.current)
      loaderTimerRef.current = null
    }
    setSendingLoader(null)
  }, [])

  // پاک‌کردن لودینگ و isWaiting بلافاصله پس از رسیدن پاسخ دستیار (پولینگ پیام‌ها)
  useEffect(() => {
    if (!sendingLoader && !isWaiting) return
    const since = awaitingRef.current ? awaitingRef.current.at : null
    const arrived = since
      ? messages.some(
          (m) => m.role !== "customer" && m.createdAt && m.createdAt >= since
        )
      : false
    if (arrived || (!sendingLoader && isWaiting)) {
      clearLoader()
      clearWaiting()
      if (waitingTimeoutRef.current) {
        clearTimeout(waitingTimeoutRef.current)
        waitingTimeoutRef.current = null
      }
    }
  }, [messages, sendingLoader, isWaiting, clearLoader, clearWaiting])
const [consult, setConsult] = useState<ConsultWizard>(INITIAL_CONSULT)

const CONSULT_ICONS: Record<string, React.ComponentType<React.SVGProps<SVGSVGElement>>> = {
  AlertTriangle,
  Baby,
  CheckCircle,
  Droplet,
  Droplets,
  Eye,
  Hand,
  HelpCircle,
  Layers,
  LayoutList,
  Minus,
  Moon,
  Pill,
  Plus,
  Scissors,
  ShieldAlert,
  Sun,
  Target,
  Thermometer,
  TrendingDown,
  TrendingUp,
  UserCircle,
  Wand,
  Wind,
  X,
}
  const [route, setRoute] = useState<string | null>(null)
  const [history, setHistory] = useState<NavEntry[]>([])
  const [isMobile, setIsMobile] = useState(false)
  const [launcherBottom, setLauncherBottom] = useState(NAV_OFFSET)
  const [vvBox, setVvBox] = useState<{ h: number; t: number } | null>(null)
  const [logoOk, setLogoOk] = useState(true)
  const [showPhone, setShowPhone] = useState(false)
  const [phone, setPhone] = useState("")
  /**
   * S5 — تنظیمات عمومی چت (یک‌بار در mount، بدون polling).
   * null یعنی «دریافت نشد» ⇒ رفتار فعلی ویجت بدون تغییر ادامه می‌یابد.
   */
  const [chatSettings, setChatSettings] = useState<ChatSettingsPublic | null>(null)

  const panelRef = useRef<HTMLDivElement | null>(null)
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLTextAreaElement | null>(null)
  const lastFocusedRef = useRef<HTMLElement | null>(null)
  const nearBottomRef = useRef(true)
  const messagesEndRef = useRef<HTMLDivElement | null>(null)
  const composingRef = useRef(false)
  const lastSentRef = useRef<{ text: string; ts: number } | null>(null)

  // مرجع‌های همزمانی: شناسهٔ گفتگو، شمار پیام‌های تأییدشدهٔ سرور (مبنای
  // offset)، درخواست در جریان، و توقف موقت polling پس از 429.
  const conversationIdRef = useRef<string | null>(null)
  const serverCountRef = useRef(0)
  const requestInFlightRef = useRef(false)
  const pollPauseUntilRef = useRef(0)
  const bootedRef = useRef(false)
  /** قفل ضد لوپ ریکاوری 404: حداکثر یک ریکاوری برای هر conversation id. */
  const recoveredIdsRef = useRef<Set<string>>(new Set())
  /** جلوگیری از ریکاوری هم‌زمان چند 404. */
  const recoveryInFlightRef = useRef(false)
  /** true = polling متوقف شده (ریکاوری شکست خورده) تا لوپ بسته شود. */
  const pollingStoppedRef = useRef(false)
  /** زمان آخرین پیام دریافتی (مبنای backoff تطبیقی). */
  const lastMessageAtRef = useRef<number>(0)
  /** درخواست فوری (بعد از ارسال یا visibilitychange) بدون انتظار timer. */
  const pollNowRef = useRef<(() => void) | null>(null)
  /** تب یک‌بار مخفی شده — با بازگشت، اولین fetch باید فوری باشد. */
  const wasHiddenRef = useRef(false)
  /** آخرین زمان ارسال موفق/ارسال‌شدهٔ typing (throttle فقط با timestamp). */
  const lastTypingSentAtRef = useRef(0)
  /** اگر typing برای گفتگویی 404 گرفت، برای همان متوقف می‌شود (بدون لوپ). */
  const typingStoppedCidRef = useRef<string | null>(null)

  const pathname = usePathname()

  /** تماس تلفنی معتبر (حداکثر یکی از site-settings می‌رسد)؛ هدر لینک tel: است. */
  const phoneContact =
    contacts.find((contact) => contact.icon === "phone") ?? null

  // ── breakpoint دسکتاپ/موبایل (یکسان با sm: در CSS) ──────────────────────
  useEffect(() => {
    if (typeof window === "undefined") return
    const mq = window.matchMedia(MOBILE_MEDIA)
    const update = () => setIsMobile(mq.matches)
    update()
    mq.addEventListener("change", update)
    return () => mq.removeEventListener("change", update)
  }, [])

  // ── visibility تب: polling فقط در تب فعال ────────────────────────────────
  useEffect(() => {
    const onVisibility = () => {
      const visible = document.visibilityState !== "hidden"
      if (!visible) wasHiddenRef.current = true
      setIsVisible(visible)
    }
    document.addEventListener("visibilitychange", onVisibility)
    return () => document.removeEventListener("visibilitychange", onVisibility)
  }, [])

  // ── S5: دریافت تنظیمات چت — دقیقاً یک‌بار در mount (بدون polling) ─────────
  useEffect(() => {
    let cancelled = false
    void getChatSettings().then((s) => {
      if (!cancelled) setChatSettings(s)
    })
    return () => {
      cancelled = true
    }
  }, [])

  /** S5 — آیا چت «الان» باز است؟ (fallback: باز، تا رفتار فعلی عوض نشود) */
  const isOpenNow = chatSettings ? chatSettings.is_open_now : true

  /** S5.3 — در آفلاین ردیف پایین کلاً خالی می‌شود (social فقط در نوار آفلاین ⇒ یکتا). */
  const visibleContacts = isOpenNow ? contacts : []

  // ── ریکاوری 404: ساخت گفتگوی تازه با همان کوکی (حداکثر ۱ بار برای هر id) ──
  const recoverConversation = useCallback(
    async (failedId: string): Promise<boolean> => {
      // قفل ضد لوپ: اگر برای همین id قبلاً ریکاوری شده، دیگر نساز.
      if (recoveredIdsRef.current.has(failedId)) {
        pollingStoppedRef.current = true
        setBootError(
          "گفتگوی قبلی در دسترس نیست و بازیابی ممکن نشد. لطفاً دوباره تلاش کنید."
        )
        return false
      }
      if (recoveryInFlightRef.current) return false
      recoveryInFlightRef.current = true
      try {
        const nextId = await ensureChatConversation()
        if (!nextId || nextId === failedId) {
          pollingStoppedRef.current = true
          setBootError("ساخت گفتگوی تازه ممکن نشد. لطفاً دوباره تلاش کنید.")
          return false
        }
        recoveredIdsRef.current.add(failedId)
        conversationIdRef.current = nextId
        setConversationId(nextId)
        bootedRef.current = true
        serverCountRef.current = 0
        lastMessageAtRef.current = Date.now()
        setMessages([])
        setSplitAfterIndex(null)
        setRestartRequested(false)
        setConversationStatus(null)
        setRecoveryNotice(true)
        pollingStoppedRef.current = false
        return true
      } catch {
        pollingStoppedRef.current = true
        setBootError("ساخت گفتگوی تازه ممکن نشد. لطفاً دوباره تلاش کنید.")
        return false
      } finally {
        recoveryInFlightRef.current = false
      }
    },
    []
  )

  // ── بارگذاری یک صفحه از پیام‌ها (idempotent روی offset تأییدشده) ─────────
  const loadPage = useCallback(async (offset: number) => {
    const cid = conversationIdRef.current
    if (!cid || requestInFlightRef.current) return
    requestInFlightRef.current = true
    /** اگر 404 دیده شد، ریکاوری بعد از آزادشدن قفل انجام می‌شود. */
    let needsRecovery = false
    try {
      const page = await fetchMessagesPage(cid, offset, CHAT_PAGE_LIMIT)
      if (cid !== conversationIdRef.current) return
      serverCountRef.current = offset + page.messages.length
      if (page.messages.length > 0) {
        lastMessageAtRef.current = Date.now()
      }
      if (page.status) setConversationStatus(page.status)
      // نشانگر «اپراتور در حال تایپ» — از همان poll؛ با پیام جدید یا
      // انقضای TTL سرور خودش false می‌شود (بدون هیچ poll اضافه).
      setPeerTyping(page.peerTyping)
      // P2 — حضور اپراتور از همان poll؛ فیلد غایب ⇐ null (چیپ پنهان).
      setOperatorOnline(
        typeof page.operatorOnline === "boolean" ? page.operatorOnline : null
      )
      setMessages((prev) => mergeServerMessages(prev, page.messages))
      setBootError(null)
      // اگر polling قبلاً متوقف شده بود (ریکاوری ناموفق/ 404 دوم) و حالا
      // دریافت موفق است → زنجیره دوباره شروع می‌شود.
      if (pollingStoppedRef.current) {
        pollingStoppedRef.current = false
        setPollGen((g) => g + 1)
      }
    } catch (error) {
      if (cid !== conversationIdRef.current) return
      // ── ریکاوری 404: فقط یک‌بار برای هر id؛ شکست → توقف polling ──
      if (error instanceof ChatApiError && error.status === 404) {
        needsRecovery = true
      } else if (error instanceof ChatApiError && error.kind === "rate_limit") {
        pollPauseUntilRef.current =
          Date.now() + (error.retryAfterMs ?? RATE_LIMIT_FALLBACK_MS)
        return
      } else if (offset === 0) {
        // خطای صفحهٔ اول قابل نمایش است؛ خطای polling بی‌صدا نادیده می‌شود
        // تا کاربر در میانهٔ بررسی پیام‌ها مزاحم نشود.
        setBootError(
          error instanceof ChatApiError
            ? error.message
            : "دریافت پیام‌ها ناموفق بود. دوباره تلاش کنید."
        )
      }
    } finally {
      requestInFlightRef.current = false
    }

    if (needsRecovery) {
      const recovered = await recoverConversation(cid)
      // گفتگوی تازه ساخته شد — صفحهٔ اول آن را بار می‌کنیم (قفل آزاد است).
      if (recovered && conversationIdRef.current !== cid) {
        await loadPage(0)
      }
    }
  }, [recoverConversation])

  // ── گفتگو: ساخت/بازیابی با کوکی + بارگذاری صفحهٔ اول ─────────────────────
  const bootstrap = useCallback(async () => {
    if (bootedRef.current) {
      await loadPage(0)
      return
    }
    setBooting(true)
    setBootError(null)
    try {
      const id = await ensureChatConversation()
      conversationIdRef.current = id
      setConversationId(id)
      bootedRef.current = true
      serverCountRef.current = 0
      lastMessageAtRef.current = Date.now()
      pollingStoppedRef.current = false
      setConversationStatus(null)
      setPeerTyping(false)
      setRestartRequested(false)
      setSplitAfterIndex(null)
      setMessages([])
      // شروع دوبارهٔ زنجیرهٔ polling (اگر قبلاً متوقف شده بود)
      setPollGen((g) => g + 1)
      await loadPage(0)
    } catch (error) {
      setBootError(
        error instanceof ChatApiError
          ? error.message
          : "برقراری ارتباط با گفتگو ناموفق بود. دوباره تلاش کنید."
      )
    } finally {
      setBooting(false)
    }
  }, [loadPage])

  // ── notice ریکاوری: خودکار بعد از ۵ ثانیه مخفی می‌شود ────────────────────
  useEffect(() => {
    if (!recoveryNotice) return
    const t = window.setTimeout(() => setRecoveryNotice(false), 5000)
    return () => window.clearTimeout(t)
  }, [recoveryNotice])

  // ── پایان گفتگو: با فعال‌شدن دوبارهٔ status، بنر و «شروع جدید» خودکار جمع می‌شوند
  useEffect(() => {
    if (conversationStatus && conversationStatus !== "closed") {
      setRestartRequested(false)
    }
  }, [conversationStatus])

  // ── polling تطبیقی: پایه ۲s، بعد از ۳۰s بی‌پیام پله‌ای تا ۸s، بدون هم‌پوشانی
  //    (درخواست فوری: بعد از ارسال و برگشت به تب با pollNowRef) ──────────────
  useEffect(() => {
    if (!open || !isVisible) return
    if (pollingStoppedRef.current) return
    let disposed = false
    let timer: number | null = null

    const currentDelay = (): number => {
      const idle = Date.now() - lastMessageAtRef.current
      if (idle < POLL_BACKOFF_AFTER_MS) return POLL_BASE_MS
      const steps = Math.floor((idle - POLL_BACKOFF_AFTER_MS) / POLL_BACKOFF_STEP_MS) + 1
      return Math.min(POLL_BASE_MS + steps * POLL_BACKOFF_STEP_MS, POLL_MAX_MS)
    }

    const schedule = (ms: number) => {
      if (disposed) return
      timer = window.setTimeout(run, ms)
    }

    const run = async () => {
      if (disposed) return
      if (pollingStoppedRef.current) return
      if (Date.now() < pollPauseUntilRef.current) {
        schedule(pollPauseUntilRef.current - Date.now())
        return
      }
      // بدون درخواست هم‌زمان: اگر درخواستی در جریان است، بعداً دوباره
      if (!requestInFlightRef.current) {
        await loadPage(serverCountRef.current)
      }
      if (disposed) return
      schedule(currentDelay())
    }

    // درخواست فوری (بی‌درنگ، بدون انتظار timer) — بعد از ارسال / بازگشت به تب
    pollNowRef.current = () => {
      if (disposed || requestInFlightRef.current) return
      if (timer !== null) window.clearTimeout(timer)
      void run()
    }

    if (wasHiddenRef.current) {
      // برگشت از تب مخفی → اولین fetch فوری
      wasHiddenRef.current = false
      schedule(0)
    } else {
      schedule(currentDelay())
    }

    return () => {
      disposed = true
      if (timer !== null) window.clearTimeout(timer)
      pollNowRef.current = null
    }
  }, [open, isVisible, conversationId, pollGen, loadPage])

  // بارگذاری گفتگو هنگام باز شدن ویجت.
  useEffect(() => {
    if (!open) return
    let cancelled = false
    void (async () => {
      await bootstrap()
      if (cancelled) return
    })()
    return () => {
      cancelled = true
    }
  }, [open, bootstrap])

  // ── ناوبری: نما/مسیر مستقل از پیام‌ها ──────────────────────────────────────
  const navigate = useCallback(
    (next: ChatView, routeId: string | null = null) => {
      setHistory((h) => [...h, { view, route }])
      setView(next)
      setRoute(routeId)
    },
    [view, route]
  )

  const goBack = useCallback(() => {
    if (history.length === 0) return
    const prev = history[history.length - 1]
    setHistory((h) => h.slice(0, -1))
    setView(prev.view)
    setRoute(prev.route)
  }, [history])

  const goHome = useCallback(() => {
    if (view === "home") return
    navigate("home", null)
  }, [view, navigate])

  const continueChat = useCallback(() => {
    if (messages.length === 0) return
    navigate("chat", route)
  }, [messages.length, route, navigate])

  /**
   * «شروع گفتگوی جدید» روی گفتگوی پایان‌یافته.
   *
   * گفتگوی جداگانه ساخته نمی‌شود: فقط ارسال باز می‌شود و جداکنندهٔ
   * «گفتگوی جدید» در لیست می‌افتد. اولین پیام مشتری همان گفتگو را
   * اتمیک باز می‌کند (bumpConversationForCustomerMessage از زیرگام A).
   */
  const startNewConversation = useCallback(() => {
    // debounce ۱۰۰۰ms روی کلیک «گفتگوی جدید»
    const now = Date.now()
    if (consultDebounceRef.current && now - consultDebounceRef.current < 1000) return
    consultDebounceRef.current = now

    setRestartRequested(true)
    setSplitAfterIndex(messages.length)
    // reset تمام状態 مشاوره (step، answers، selections، lastButtons، isWaiting)
    setConsult({
      status: "idle",
      domain: null,
      stepIndex: 0,
      answers: {} as Record<string, string[]>,
    })
    setIsWaiting(false)
  }, [messages.length])

  /** گفتگوی پایان‌یافته تا زدن «شروع گفتگوی جدید» ارسال نمی‌پذیرد. */
  const sendLocked = conversationStatus === "closed" && !restartRequested

  // ── ارسال واقعی: خوش‌بینانه با client_message_id ثابت در retry ────────────
  const sendMessage = useCallback(async (message: ChatUiMessage) => {
    const cid = conversationIdRef.current
    if (!cid) {
      // گفتگو هنوز آماده نیست؛ پیام در حالت خطا می‌ماند و retry ممکن است.
      setMessages((prev) =>
        prev.map((m) =>
          m.clientMessageId === message.clientMessageId
            ? { ...m, status: "failed" }
            : m
        )
      )
      return
    }
    try {
      const data = await sendChatMessage(cid, {
        content: message.content,
        clientMessageId: message.clientMessageId,
      })
      if (cid !== conversationIdRef.current) return
      setMessages((prev) =>
        prev.map((m) => {
          if (m.clientMessageId !== message.clientMessageId) return m
          return {
            id: data.id,
            clientMessageId: message.clientMessageId,
            role: data.role,
            content: data.content,
            // پاسخ POST ممکن است created_at تهی باشد؛ زمان خوش‌بینانه حفظ
            // می‌شود و با صفحهٔ GET جایگزین می‌شود.
            createdAt: data.created_at ?? m.createdAt,
            status: "sent" as const,
          }
        })
      )
      // fetch فوری بعد از ارسال (بدون انتظار فاصلهٔ polling)
      pollNowRef.current?.()
    } catch (error) {
      if (cid !== conversationIdRef.current) return
      // 404 حین ارسال: ارسال خودکار مجدد ممنوع — متن در ورودی می‌ماند
      // و ریکاوری یک‌باره (همان مسیر loadPage) انجام می‌شود.
      const isGone = error instanceof ChatApiError && error.status === 404
      setMessages((prev) =>
        prev.map((m) =>
          m.clientMessageId === message.clientMessageId
            ? { ...m, status: "failed" }
            : m
        )
      )
      if (isGone) {
        // متن پیام شکست‌خورده را در ورودی نگه می‌داریم (اگر خالی است).
        setInput((prev) => (prev.trim().length > 0 ? prev : message.content))
        void (async () => {
          const recovered = await recoverConversation(cid)
          if (recovered && conversationIdRef.current !== cid) {
            await loadPage(0)
          }
        })()
      }
    }
  }, [recoverConversation, loadPage])

  const retrySend = useCallback(
    (message: ChatUiMessage) => {
      setMessages((prev) =>
        prev.map((m) =>
          m.clientMessageId === message.clientMessageId
            ? { ...m, status: "sending" }
            : m
        )
      )
      void sendMessage(message)
    },
    [sendMessage]
  )

  /**
   * ارسال نشانگر «در حال تایپ» با throttle فقط-m_timestamp (حداکثر ۱ درخواست
   * در هر ۳ ثانیه؛ بدون setTimeout زنجیره‌ای). قواعد:
   *  - فقط وقتی متن ورودی واقعاً غیرخالی است.
   *  - بعد از ارسال پیام یا خالی‌شدن ورودی دیگر فرستاده نمی‌شود (کالر
   *    شرط را بررسی می‌کند؛ اینجا فقط guard نهایی است).
   *  - شکست بی‌صدا نادیده گرفته می‌شود (بدون ارور/retry/تأثیر روی پیام).
   *  - 404 → typing برای همین گفتگو متوقف می‌شود؛ هیچ ریکاوری یا لوپی
   *    ساخته نمی‌شود (ریکاوری 404 پیام‌ها دست‌نخورده باقی می‌ماند).
   */
  const maybeSendTyping = useCallback(() => {
    const cid = conversationIdRef.current
    if (!cid) return
    if (typingStoppedCidRef.current === cid) return
    const now = Date.now()
    if (now - lastTypingSentAtRef.current < TYPING_THROTTLE_MS) return
    lastTypingSentAtRef.current = now
    void sendChatTyping(cid).then((result) => {
      if (result === "gone") {
        typingStoppedCidRef.current = cid
      }
    })
  }, [])

  /** افزودن پیام مشتری به UI و ارسال با شناسهٔ یکتا و پایدار. */
  const enqueueMessage = useCallback(
    (rawText: string) => {
      const trimmed = rawText.trim()
      if (!trimmed) return false
      const now = Date.now()
      const last = lastSentRef.current
      if (last && last.text === trimmed && now - last.ts < DUPLICATE_SEND_WINDOW_MS) {
        return false
      }
      lastSentRef.current = { text: trimmed, ts: now }

      const clientMessageId = crypto.randomUUID()
      const optimistic: ChatUiMessage = {
        id: null,
        clientMessageId,
        role: "customer",
        content: trimmed,
        createdAt: new Date().toISOString(),
        status: "sending",
      }
      setMessages((prev) => [...prev, optimistic])
      awaitingRef.current = { at: new Date().toISOString() }
      setSendingLoader({
        text: consult.status === "active"
          ? "در حال انتخاب بهترین محصولات برای شما…"
          : "دستیار آتیکو در حال بررسی…",
      })
      loaderTimerRef.current = setTimeout(() => {
        loaderTimerRef.current = null
        setSendingLoader(null)
        setMessages((prev) => [
          ...prev,
          {
            id: null,
            clientMessageId: "chat_loader_timeout_" + crypto.randomUUID(),
            role: "system",
            content: "کمی طول کشید، دوباره امتحان کنید",
            createdAt: new Date().toISOString(),
            status: "sent",
          },
        ])
      }, 25000)
      void sendMessage(optimistic)
      return true
    },
    [sendMessage]
  )

  const handleSend = useCallback(() => {
    const ok = enqueueMessage(input)
    if (!ok) return
    setInput("")
    lastTypingSentAtRef.current = 0
    const el = inputRef.current
    if (el) el.style.height = "auto"
    if (view === "home") navigate("chat", null)
    // typed indicator: کاربر پیام فرستاد ⇒ در حال انتظار پاسخ است
    setIsWaiting(true)
    waitingStartRef.current = Date.now()
    if (waitingTimeoutRef.current) {
      clearTimeout(waitingTimeoutRef.current)
      waitingTimeoutRef.current = null
    }
    waitingTimeoutRef.current = setTimeout(() => {
      setIsWaiting(false)
      waitingStartRef.current = null
      // نمایش پیام تایم‌اوت
      const timeoutMsg: ChatUiMessage = {
        id: null,
        clientMessageId: "chat_timeout_" + crypto.randomUUID(),
        role: "system",
        content: "کمی طول کشید، دوباره تلاش کنید",
        createdAt: new Date().toISOString(),
        status: "sent",
      }
      setMessages((prev) => [...prev, timeoutMsg])
    }, 45000)
  }, [enqueueMessage, input, view, navigate])

  const handleStarterClick = useCallback(
    (starter: SampleStarter) => {
      // مسیر «مشاوره»: پنل مرحله‌ای از chat-config.ts سمت کلاینت اجرا می‌شود
      // (سؤال‌های ثابت، بدون AI و بدون پیام به بک‌اند).
      if (starter.id === "consult") {
        setConsult({
          status: "domain",
          domain: null,
          stepIndex: 0,
          answers: {} as Record<string, string[]>,
        })
        navigate("chat", starter.id)
        return
      }
      // روی گفتگوی پایان‌یافته: اول جداکننده/بازشدن ثبت می‌شود، سپس ارسال
      // (اولین پیامِ همان گفتگو را طبق زیرگام A باز می‌کند — گفتگوی تازه نه).
      if (conversationStatus === "closed" && !restartRequested) {
        setRestartRequested(true)
        setSplitAfterIndex(messages.length)
      }
      // مسیرهای شروع به‌عنوان پیام واقعی مشتری ارسال می‌شوند؛ هیچ پاسخ
      // نمونه یا تایمر ساختگی در کار نیست.
      const ok = enqueueMessage(starter.title)
      if (ok) navigate("chat", starter.id)
    },
    [enqueueMessage, navigate, conversationStatus, restartRequested, messages.length]
  )

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // IME: در حین composition، Enter تأیید composition است نه ارسال
    if (e.nativeEvent.isComposing || composingRef.current || e.keyCode === 229) {
      return
    }
    // Enter ارسال می‌کند، Shift+Enter خط جدید
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  /** انتخاب گزینهٔ سریع در مسیر مشاوره (پاسخ‌ها در state ویجت نگهداری می‌شوند). */
  const flowByDomain = useCallback(
    (domain: ConsultDomain | null) => CONSULT_FLOWS.find((f) => f.domain === domain),
    []
  )

  const currentStep = useCallback((): ConsultStep | null => {
    if (consult.status !== "active" || !consult.domain) return null
    const flow = flowByDomain(consult.domain)
    return flow?.steps[consult.stepIndex] ?? null
  }, [consult, flowByDomain])

  const isNoneOption = (option: ConsultOption) => option.label === "هیچکدام"

  /** تیک زدن/بندیدن چیپ در مرحلهٔ multi. «هیچکدام» بقیه تیک‌ها را پاک می‌کند. */
  const toggleConsultOption = useCallback(
    (stepId: string, optionId: string) => {
      const step = currentStep()
      if (!step || step.type !== "multi") return
      const option = step.options.find((o) => o.id === optionId)
      if (!option) return
      const current = consult.answers[stepId] ?? []
      let next: string[]
      if (isNoneOption(option)) {
        // «هیچکدام» معادل انتخاب خالی است: هرگز در پیام/متادیتا ذخیره نمی‌شود.
        next = []
      } else if (current.includes(optionId)) {
        next = current.filter((id) => {
          const o = step.options.find((opt) => opt.id === id)
          return id !== optionId && (!o || !isNoneOption(o))
        })
      } else {
        const hasNone = current.some((id) =>
          step.options.some((o) => o.id === id && isNoneOption(o))
        )
        const cleaned = hasNone ? [] : current
        if (step.maxSelect && cleaned.length >= step.maxSelect) return
        next = [...cleaned, optionId]
      }
      setConsult((prev) => ({ ...prev, answers: { ...prev.answers, [stepId]: next } }))
    },
    [consult, currentStep]
  )

  const goConsultNext = useCallback(() => {
    setConsult((prev) => ({ ...prev, stepIndex: prev.stepIndex + 1 }))
  }, [])

  const goConsultBack = useCallback(() => {
    setConsult((prev) => ({ ...prev, stepIndex: Math.max(0, prev.stepIndex - 1) }))
  }, [])

  const pickConsultDomain = useCallback((domain: ConsultDomain) => {
    setConsult({
      status: "active",
      domain,
      stepIndex: 0,
      answers: {} as Record<string, string[]>,
    })
  }, [])

  /** ثبت پاسخ نهایی و ارسال یک پیام با metadata به بک‌اند (بدون درخواست در وسط مسیر). */
  const finishConsult = useCallback(async (wizard: ConsultWizard = consult) => {
    if (wizard.status !== "active" || !wizard.domain) return
    const flow = flowByDomain(wizard.domain)
    if (!flow) return
    const domain = wizard.domain
    // «هیچکدام» (none) و بخش‌های خالی هرگز در پیام/متادیتای مشتری ذخیره نمی‌شوند.
    const answers: Record<string, string[]> = {}
    for (const [stepId, ids] of Object.entries(wizard.answers)) {
      const filtered = (ids ?? []).filter((id) => id !== "none")
      if (filtered.length > 0) answers[stepId] = filtered
    }
    const keywords: string[] = []
    for (const step of flow.steps) {
      const ids = answers[step.id] ?? []
      for (const id of ids) {
        const opt = step.options.find((o) => o.id === id)
        keywords.push(...(opt?.keywords ?? []))
      }
    }
    const uniqueKeywords = Array.from(new Set(keywords))
    const cid = conversationIdRef.current
    if (!cid) return
    const clientMessageId = crypto.randomUUID()
    const content = `ثبت نتیجه مشاوره: ${domain === "skin" ? "پوست" : "مو"}`
    const optimistic: ChatUiMessage = {
      id: null,
      clientMessageId,
      role: "customer",
      content,
      createdAt: new Date().toISOString(),
      status: "sending",
    }
    setMessages((prev) => [...prev, optimistic])
    awaitingRef.current = { at: new Date().toISOString() }
    setIsWaiting(true)
    waitingStartRef.current = Date.now()
    setSendingLoader({ text: "در حال انتخاب بهترین محصولات برای شما…" })
    loaderTimerRef.current = setTimeout(() => {
      loaderTimerRef.current = null
      setSendingLoader(null)
      setMessages((prev) => [
        ...prev,
        {
          id: null,
          clientMessageId: "chat_loader_timeout_" + crypto.randomUUID(),
          role: "system",
          content: "کمی طول کشید، دوباره امتحان کنید",
          createdAt: new Date().toISOString(),
          status: "sent",
        },
      ])
    }, 25000)
    try {
      await sendChatMessage(cid, {
        content,
        clientMessageId,
        metadata: {
          type: "consult_result",
          domain,
          answers,
          keywords: uniqueKeywords,
        },
      })
      setMessages((prev) =>
        prev.map((m) =>
          m.clientMessageId === clientMessageId ? { ...m, status: "sent" } : m
        )
      )
      setConsult((prev) => ({ ...prev, status: "done" }))
    } catch {
      setMessages((prev) =>
        prev.map((m) =>
          m.clientMessageId === clientMessageId ? { ...m, status: "failed" } : m
        )
      )
    } finally {
      // هم در موفقیت، هم در خطا، هم در تایم‌اوت: لودینگ پاک و تایمر لغو
      clearTimeout(loaderTimerRef.current)
      loaderTimerRef.current = null
      setSendingLoader(null)
    }
  }, [consult, flowByDomain])

  const handleSingle = useCallback((optionId: string) => {
    const step = currentStep()
    if (!step || step.type !== "single") return
    // مقدار انتخاب‌شده (بشمول مرحلهٔ بودجه) بلافاصله در state ذخیره و سپس
    // با حال تازهٔ state به finishConsult می‌رود تا انتخاب «none» ناشد.
    const next = { ...consult, answers: { ...consult.answers, [step.id]: [optionId] } }
    setConsult(next)
    const flow = flowByDomain(next.domain)
    const isLast = flow ? next.stepIndex >= flow.steps.length - 1 : false
    if (isLast) {
      void finishConsult(next)
    } else {
      goConsultNext()
    }
  }, [consult, currentStep, flowByDomain, goConsultNext, finishConsult])

  const confirmMulti = useCallback(() => {
    const step = currentStep()
    if (!step || step.type !== "multi") return
    const flow = flowByDomain(consult.domain)
    const isLast = flow ? consult.stepIndex >= flow.steps.length - 1 : false
    if (isLast) {
      void finishConsult()
    } else {
      goConsultNext()
    }
  }, [consult, currentStep, flowByDomain, goConsultNext, finishConsult])

  /** «مشاوره جدید»: ریست کامل مشاوره + پیام شروع با quick-replies چিপ‌های نوع پوست. */
  const handleRestart = useCallback(() => {
    // debounce ۱۰۰۰ms روی کلیک «مشاوره جدید»
    const now = Date.now()
    if (consultDebounceRef.current && now - consultDebounceRef.current < 1000) return
    consultDebounceRef.current = now

    setRestartRequested(true)
    setSplitAfterIndex(messages.length)
    // ریست کامل 상태 مشاوره: step، answers، isWaiting
    setConsult(INITIAL_CONSULT)
    setIsWaiting(false)
    // جداکننده «— مشاوره جدید —» باقی می‌ماند؛ دکمه‌های پیام‌های قبلی disabled می‌شوند
    setMessages((prev) => [
      ...prev,
      {
        id: null,
        clientMessageId: "consult_separator_" + crypto.randomUUID(),
        role: "system",
        content: "— مشاوره جدید —",
        createdAt: new Date().toISOString(),
        status: "sent",
      },
    ])
    // اسکرول به انتهای پیام‌ها
    void requestAnimationFrame(() => {
      const panel = panelRef.current
      if (panel) panel.scrollIntoView?.({ behavior: "smooth", block: "end" })
    })
  }, [messages.length, panelRef])

  const handleConsultButton = useCallback((label: string) => {
    if (label === "مشاوره جدید") {
      void handleRestart()
      return
    }
    if (label === "مشاوره دوباره") {
      void handleRestart()
      return
    }
    if (label === "سوال دیگه دارم") {
      setConsult({
        status: "idle",
        domain: null,
        stepIndex: 0,
        answers: {} as Record<string, string[]>,
      })
      inputRef.current?.focus()
      return
    }
    if (label === "صحبت با اپراتور") {
      setShowPhone(true)
      return
    }
  }, [])

  // ── اسکرول به انتهای لیست پیام‌ها ────────────────────────────────────────
  useEffect(() => {
    if (view !== "chat") return
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" })
  }, [messages.length, isWaiting, view])

  // ── Escape + focus trap ───────────────────────────────────────────────────
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault()
        setOpen(false)
        return
      }
      if (e.key !== "Tab") return
      const trapRoot = isMobile ? panelRef.current : null
      if (!trapRoot) return
      const focusables = Array.from(
        trapRoot.querySelectorAll<HTMLElement>(
          "button, textarea, [href], a[href], input, select, [tabindex]:not([tabindex='-1'])"
        )
      ).filter((el) => !el.hasAttribute("disabled") && el.offsetParent !== null)
      if (focusables.length === 0) return
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      const active = document.activeElement as HTMLElement | null
      if (e.shiftKey && (active === first || !trapRoot.contains(active))) {
        e.preventDefault()
        last.focus({ preventScroll: true })
      } else if (!e.shiftKey && active === last) {
        e.preventDefault()
        first.focus({ preventScroll: true })
      }
    }
    window.addEventListener("keydown", onKey, true)
    return () => window.removeEventListener("keydown", onKey, true)
  }, [open, isMobile])

  // ── قفل اسکرول پس‌زمینه فقط در حالت modal موبایل ──────────────────────────
  useEffect(() => {
    if (!open || !isMobile) return
    const prev = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.body.style.overflow = prev
    }
  }, [open, isMobile])

  // ── مدیریت فوکوس هنگام باز/بسته‌شدن ────────────────────────────────────────
  // دسکتاپ: فوکوس روی textarea (در نمای گفت‌وگو). موبایل: فوکوس روی خود پنل
  // تا کیبورد ناخواسته باز نشود. روی بستن، فوکوس به عنصر قبلی معتبر
  // (launcher) برمی‌گردد.
  useEffect(() => {
    if (!open) return
    if (lastFocusedRef.current === null) {
      lastFocusedRef.current = (document.activeElement as HTMLElement | null) ?? null
    }
    const target = isMobile
      ? panelRef.current
      : view === "chat"
        ? inputRef.current
        : panelRef.current
    const raf = window.requestAnimationFrame(() => {
      target?.focus({ preventScroll: true })
    })
    return () => window.cancelAnimationFrame(raf)
  }, [open, isMobile, view])

  useEffect(() => {
    if (open) return
    const el = lastFocusedRef.current
    if (el && document.contains(el)) {
      el.focus?.({ preventScroll: true })
    }
    lastFocusedRef.current = null
  }, [open])

  // ── کیبورد مجازی: اندازه‌گیری واقعی visualViewport (با fallback به 100dvh) ──
  useEffect(() => {
    if (!open || !isMobile) {
      setVvBox(null)
      return
    }
    const vv = window.visualViewport
    if (!vv) return
    const update = () => setVvBox({ h: vv.height, t: vv.offsetTop })
    update()
    vv.addEventListener("resize", update)
    vv.addEventListener("scroll", update)
    return () => {
      vv.removeEventListener("resize", update)
      vv.removeEventListener("scroll", update)
      setVvBox(null)
    }
  }, [open, isMobile])

  // ── موقعیت launcher: بالای لبهٔ بالایی نوار خرید PDP + ۱۲px ────────────────
  // اندازه‌گیری با getBoundingClientRect + observerهای محدود (بدون حلقه‌ی
  // setState): فقط هنگام تغییر مقدار محاسبه‌شده state نوشته می‌شود.
  useEffect(() => {
    if (typeof window === "undefined") return
    if (!isMobile) {
      setLauncherBottom(NAV_OFFSET)
      return
    }

    let raf = 0
    let last = ""
    const measure = () => {
      raf = 0
      let next = NAV_OFFSET
      const bar = document.querySelector(PDP_BAR_SELECTOR)
      if (bar) {
        const rect = bar.getBoundingClientRect()
        if (rect.width > 0 && rect.height > 0) {
          const px = window.innerHeight - rect.top + PDP_BAR_GAP
          if (px > 0) next = `${px}px`
        }
      }
      if (next !== last) {
        last = next
        setLauncherBottom(next)
      }
    }
    const schedule = () => {
      if (raf) return
      raf = window.requestAnimationFrame(measure)
    }

    let ro: ResizeObserver | null = null
    const attach = () => {
      ro?.disconnect()
      const bar = document.querySelector(PDP_BAR_SELECTOR)
      if (bar) {
        ro = new ResizeObserver(schedule)
        ro.observe(bar)
      }
      schedule()
    }

    attach()
    window.addEventListener("resize", schedule)
    // mount دیرتر نوار پس از تغییر مسیر
    const late = window.setTimeout(attach, 300)
    return () => {
      window.clearTimeout(late)
      window.removeEventListener("resize", schedule)
      ro?.disconnect()
      if (raf) window.cancelAnimationFrame(raf)
    }
  }, [isMobile, pathname])

  // ── S5: چت غیرفعال ⇒ نه لانچر رندر می‌شود نه پنل (فقط وقتی مقدار قطعی false
  //    رسیده باشد؛ تا قبل از آن یا بعد از خطا، رفتار فعلی ادامه دارد). ──────
  if (chatSettings && chatSettings.is_enabled === false) return null

  const consultFlow = consult.domain !== null ? CONSULT_FLOWS.find((f) => f.domain === consult.domain) : null
  const consultStep = consult.status === "active" && consultFlow ? consultFlow.steps[consult.stepIndex] ?? null : null
  const consultFlowLength = consultFlow ? consultFlow.steps.length + 1 : 6
  const consultProgress = consult.status === "active" && consultFlow ? ((consult.stepIndex + 1) / consultFlowLength) * 100 : 0
  const consultMultiN = consultStep?.type === "multi" ? (consult.answers[consultStep.id ?? ""] ?? []).length : 0
  /** آخرین اندیس پیام assistant: دکمه‌های Fast-Reply فقط در همین حباب فعال است. */
  const lastAssistantIndex = messages.reduce((last, m, i) => (m.role !== "customer" ? i : last), -1)

  return (
    <div dir="rtl" className={vazirmatn.className}>
      {open ? (
        <div
          ref={panelRef}
          dir="rtl"
          role="dialog"
          aria-modal={isMobile ? "true" : undefined}
          aria-label="گفتگو با دستیار آتیکو"
          tabIndex={isMobile ? -1 : undefined}
          id="chat-panel"
          className={[
            // ورود: opacity + transform در ۱۸۰ms (reduced-motion در globals.css)
            "atico-chat-enter fixed inset-0 z-[80] flex h-[100dvh] flex-col overflow-hidden bg-[#F8F5EF]",
            // دسکتاپ: پنل شناور فشرده ~۳۵۰px؛ نمای شروع ارتفاع auto
            "sm:inset-auto sm:bottom-5 sm:right-5 sm:max-h-[calc(100dvh-2.5rem)] sm:w-[350px] sm:max-w-[calc(100vw-24px)] sm:rounded-[20px] sm:border sm:border-[#E9E1D4] sm:shadow-[0_8px_32px_rgba(31,41,55,0.10)]",
            view === "home" ? "sm:h-auto" : "sm:h-[560px]",
          ].join(" ")}
          style={
            isMobile && vvBox
              ? { height: `${vvBox.h}px`, top: `${vvBox.t}px` }
              : undefined
          }
        >
          {/* هدر: دکمه‌های ناوبری فقط در نما/حالت منطقی‌شان ظاهر می‌شوند */}
          <div
            className="flex min-h-[56px] shrink-0 items-center gap-1 border-b border-[#E9E1D4] bg-white px-2 sm:px-3"
            style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
          >
            {view === "chat" && history.length > 0 ? (
              <button
                type="button"
                onClick={goBack}
                aria-label="بازگشت"
                className={ICON_BTN_CLASS}
              >
                <ArrowRight className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              </button>
            ) : null}
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              {logoOk ? (
                <img
                  src={BRAND_MARK_SRC}
                  alt="آتیکو"
                  onError={() => setLogoOk(false)}
                  className="h-9 w-9 shrink-0 rounded-[10px] object-contain"
                />
              ) : null}
              <div className="flex min-w-0 flex-col items-start gap-0.5">
                <span className="truncate text-[15px] font-semibold text-[#1F2937]">
                  دستیار آتیکو
                </span>
                {/* P2 — چیپ حضور اپراتور: فقط وقتی فروشگاه باز است (is_open_now) و
                    فیلد از سرور رسیده باشد؛ در حالت آفلاین اصلاً رندر نمی‌شود. */}
                {isOpenNow && operatorOnline !== null ? (
                  <span
                    data-testid="chat-presence"
                    className="flex items-center gap-1 text-[11px] leading-none text-[#6B7280]"
                  >
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${
                        operatorOnline ? "bg-emerald-500" : "bg-slate-400"
                      }`}
                    />
                    {operatorOnline ? "اپراتور آنلاین است" : "اپراتور آفلاین است"}
                  </span>
                ) : null}
              </div>
              {/* S5.2 — آیکن تلفن هدر: فقط در حالت آنلاین (آفلاین ⇐ بدون هیچ tel: در ویجت) */}
              {phoneContact && isOpenNow ? (
                <a
                  href={phoneContact.href}
                  aria-label="تماس با آتیکو"
                  title="تماس با آتیکو (کلیک کنید تا شماره‌گیر باز شود)"
                  className={`${ICON_BTN_CLASS} text-[#C2410C] hover:text-[#9A330A]`}
                >
                  <Phone className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                </a>
              ) : null}
            </div>
            {view === "chat" ? (
              <button
                type="button"
                onClick={goHome}
                aria-label="خانهٔ چت"
                className={ICON_BTN_CLASS}
              >
                <Home className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="بستن گفتگو"
              className={ICON_BTN_CLASS}
            >
              <X className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          {/* S5.2 — نوار آفلاین: پیام + social (بدون دکمهٔ تماس؛ بدون تغییر بقیهٔ پنل) */}
          {chatSettings && !isOpenNow ? (
            <div
              dir="rtl"
              className="shrink-0 border-b border-[#F97316]/30 bg-[#FFF7ED] px-3 py-2"
              role="status"
              data-testid="chat-offline-bar"
            >
              <div className="flex flex-wrap items-center gap-2">
                <p className="min-w-0 flex-1 whitespace-pre-wrap text-[12px] leading-relaxed text-[#C2410C]">
                  {(chatSettings.offline_message?.trim() ||
                    "خارج از ساعت کاری پاسخ می‌دهیم") +
                    " — پیامت رو بنویس، بعداً پاسخ می‌دیم."}
                </p>
                {chatSettings.social_links.length > 0 ? (
                  <span className="flex shrink-0 items-center gap-0.5">
                    {chatSettings.social_links.map((link) => {
                      const Icon = SOCIAL_ICONS[link.platform] ?? Globe
                      return (
                        <a
                          key={`${link.platform}:${link.url}`}
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`شبکهٔ اجتماعی ${link.platform}`}
                          className="flex h-8 w-8 items-center justify-center rounded-full text-[#C2410C] transition-colors hover:bg-[#FDEBD9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/40 motion-reduce:transition-none"
                        >
                          <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                        </a>
                      )
                    })}
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}

          {/* ناحیهٔ اصلی: home = مسیرهای آغازین، chat = مکالمه */}
          {/* نمای شروع: ارتفاع طبیعی (بدون flex-1) تا فضای خالی نسازد.
              نمای گفت‌وگو/موبایل: flex-1 + min-h-0 تا فقط لیست پیام‌ها اسکرول شود. */}
          <div
            ref={scrollRef}
            role="log"
            aria-live="polite"
            aria-relevant="additions"
            className={
              view === "chat" || isMobile
                ? "min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-3"
                : "shrink-0 overflow-y-auto overscroll-contain px-2 py-3 sm:max-h-[calc(100dvh-180px)]"
            }
          >
            {view === "home" ? (
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 sm:px-4 sm:py-4" dir="rtl">
                <div className="max-h-full space-y-3">
                  <h2 className="text-[15px] font-semibold text-[#1F2937]">
                    {SAMPLE_WELCOME_TITLE}
                  </h2>
                  <p className="mt-1 text-[12px] leading-relaxed text-[#4B5563]">
                    {SAMPLE_WELCOME_SUBTITLE}
                  </p>
                  {messages.length > 0 ? (
                    <button
                      type="button"
                      onClick={continueChat}
                      className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[12px] border border-[#C2410C]/30 bg-[#FFF7ED] px-3 text-[13px] font-semibold text-[#C2410C] transition-colors hover:bg-[#FDEBD9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/40 motion-reduce:transition-none"
                    >
                      <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      ادامهٔ گفتگو
                    </button>
                  ) : null}
                  <div className="mt-3 flex flex-col gap-2">
                    {SAMPLE_STARTER_PROMPTS.map((starter) => {
                      const Icon = STARTER_ICONS[starter.icon]
                      return (
                        <button
                          key={starter.id}
                          type="button"
                          onClick={() => handleStarterClick(starter)}
                          className="flex min-h-[56px] w-full items-center gap-2.5 rounded-[12px] border border-[#E9E1D4] bg-white p-2.5 text-start transition-all duration-200 hover:border-[#C2410C]/30 hover:bg-[#FFF7ED] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/40 motion-reduce:transition-none"
                        >
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#FFF7ED] text-[#C2410C]">
                            <Icon
                              className="h-4 w-4"
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-[14px] font-semibold leading-snug text-[#1F2937]">
                              {starter.title}
                            </span>
                            <span className="mt-0.5 block text-[12px] leading-snug text-[#4B5563]">
                              {starter.description}
                            </span>
                          </span>
                        </button>
                      )
                    })}
                  </div>

                  {/* فوتر صفحهٔ شروع: ردیف ظریف آیکون‌های تماس و شبکه‌های اجتماعی
                      واقعی (در آفلاین آیکن تلفن حذف می‌شود؛ social ها می‌مانند) */}
                  {visibleContacts.length > 0 ? (
                    <div className="mt-4 border-t border-[#E9E1D4] pt-3" dir="rtl">
                      <div className="flex flex-wrap items-center justify-center gap-1">
                        {visibleContacts.map((contact) => {
                          const Icon = CONTACT_ICONS[contact.icon]
                          return (
                            <a
                              key={contact.id}
                              href={contact.href}
                              target={contact.external ? "_blank" : undefined}
                              rel={contact.external ? "noopener noreferrer" : undefined}
                              aria-label={contact.label}
                              title={contact.label}
                              className={ICON_BTN_CLASS}
                            >
                              <Icon
                                className="h-5 w-5"
                                strokeWidth={1.75}
                                aria-hidden="true"
                              />
                            </a>
                          )
                        })}
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : (
              <>
                {booting && messages.length === 0 ? (
                  <p className="px-3 py-6 text-center text-[13px] leading-relaxed text-[#4B5563]">
                    در حال آماده‌سازی گفتگو…
                  </p>
                ) : null}
                {bootError ? (
                  <div
                    className="mx-2 mb-2 rounded-[12px] border border-[#C2410C]/30 bg-[#FFF7ED] px-3 py-2"
                    role="alert"
                  >
                    <p className="text-[12px] leading-relaxed text-[#C2410C]">
                      {bootError}
                    </p>
                    <button
                      type="button"
                      onClick={() => void bootstrap()}
                      className="mt-1.5 inline-flex min-h-[32px] items-center rounded-[10px] border border-[#C2410C]/30 bg-white px-2.5 text-[12px] font-medium text-[#C2410C] transition-colors hover:bg-[#FDEBD9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/40 motion-reduce:transition-none"
                    >
                      تلاش مجدد
                    </button>
                  </div>
                ) : null}
                {recoveryNotice ? (
                  <div
                    dir="rtl"
                    className="mx-1 mb-2 flex items-center gap-2 rounded-[12px] border border-[#F97316]/30 bg-[#FFF7ED] px-3 py-2 text-[12px] leading-relaxed text-[#C2410C]"
                    role="status"
                    style={{ animation: "fadeIn 0.25s ease-out" }}
                  >
                    <span className="h-2 w-2 shrink-0 rounded-full bg-[#F97316]" aria-hidden="true" />
                    گفتگوی قبلی بسته شد؛ گفتگوی تازه شروع شد
                  </div>
                ) : null}
                {/* S5 — حباب خوش‌آمد: اولین پیام نمای گفتگو فقط سمت کلاینت
                    (هرگز به DB ارسال نمی‌شود و با poll تکراری نمی‌شود). */}
                {chatSettings?.welcome_message ? (
                  <div
                    dir="rtl"
                    className="mb-2 flex justify-start px-1"
                    data-testid="chat-welcome-bubble"
                  >
                    <div className="max-w-[85%] rounded-[14px] rounded-tr-[4px] border border-[#E9E1D4] bg-white px-3 py-2 shadow-[0_1px_2px_rgba(31,41,55,0.06)]">
                      <span className="block text-[10.5px] font-semibold text-[#C2410C]">
                        پشتیبان آتیکو
                      </span>
                      <p className="mt-0.5 whitespace-pre-wrap text-[13.5px] leading-relaxed text-[#1F2937]">
                        {chatSettings.welcome_message}
                      </p>
                    </div>
                  </div>
                ) : null}
                {/* مشاوره مرحله‌ای پوست و مو: کلاینت-side (بدون درخواست به بک‌اند) */}
                {consult.status === "domain" ? (
                  <div dir="rtl" className="mb-2 flex flex-col gap-2 px-1" data-testid="chat-consult-domain">
                    <div className="max-w-[85%] flex justify-start px-1">
                      <div className="rounded-[14px] border border-[#E9E1D4] bg-white px-3 py-2 shadow-sm">
                        <p className="text-[13.5px] leading-relaxed text-[#1F2937]">کدام 분야 را می‌خواهید؟</p>
                        <p className="mt-1 text-[12px] text-[#6B7280]">مرحله ۱ از ۶</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {[
                        { id: "skin", label: "🧴 پوست", icon: "Droplet" },
                        { id: "hair", label: "💇‍♀️ مو", icon: "Scissors" },
                      ].map((d) => {
                        const DmIcon = CONSULT_ICONS[d.icon] ?? Droplet
                        return (
                          <button
                            key={d.id}
                            type="button"
                            onClick={(e) => { e.preventDefault(); pickConsultDomain(d.id as ConsultDomain) }}
                            className="w-full sm:w-auto min-h-[44px] shrink-0 rounded-full border border-[#E9E1D4] bg-white px-3 py-1.5 flex items-center justify-center gap-2 text-[13px] font-medium text-[#1F2937] transition-colors hover:border-[#C2410C]/50 hover:bg-[#FFF7ED] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/40"
                          >
                            <DmIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                            {d.label}
                          </button>
                        )
                      })}
                    </div>
                    <p className="min-w-0 text-[12px] leading-relaxed text-[#6B7280]">
                      یا{" "}
                      <span
                        className="font-medium text-[#C2410C] cursor-pointer select-none"
                        onClick={() =>
                          setConsult({
                            status: "idle",
                            domain: null,
                            stepIndex: 0,
                            answers: {} as Record<string, string[]>,
                          })
                        }
                      >
                        سوال آزاد بپرسید
                      </span>{" "}
                      بزنید.
                    </p>
                  </div>
                ) : consult.status === "active" ? (
                  <div dir="rtl" className="mb-2 flex flex-col gap-2 px-1" data-testid="chat-consult-step">
                        <div className="max-w-[85%] flex justify-start px-1">
                          <div className="rounded-[14px] border border-[#E9E1D4] bg-white px-3 py-2 shadow-sm">
                            <p className="text-[13.5px] leading-relaxed text-[#1F2937]">
                              {consultStep?.question ?? ""}
                            </p>
                            <p className="mt-1 text-[12px] text-[#6B7280]">
                              مرحله {consult.stepIndex + 2} از {consultFlowLength}
                            </p>
                            <div className="mt-1.5 w-full h-1.5 bg-[#E9E1D4] rounded-full overflow-hidden">
                              <div
                                className="h-1.5 bg-[#C2410C] transition-width duration-300"
                                style={{ width: `${consultProgress}%` }}
                              />
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {(consultStep?.options ?? []).map((opt: ConsultOption) => {
                            const Icon = CONSULT_ICONS[opt.icon] ?? Droplet
                            const selected = (consult.answers[consultStep?.id ?? ""] ?? []).includes(opt.id)
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                aria-pressed={selected}
                                onClick={(e) => {
                                  e.preventDefault()
                                  if (!consultStep) return
                                  consultStep.type === "single"
                                    ? handleSingle(opt.id)
                                    : toggleConsultOption(consultStep.id, opt.id)
                                }}
                                className={`w-full sm:w-auto min-h-[44px] shrink-0 rounded-full border px-3 py-1.5 flex items-center justify-center gap-2 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/40 motion-reduce:transition-none ${selected ? "border-[#C2410C] bg-[#C2410C] text-white" : "border-[#E9E1D4] bg-white text-[#1F2937] hover:border-[#C2410C]/50 hover:bg-[#FFF7ED]"}`}
                              >
                                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                                {opt.label}
                                {selected && <span className="text-[11px] font-bold">✓</span>}
                              </button>
                            )
                          })}
                        </div>
                        {consultStep?.type === "multi" ? (
                          <div className="mt-2 flex w-full flex-col sm:flex-row sm:justify-end gap-2">
                            <button
                              type="button"
                              onClick={goConsultBack}
                              className="w-full sm:w-auto min-h-[36px] shrink-0 rounded-[10px] border border-[#E9E1D4] bg-white px-3 text-[13px] font-medium text-[#1F2937] transition-colors hover:bg-[#F5F5F4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/40"
                            >
                              بازگشت
                            </button>
                            <button
                              type="button"
                              disabled={consultMultiN === 0}
                              onClick={confirmMulti}
                              className={`w-full sm:w-auto min-h-[36px] shrink-0 rounded-[10px] border px-3 text-[13px] font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/40 ${consultMultiN > 0 ? "border-[#C2410C] bg-[#FFF7ED] text-[#C2410C] hover:bg-[#FDEBD9]" : "border-[#E9E1D4] bg-white text-[#1F2937]"}`}
                            >
                              تأیید و ادامه ({consultMultiN})
                            </button>
                          </div>
                        ) : (
                          <p className="mt-2 min-w-0 text-[12px] leading-relaxed text-[#6B7280]">
                            کلیک کنید تا به مرحلهٔ بعد بروید.
                          </p>
                        )}
                      </div>
                ) : null}
                {/* فرم شماره موبایل: فقط پس از کلیک «صحبت با اپراتور» */}
                {showPhone ? (
                  <div dir="rtl" className="mb-2 flex flex-col gap-2 px-1" data-testid="chat-phone">
                    <div className="max-w-[85%] flex justify-start px-1">
                      <div className="rounded-[14px] border border-[#E9E1D4] bg-white px-3 py-2 shadow-sm">
                        <p className="text-[13px] leading-relaxed text-[#1F2937]">
                          برای صحبت با اپراتور، شماره موبایل خود را وارد کنید:
                        </p>
                        <input
                          autoComplete="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          maxLength={16}
                          placeholder="۰۹۱۲۳۴۵۶۷۸۹"
                          dir="auto"
                          aria-label="شماره موبایل"
                          className="mt-1 w-full rounded-[10px] border border-[#E9E1D4] bg-white px-3 py-2 text-[13px] text-[#1F2937] focus:border-[#F97316] focus:outline-none focus:ring-1 focus:ring-[#F97316]"
                        />
                        <div className="mt-2 flex gap-2">
                          <button
                            type="button"
                            disabled={!phone.trim()}
                            onClick={() => {
                              enqueueMessage(`شماره تماس: ${phone}`)
                              setShowPhone(false)
                              setPhone("")
                            }}
                            className="flex-1 min-h-[36px] rounded-[10px] bg-[#F97316] px-3 text-[13px] font-medium text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed hover:bg-[#C2410C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316]/40"
                          >
                            ارسال
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setShowPhone(false)
                              setPhone("")
                            }}
                            className="flex-1 min-h-[36px] rounded-[10px] border border-[#E9E1D4] bg-white px-3 text-[13px] text-[#1F2937] transition-colors hover:bg-[#F5F5F4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316]/40"
                          >
                            لغو
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : null}
                {/*
                  آخرین اندیس پیام assistant (دکمه‌های Fast-Reply فقط در همین حباب فعال است؛
                  حباب‌های قبلی همان دکمه‌ها را غیرفعال نمایش می‌دهند).
                */}
                {messages.map((m, i) => (
                  <React.Fragment key={m.clientMessageId}>
                    {splitAfterIndex !== null && i === splitAfterIndex ? (
                      <div
                        dir="rtl"
                        className="my-2 flex items-center gap-2 px-1"
                        role="separator"
                        style={{ animation: "fadeIn 0.25s ease-out" }}
                      >
                        <span className="h-px flex-1 bg-[#F97316]/30" aria-hidden="true" />
                        <span className="shrink-0 rounded-full border border-[#F97316]/30 bg-[#FFF7ED] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#C2410C]">
                          گفتگوی جدید
                        </span>
                        <span className="h-px flex-1 bg-[#F97316]/30" aria-hidden="true" />
                      </div>
                    ) : null}
                    <ChatMessageBubble
                      message={m}
                      onRetry={retrySend}
                      onButton={handleConsultButton}
                      isLast={m.role !== "customer" && i === lastAssistantIndex}
                    />
                  </React.Fragment>
                ))}
                <div ref={messagesEndRef} />
                {sendingLoader && (
                  <div
                    dir="rtl"
                    className="my-2 flex justify-end gap-2 px-1"
                    role="status"
                    aria-live="polite"
                  >
                    <img
                      src={BRAND_MARK_SRC}
                      alt=""
                      aria-hidden="true"
                      className="h-7 w-7 shrink-0 rounded-full object-contain"
                    />
                    <div
                      className="min-w-0 max-w-full overflow-hidden break-words border border-[#E9E1D4] bg-white text-[#1F2937] rounded-tl-sm rounded-2xl px-3 py-2"
                    >
                      <div className="flex items-center gap-2 text-[14px] leading-[1.8]">
                        <span>{sendingLoader.text}</span>
                        <span className="flex gap-1">
                          {[0, 1, 2].map((i) => (
                            <span
                              key={i}
                              className="h-1.5 w-1.5 rounded-full bg-[#F97316] animate-bounce"
                              style={{ animationDelay: `${i * 150}ms` }}
                              aria-hidden="true"
                            />
                          ))}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
                {splitAfterIndex !== null && splitAfterIndex >= messages.length ? (
                  <div
                    dir="rtl"
                    className="my-2 flex items-center gap-2 px-1"
                    role="separator"
                    style={{ animation: "fadeIn 0.25s ease-out" }}
                  >
                    <span className="h-px flex-1 bg-[#F97316]/30" aria-hidden="true" />
                    <span className="shrink-0 rounded-full border border-[#F97316]/30 bg-[#FFF7ED] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#C2410C]">
                      گفتگوی جدید
                    </span>
                    <span className="h-px flex-1 bg-[#F97316]/30" aria-hidden="true" />
                  </div>
                ) : null}
              </>
            )}
          </div>

          {/* composer — فقط در نمای گفت‌وگو */}
          {view === "chat" ? (
            <>
              {/* نشانگر «پشتیبان در حال نوشتن» — از poll فعلی؛ سه‌نقطهٔ متحرک
                  با احترام به prefers-reduced-motion. */}
              {peerTyping ? (
                <div
                  dir="rtl"
                  className="shrink-0 border-t border-[#E9E1D4] bg-white px-4 py-2"
                  role="status"
                  aria-live="polite"
                >
                  <div className="flex items-center gap-2 text-[12px] text-[#C2410C]">
                    <span className="flex items-center gap-1" aria-hidden="true">
                      {[0, 1, 2].map((i) => (
                        <span
                          key={i}
                          className="h-1.5 w-1.5 rounded-full bg-[#F97316] motion-reduce:bg-[#C2410C] animate-bounce motion-reduce:animate-none"
                          style={{ animationDelay: `${i * 150}ms` }}
                        />
                      ))}
                    </span>
                    <span>پشتیبان در حال نوشتن…</span>
                  </div>
                </div>
              ) : null}
              {/* isWaiting: پس از ارسال پیام کاربر یا دکمه مشاوره — حداقل ۸۰۰ms ، حداکثر ۴۵s */}
              {isWaiting && (
                <div
                  dir="rtl"
                  className="shrink-0 border-t border-[#E9E1D4] bg-white px-4 py-2"
                  role="status"
                  aria-live="polite"
                >
                  <div className="flex items-center gap-2 text-[12px] text-[#C2410C]">
                    <span className="flex items-center gap-1" aria-hidden="true">
                      {[0, 1, 2].map((i) => (
                        <span
                          key={i}
                          className="h-1.5 w-1.5 rounded-full bg-[#F97316] motion-reduce:bg-[#C2410C] animate-bounce motion-reduce:animate-none"
                          style={{ animationDelay: `${i * 150}ms` }}
                        />
                      ))}
                    </span>
                    <span>مشاور آتیکو در حال نوشتن…</span>
                  </div>
                </div>
              )}
              {/* بنر پایان گفتگو: تا «شروع گفتگوی جدید» زده نشود، ارسال قفل است */}
              {conversationStatus === "closed" && !restartRequested ? (
                <div
                  dir="rtl"
                  className="shrink-0 border-t border-[#F97316]/30 bg-[#FFF7ED] px-3 py-2.5"
                  role="status"
                  style={{ animation: "fadeIn 0.25s ease-out" }}
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <p className="flex items-center gap-2 text-[12.5px] leading-relaxed font-medium text-[#C2410C]">
                      <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      این گفتگو توسط پشتیبانی پایان یافت
                    </p>
                    <button
                      type="button"
                      onClick={startNewConversation}
                      className="flex min-h-[36px] shrink-0 items-center justify-center gap-1.5 rounded-[10px] bg-[#F97316] px-3 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#C2410C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/40 motion-reduce:transition-none"
                    >
                      <MessageSquarePlus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      شروع گفتگوی جدید
                    </button>
                  </div>
                </div>
              ) : null}
            <div
              className="flex shrink-0 items-end gap-2 border-t border-[#E9E1D4] bg-white p-3"
              style={{
                paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 0.75rem)",
              }}
            >
              <textarea
                ref={inputRef}
                value={input}
                disabled={sendLocked}
                onChange={(e) => {
                  setInput(e.target.value)
                  const el = e.target
                  el.style.height = "auto"
                  el.style.height = `${Math.min(el.scrollHeight, 120)}px`
                  // فقط هنگام تایپِ واقعی (متن غیرخالی)؛ ورودی خالی/ارسال → stop
                  if (e.target.value.trim().length > 0) maybeSendTyping()
                }}
                onKeyDown={handleKeyDown}
                onCompositionStart={() => {
                  composingRef.current = true
                }}
                onCompositionEnd={() => {
                  composingRef.current = false
                }}
                rows={1}
                maxLength={2000}
                placeholder={
                  sendLocked
                    ? "گفتگو پایان یافته است — «شروع گفتگوی جدید» را بزنید…"
                    : "پیامتان را بنویسید…"
                }
                dir="auto"
                aria-label="متن پیام"
                className="min-h-[44px] max-h-[120px] w-full flex-1 resize-none overflow-y-auto rounded-full border border-[#E9E1D4] bg-white px-3 py-2.5 text-[14px] leading-relaxed text-[#1F2937] placeholder:text-[#9CA3AF] focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30 disabled:cursor-not-allowed disabled:bg-[#F5F5F4] disabled:text-[#9CA3AF]"
              />
              <button
                type="button"
                onClick={handleSend}
                disabled={sendLocked || !input.trim() || !!sendingLoader || isWaiting}
                aria-label="ارسال پیام"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/30 transition-all hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-indigo-500/40 disabled:cursor-not-allowed disabled:shadow-none disabled:bg-gray-200 disabled:text-gray-400 disabled:bg-gray-200 disabled:text-gray-400 motion-reduce:transition-none"
              >
                <Send
                  className="h-[18px] w-[18px] -rotate-45"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </button>
            </div>
            </>
          ) : null}
        </div>
      ) : (
        // S5.1 — wrapper مشترک لانچر + حباب: حباب با position:absolute
        // بالای لانچر می‌نشیند تا «چسبیده» به نظر برسد (دم ⇐ وسط لانچر).
        <div
          className="fixed bottom-[calc(var(--mobile-bottombar-h,61px)+env(safe-area-inset-bottom,0px)+0.75rem)] right-4 z-[70] sm:bottom-5 sm:right-5"
          style={{ bottom: isMobile ? launcherBottom : undefined }}
        >
          {/* S5 — حباب راهنما (متن welcome در حالت باز، offline در غیر این صورت) */}
          <ChatTeaser
            text={chatSettings ? (isOpenNow ? chatSettings.welcome_message : chatSettings.offline_message) : null}
            chatOpen={open}
            onOpenChat={() => setOpen(true)}
            phone={chatSettings?.contact_phone ?? null}
            isOpenNow={isOpenNow}
          />
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="باز کردن گفتگو با دستیار آتیکو"
          aria-expanded="false"
          aria-controls="chat-panel"
          data-testid="chat-launcher"
          className="group relative flex h-16 w-16 items-center justify-center rounded-full bg-[linear-gradient(145deg,#FF7A1A_0%,#FF4D00_100%)] shadow-[0_6px_20px_rgba(255,77,0,0.35),0_0_24px_rgba(255,122,26,0.35)] transition-transform duration-200 ease-out hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[#FF4D00] motion-reduce:transition-none motion-reduce:hover:transform-none"
        >
          {/* هالهٔ glow نارنجی */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-1 rounded-full bg-[radial-gradient(circle,rgba(255,122,26,0.45)_0%,rgba(255,77,0,0)_70%)] motion-reduce:opacity-60"
          />
          {/* حلقهٔ pulse آرام هر ۳ ثانیه — خاموش در reduced-motion */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full border-2 border-[#FF7A1A]/70 motion-reduce:hidden"
            style={{ animation: "aticoLauncherPulse 3s ease-out infinite" }}
          />
          <style>{`
            @keyframes aticoLauncherPulse {
              0% { transform: scale(1); opacity: 0.7; }
              70%, 100% { transform: scale(1.55); opacity: 0; }
            }
          `}</style>
          {/* آیکون اختصاصی لانچر: دو حباب گفتگوی سفید با سه نقطه */}
          <svg
            width="30"
            height="30"
            viewBox="0 0 32 32"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            focusable="false"
            className="relative h-[30px] w-[30px] drop-shadow-[0_1px_2px_rgba(0,0,0,0.25)]"
          >
            {/* حباب پشتی، دنباله به سمت پایین-چپ (سفید با شفافیت ملایم) */}
            <path
              d="M8 5H14A4 4 0 0 1 18 9V12.5A4 4 0 0 1 14 16.5H10.6L8.4 20.3L6.2 16.5H8A4 4 0 0 1 4 12.5V9A4 4 0 0 1 8 5Z"
              fill="#FFFFFF"
              fillOpacity="0.85"
            />
            {/* حباب جلویی، دنباله به سمت پایین-راست (سفید کامل) */}
            <path
              d="M17 13.5H23A4.5 4.5 0 0 1 27.5 18V22A4.5 4.5 0 0 1 23 26.5H24.8L26.4 30L22 26.5H17A4.5 4.5 0 0 1 12.5 22V18A4.5 4.5 0 0 1 17 13.5Z"
              fill="#FFFFFF"
            />
            {/* سه نقطه با رنگ گرادیان پس‌زمینه (خوانا روی سفید) */}
            <circle cx="16.6" cy="19.6" r="1.5" fill="#FF4D00" />
            <circle cx="20" cy="19.6" r="1.5" fill="#FF4D00" />
            <circle cx="23.4" cy="19.6" r="1.5" fill="#FF4D00" />
          </svg>
        </button>
        </div>
      )}
    </div>
  )
}
