/**
 * AI مشاور فروش — پاسخ خودکار در چت (فاز dev).
 *
 * صدا از route پیام‌های store پس از موفقیت appendCustomerMessage.
 * هرگونه خطا لاگ می‌شود و چت را کند/خراب نمی‌کند.
 * کلید API هرگز در لاگ چاپ نمی‌شود.
 */
import { escapeHtml } from "../../lib/chat/pure"
import { isOperatorOnline } from "./presence"
import { CHAT_MODULE } from "../../modules/chat"
import { KB_MODULE } from "../../modules/kb"
import { ModuleRegistrationName } from "@medusajs/framework/utils"

/** شمارنده شکست‌های پشت‌سرهمی AI در هر گفتگو (حافظه موقت dev). */
/** پیکربندی AI: اولویت مقدار DB (chat_setting.ai_base_url/ai_model)، وگرنه process.env.
 *  klíد API هرگز در ذخیره نمی‌شود و فقط از env خوانده می‌شود. */
export async function resolveAiConfig(chat: any): Promise<{
  apiKey: string | null
  baseUrl: string
  model: string
}> {
  let baseUrl = process.env.AI_BASE_URL || "https://api.avalai.ir/v1"
  let model = process.env.AI_MODEL || "gpt-4o-mini"
  try {
    const row = await chat.getChatSettings?.()
    if (row?.ai_base_url) baseUrl = row.ai_base_url
    if (row?.ai_model) model = row.ai_model
  } catch {}
  return {
    apiKey: process.env.AI_API_KEY ?? null,
    baseUrl,
    model,
  }
}

/** شمارنده شکست‌های پشت‌سرهمی AI در هر گفتگو (حافظه موقت dev). */
const AI_FAIL_COUNT = new Map<string, number>()

/** مشاوره با AI فقط وقتی صریحاً فعال باشد (پیش‌فرض false ⇒ تحلیل کد، ۰ توکن). */
const CONSULT_USE_AI = process.env.CONSULT_USE_AI === "true"

/** کلمات توقف فارسی (حذف می‌شوند قبل از جست‌وجو). */
const STOP_WORDS = new Set([
  "و", "از", "برای", "می‌خوام", "میخوام", "خواهم", "لطفاً", "لطفا",
  "البتّه", "البته", "در", "بر", "به", "با", "که", "کدام", "چطور",
  "چرا", "چه", "چه‌طور", "چگونه", "نمی", "می", "ها", "است", "بود", "شود",
  "شد", "نمی‌شود", "نمی شود",
])

interface KbDoc {
  id: string
  title?: string | null
  body?: string | null
  price_amount?: unknown
  currency_code?: string | null
  stock_quantity?: unknown
  source?: string | null
  /** آدرس کامل صفحه محصول (از handle / K2). */
  product_url?: string | null
  /** عکس بندانگی محصول. */
  thumbnail?: string | null
  /** slug/handle ثابت محصول برای storefront. */
  handle?: string | null
  /** ویژگی‌های حوزه‌ای (mo/pust) — افزوده در تسک C. */
  attributes?: Record<string, any> | null
}

/** متن کاربر را به کلمات مهم (>2 کاراکتر، بدون کلمات توقف) می‌شکند. */
function extractKeywords(text: string): string[] {
  return text
    .split(/\s+/)
    .map((w) => w.trim().replace(/[^\u0600-\u06FFa-zA-Z0-9]/g, ""))
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w))
}

/**
 * جست‌وجو KB باILIKE روی هر کلمه (OR) و مرتب‌سازی بر اساس تعداد کلمات منطبق.
 * بدون pgvector.
 */
async function searchKbByKeywords(
  kb: any,
  keywords: string[],
  limit: number
): Promise<KbDoc[]> {
  if (keywords.length === 0) return []

  const matchCount = new Map<string, { count: number; doc: KbDoc }>()

  for (const term of keywords) {
    const results: KbDoc[] =
      (await kb.searchByText(term, { status: "published", limit: 20 })) ?? []
    for (const d of results) {
      if (!d.id) continue
      const existing = matchCount.get(d.id)
      if (existing) {
        existing.count += 1
      } else {
        matchCount.set(d.id, { count: 1, doc: d })
      }
    }
  }

  return Array.from(matchCount.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
    .map((e) => e.doc)
}

/** بررسی درخواست صریح اپراتور در متن کاربر. */
function isExplicitOperatorRequest(text: string): boolean {
  const t = text.trim()
  const patterns = [
    "اپراتور", "کارشناس", "اتصال به", "گفتگو با اپراتور", "گفتگو با کارشناس",
    "اپراتور می‌خوام", "کارشناس می‌خوام", "پشتیبانی",
  ]
  return patterns.some((p) => t.includes(p))
}

/** خوش‌آمد مشاوره زیبایی (backend fallback برای faz ۳). */
const CONSULT_WELCOME_BACKEND =
  "سلام! من مشاور هوشمند آتیکو هستم. برای پیشنهادی دقیق، چند سوال کوتاه دارم."

/** پاسخ مشاوره زیبایی: خوش‌آمد کوتاه + ۴ گزینه دکمه‌ای (faz ۳). */
function buildConsultReply(): string {
  return (
    CONSULT_WELCOME_BACKEND +
    "\n\n" +
    "نوع پوست/مو شما چیه؟\n" +
    "- [ ] خشک\n" +
    "- [ ] چرب\n" +
    "- [ ] معمولی\n" +
    "- [ ] حساس\n\n" +
    "یک گزینه را انتخاب کنید، یا «سوال دیگه دارم» بنویسید تا آزاد تایپ کنید."
  )
}

/**
 * GUARD (فاز A): مراحل ۱ و ۲ مشاوره فقط در فرانت اجرا می‌شوند.
 * بک‌اند در این فاز غیرفعال است تا سوال تکراری نفرستد.
 * کد حذف نشده؛ فقط از طریق شرط غیرفعال‌سازی مسدود شده است.
 */
const CONSULT_BACKEND_STAGES_ENABLED = false

/** تشخیص درخواست شروع مشاوره زیبایی. */
function isConsultRequest(text: string): boolean {
  if (!CONSULT_BACKEND_STAGES_ENABLED) return false
  const t = text.trim()
  return /مشاوره|زیبایی/.test(t)
}

/** کلید نگهداریٔ وضعیت مشاوره در metadata گفتگو. */
const CONSULT_META_KEY = "atico_consult"

interface ConsultMeta { step: number; answers: Record<string, string> }

/** مراحل ثابت مشاوره زیبایی (هم‌خطی با chat-config.ts Storefront). */
const CONSULT_STEPS: Array<{ key: string; question: string; options: string[] }> = [
  { key: "skin", question: "نوع پوست شما چیه؟", options: ["خشک", "چرب", "مخلوط", "حساس"] },
  { key: "concern", question: "دغدقه‌ی پوست شما چیه؟", options: ["جوش", "لک", "چین‌وچروک", "آبرسانی"] },
  { key: "budget", question: "بودجه‌ی شما چقدر است؟", options: ["زیر ۳۰۰ هزار تومان", "۳۰۰ تا ۷۰۰ هزار تومان", "بالای ۷۰۰ هزار تومان"] },
]

async function getConsultMeta(chat: any, conversationId: string): Promise<ConsultMeta | null> {
  try {
    const rows: any[] = (await chat.listChatConversations?.({ id: conversationId }, { take: 1 })) ?? []
    const meta = rows[0]?.metadata?.[CONSULT_META_KEY]
    return meta && typeof meta.step === "number" ? meta : null
  } catch { return null }
}

async function setConsultMeta(chat: any, conversationId: string, meta: ConsultMeta | null): Promise<void> {
  try {
    const rows: any[] = (await chat.listChatConversations?.({ id: conversationId }, { take: 1 })) ?? []
    let next: Record<string, any> = { ...(rows[0]?.metadata ?? {}) }
    if (meta === null) {
      delete next[CONSULT_META_KEY]
    } else {
      next[CONSULT_META_KEY] = meta
    }
    await chat.updateChatConversations?.({ selector: { id: conversationId }, data: { metadata: next } })
  } catch { /* best effort */ }
}

function buildConsultStartReply(): string {
  const s = CONSULT_STEPS[0]
  return CONSULT_WELCOME_BACKEND + "\\n\\n" + s.question + "\\n" + s.options.map((o) => "- " + o).join("\\n") + "\\nیک گزینه را انتخاب کنید، یا «سوال دیگه دارم» بنویسید تا آزاد تایپ کنید."
}

function buildConsultStepReply(step: number): string {
  const s = CONSULT_STEPS[step - 1]
  return s.question + "\\n" + s.options.map((o) => "- " + o).join("\\n") + "\\nیک گزینه را انتخاب کنید، یا «سوال دیگه دارم» بنویسید تا آزاد تایپ کنید."
}

function capWords(text: string, max: number): string {
  return text.trim().split(/\s+/).slice(0, max).join(" ")
}

/** پرامپت پیشنهاد محصول پس از تکمیل ۳ مرحله — فقط اسناد واقعی، بیش از ۳ محصول و ۶۰ کلمه نیست. */
function buildConsultRecommendPrompt(answers: Record<string, string>, docs: KbDoc[]): string {
  const context = docs
    .map((d) => {
      const price = formatPriceToman(d.price_amount)
      return "- " + (d.title ?? "(بدون عنوان)") + ": " + (d.body ?? "") + (price ? " | قیمت: " + price : "") + (d.product_url ? " | لینک: " + d.product_url : "") + (d.thumbnail ? " | عکس: " + d.thumbnail : "")
    })
    .join("\\n")
  return (
    "مشاور فروش آتیکو. فقط از اسناد پایگاه دانش زیر استفاده کن و هرگز محصول/قیمت/مشخصات ساختگی ننویس. " +
    "شرایط مشتری: پوست " +
    answers.skin +
    "؛ دغدقه " +
    answers.concern +
    "؛ بودجه " +
    answers.budget +
    ". حداکثر ۳ محصول واقعی از اسناد را پیشنهاد کن. هر محصول را دقیقاً با این قالب برگردان:\\n" +
    "![نام محصول](لینک_عکس)\\n" +
    "**نام محصول** - قیمت: X تومان\\n" +
    "دلیل: یک جمله\\n" +
    "[مشاهده و خرید](لینک_صفحه_محصول)\\n\\n" +
    "محدودیت‌ها: اگر عکس یا لینک یک محصول در اسناد نباشد، آن را حذف کن؛ متن کل پاسخ حداکثر ۶۰ کلمه؛ " +
    "اگر محصول مناسبی پیدا نشد، نزدیک‌ترین محصول موجود را پیشنهاد کن یا بنویس: «محصول مناسب موجود نیست».\\n\\n" +
    "اسناد:\\n" +
    context
  )
}

/** پرامپت سوال آزاد وسط مسیر مشاوره: حداکثر ۲ جمله + پیشنهاد ادامه مشاوره. */
function buildFreeTextConsultPrompt(step: number, docs: KbDoc[]): string {
  const context = docs.length
    ? docs.map((d) => "- " + (d.title ?? "") + ": " + (d.body ?? "")).join("\\n")
    : "(بدون اسناد مرتبط)"
  return (
    "شما در مرحله " +
    step +
    " مشاوره هستید. به حداکثر ۲ جمله فارسی پاسخ دهید. اگر محصول مرتبط در اسناد زیر است، پیشنهاد کوتاه‌ای (نام، قیمت تومان، لینک) بدهید و محصول ساختگی ننویسید. در پایان پیشنهاد دهید مشاوره را ادامه داده و گزینه مرحله را انتخاب کنید.\\nاسناد:\\n" +
    context
  )
}

/** پاسخ یک‌خطی و مؤدب برای سوال نامربوط / KB خالی — بازگشت به فروشگاه (بدون ارجاع خودکار به اپراتور). */
const STORE_RETURN_REPLY =
  "من دستیار فروشگاه آتیکو هستم؛ در انتخاب محصولات آرایشی و بهداشتی کمکتون می‌کنم. دنبال چه محصولی هستید؟"

/** بازنویسی پاسخ AI بدون محصول (چنانچه KB خالی باشد): بازگشت به فروشگاه؛ ارجاع به اپراتور فقط در صورت درخواست کاربر. */
function buildFallbackReply(customerText: string): string {
  return (
    STORE_RETURN_REPLY +
    "\n\nاگر به اپراتور انسانی نیاز دارید، بگویید «اپراتور»."
  )
}

/**
 * تبدیل قیمت smallest-unit (ریال) به تومان: ÷۱۰، گرد شده، جداکننده هزارگان.
 * نتیجه به صورت "X تومان" است؛ هیچ محاسباتی به Model واگذار نمی‌شود.
 */
function formatPriceToman(amount: unknown): string | null {
  if (amount === null || amount === undefined) return null
  const toman = Math.round(Number(amount) / 10)
  if (!Number.isFinite(toman)) return null
  return `${toman.toLocaleString("en-US")} تومان`
}

/**
 * پاسخ خودکار AI وقتی اپراتور آفلاین است.
 * - AI_API_KEY خالی یا اپراتور آنلاین ⇒ بازگشت فوری.
 * - کلمات >=2 کاراکتر (حداکثر 6 کلمه) جست‌وجو KB، یکتاسازی، حداکثر 5 اسناد.
 * - fetch به AI_BASE_URL/chat/completions با timeout 20 ثانیه.
 * - ذخیره پیام با role="operator"، client_message_id="ai_"+randomUUID().
 */
/** پرامپت سیستم فوز ۵ — بدون اسناد KB/محصول/تاریخچه؛ فقط متن کاربر. */
function buildAiSystemPrompt(
  settings: Record<string, any> | null
): string {
  const base =
    (settings?.system_prompt || settings?.systemPrompt || "") +
    " شما دستیار فروش آتیكو هستید. فقط به متن کاربر پاسخ بدهید؛ نام/قیمت/لینک محصول، متن پایگاه دانش و تاریخچه را ننویسید. " +
    "هر خط با یکی از 🔎 🧪 🗓 شروع شود، حداکثر ۳ خط و ۴۵ کلمه، و با پاسخ‌های کاربر تناقض نداشته باشد. "
  return base.trim() ? base + "\n" : base
}

/** پرامپت سیستم بر اساس تنظیمات چت + اسناد KB (قالب محصول faz ۱) — غیرفعال در فاز ۵. */
function buildSystemPrompt(
  settings: Record<string, any> | null,
  docs: KbDoc[]
): string {
  const context = docs
    .map((d) => {
      const price = formatPriceToman(d.price_amount)
      const pricePart = price ? ` | قیمت: ${price}` : ""
      const urlPart = d.product_url ? ` | لینک: ${d.product_url}` : ""
      const thumbPart = d.thumbnail ? ` | عکس: ${d.thumbnail}` : ""
      return (
        "- " +
        (d.title ?? "(بدون عنوان)") +
        ": " +
        (d.body ?? "") +
        pricePart +
        urlPart +
        thumbPart
      )
    })
    .join("\n")

  const base =
    "مشاور فروش Indarb و گرم آتیکو مارکت. فقط از اسناد پایگاه دانش زیر استفاده کن. " +
    "هر محصول را دقیقاً با این قالب برگردان:\n" +
    "![نام محصول](thumbnail)\n" +
    "**نام محصول** - قیمت: X تومان\n" +
    "توضیح کوتاه یک تا دو خطی (فقط از داده‌ی KB)\n" +
    "[مشاهده و خرید](product_url)\n" +
    "حداکثر ۳ محصول در هر پاسخ. اگر thumbnail یا product_url یک محصول وجود نداشت، آن سطر را حذف کن. " +
    "פרטים یا قیمت ساختگی نساز. اگر مطمئن نیستی، بگو: «اپراتور به‌زودی پاسخ می‌دهد».\n\n" +
    "اسناد:\n" +
    context

  return (settings?.system_prompt || settings?.systemPrompt || base) + "\n"
}

/**
 * پاسخ خودکار AI وقتی اپراتور آفلاین است.
 *
 *contract:
 *  - AI_API_KEY خالی یا AI خاموش ⇒ بازگشت فوری.
 *  - اپراتور آنلاین ⇒ بازگشت فوری (AI Sareent می‌ماند).
 *  - درخواست صریح اپراتور ⇒ بازگشت فوری (ارجاع دستی).
 *  - تأخیر پاسخ خودکار (ثانیه، از تنظیمات چت، پیش‌فرض ۶۰).
 *  - استخراج کلمات + جست‌وجو KB باILIKE OR + مرتب‌سازی بر اساس تعداد منطبق.
 *  - اگر KB خالی ⇒ پاسخ fallback بدون محصول ساختگی.
 *  - fetch به AI_BASE_URL/chat/completions با timeout 20 ثانیه.
 *  - ذخیره پیام با role="operator"، client_message_id="ai_"+randomUUID().
 *  - ثبت مصرف توکن از پاسخ API (فاز ۴).
 *  - دو بار شکست پشت سر هم ⇒ ارجاع به اپراتور.
 */

/**
 * Fallback-Antwort wenn AI schweigen würde (aus, kein Key, Fehler, Timeout).
 * Kein API-Key wird geloggt.
 * - KB-ILIKE-Treffer → 1–2 Sätze aus dem besten Dokument.
 * - Sonst → Standardtext mit Quick-Replies [مشاوره دوباره] [صحبت با اپراتور].
 */
async function sendFallbackReply(
  chat: any,
  conversationId: string,
  customerText: string,
  reason: string,
  scope: any
): Promise<void> {
  console.error(`[ai-responder] fallback: reason=${reason}`)

  let kbReply: string | null = null
  try {
    const kb: any = scope?.resolve(KB_MODULE)
    if (kb && typeof kb.searchByText === "function") {
      const keywords = extractKeywords(customerText)
      if (keywords.length > 0) {
        const results = await searchKbByKeywords(kb, keywords, 1)
        if (results.length > 0) {
          const body = String(results[0]?.body ?? "").trim()
          if (body) {
            kbReply = body
              .split(/[.!?،؟]/)
              .filter((s: string) => s.trim().length > 0)
              .slice(0, 2)
              .map((s: string) => s.trim())
              .join(". ")
              .trim()
            if (kbReply && !/[.!?]$/u.test(kbReply)) kbReply += "."
          }
        }
      }
    }
  } catch {
    // KB-Suche fehlgeschlagen → Standardtext wird verwendet
  }

  const defaultText =
    "سوالت رو ثبت کردم 🌸 می‌تونی مشاوره بگیری یا با اپراتور صحبت کنی."
  const content =
    (kbReply ? kbReply + "\n\n" : "") +
    defaultText +
    "\n\n[مشاوره دوباره] [صحبت با اپراتور]"

  try {
    await chat.createChatMessages({
      conversation_id: conversationId,
      role: "operator",
      content,
      content_html: escapeHtml(content),
      status: "sent",
      client_message_id: "ai_fallback_" + crypto.randomUUID(),
    })
  } catch {
    // best effort
  }
}

async function runConsultRecommendation(
  scope: any,
  chat: any,
  conversationId: string,
  settings: Record<string, any> | null,
  answers: Record<string, string>
): Promise<void> {
  const keywords = Object.values(answers)
    .flatMap((v) => {
      const arr = Array.isArray(v) ? v.map(String) : [String(v)]
      return arr.filter((x) => x !== "none" && x !== "هیچکدام")
    })
    .map((v) => extractKeywords(v))
    .flat()
  const kb: any = scope.resolve(KB_MODULE)
  const docs = await searchKbByKeywords(kb, keywords, 5)
  const aiConfig = await resolveAiConfig(chat)

  let reply: string
  let usage: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number } | undefined
  if (docs.length === 0) {
    reply = "محصولی با این خصوصیات در پایگاه دانش یافت نشد؛ محصول مناسب موجود نیست."
  } else {
    const systemPrompt = buildConsultRecommendPrompt(answers, docs)
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 20000)
    let res: Response
    try {
      res = await fetch(aiConfig.baseUrl + "/chat/completions", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + aiConfig.apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: aiConfig.model,
          max_tokens: 150,
          temperature: 0.4,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: "پیشنهاد محصول بر اساس پاسخ‌های مشتری" },
          ],
        }),
        signal: controller.signal,
      })
    } finally {
      clearTimeout(timeout)
    }
    if (!res.ok) throw new Error("AI responded " + res.status)
    const data = await res.json()
    reply = capWords(data.choices?.[0]?.message?.content ?? STORE_RETURN_REPLY, 60)
    usage = data?.usage
  }

  reply += "\n\n__BTNS__مشاوره دوباره|سوال دیگه دارم|صحبت با اپراتور"

  await chat.createChatMessages({
    conversation_id: conversationId,
    role: "operator",
    content: reply,
    content_html: escapeHtml(reply),
    status: "sent",
    client_message_id: "ai_" + crypto.randomUUID(),
  })

  AI_FAIL_COUNT.delete(conversationId)

  if (usage) {
    try {
      await chat.recordAiUsage?.({
        conversation_id: conversationId,
        prompt_tokens: usage.prompt_tokens ?? 0,
        completion_tokens: usage.completion_tokens ?? 0,
        total_tokens: usage.total_tokens ?? 0,
      })
    } catch {
      // نادیده گرفتن
    }
  }
}

/** نتایج fallback دسته‌ای وقتی جست‌وجوی consult_result صفر برمی‌گرداند (بدون migration و dependency جدید). */
const CONSULT_RESULT_FALLBACK: Record<string, string[]> = {
  skin: ["کرم", "سرم", "شوینده", "ضدآفتاب"],
  hair: ["شامپو", "ماسک مو", "نرم‌کننده", "روغن مو"],
}

/** تبدیل budget id → بازه قیمت (واحد ریال، همان price_amount). */
/** خروجی کد کارت محصول (فقط کد، نه تولید AI). */
interface ProductCardItem {
  title: string
  price_toman: number
  image: string | null
  url: string | null
  reason: string
  badge: string | null
}

/** برچسب وقتی بهترین جایگزین بالای بودجه باشد. */
const BADGE_ABOVE_BUDGET = "کمی بالاتر از بودجه شما"

/** قیمت smallest-unit (ریال) → تومان (عدد خالص، بدون فرمت‌سازی). */
function priceToToman(amount: unknown): number | null {
  if (amount === null || amount === undefined) return null
  const v = Number(amount)
  if (!Number.isFinite(v)) return null
  return Math.round(v / 10)
}

/** آیا واحد پول سند ریال است؟ (currency_code="irr" در داده‌های فعلی). */
/** تشخیص حوزه محصول از اسناد KB (بدون وابستگی به AI). */
function docDomain(doc: KbDoc): "hair" | "skin" | null {
  const a: Record<string, any> = doc.attributes ?? {}
  if (a.skin_type) return "skin"
  if (a.hair_type) return "hair"
  const text = `${doc.title ?? ""} ${doc.body ?? ""}`.toLowerCase()
  if (["شامپو", "ماسک مو", "نرم‌کننده", "روغن مو", "سرم مو"].some((k) => text.includes(k)))
    return "hair"
  if (["کرم", "لوشن", "سیروم", "ضدآفتاب", "تونیک", "کانسیلر"].some((k) => text.includes(k)))
    return "skin"
  return null
}

/** بازه بودجه بر اساس شناسه گزینه — واحد تومان (بلن الشرطة قبل از مقایسه). */
function consultBudgetRangeToman(
  budgetId: unknown
): { min?: number; max?: number } | null {
  const id =
    typeof budgetId === "string"
      ? budgetId
      : Array.isArray(budgetId)
      ? budgetId[0]
      : null
  switch (id) {
    case "budget_under_300k":
      return { max: 300000 }
    case "budget_300k_700k":
      return { min: 300000, max: 700000 }
    case "budget_over_700k":
      return { min: 700000 }
    default:
      return null
  }
}

function priceInRangeToman(amount: unknown, range: {
  min?: number
  max?: number
}): boolean {
  const t = priceToToman(amount)
  if (t === null) return false
  if (range.min !== undefined && t < range.min) return false
  if (range.max !== undefined && t > range.max) return false
  return true
}

/** حداکثر ۲TA نزدیک‌ترین محصول بالای سقف بودجه. */
function nearestAboveBudget(docs: KbDoc[], maxToman: number): KbDoc[] {
  return docs
    .map((d) => ({ d, t: priceToToman(d.price_amount) ?? Infinity }))
    .filter((x) => x.t > maxToman)
    .sort((a, b) => a.t - b.t)
    .slice(0, 2)
    .map((x) => x.d)
}

/**
 * آدرس ابسولوت عکس: PUBLIC_BACKEND_URL + encodeURI نام فایل.
 * اگر PUBLIC_BACKEND_URL تنظیم نشده باشد، مسیر نسبی /static/... برمی‌گرداند
 * تا storefront از طریق rewrite موجود (/static → backend) بخواند.
 * کلید/آدرس 127.0.0.1 هرگز در خروجی درج نمی‌شود.
 */
function absoluteImageUrl(thumbnail: string | null): string | null {
  if (!thumbnail) return null
  const base = process.env.PUBLIC_BACKEND_URL?.replace(/\/$/, "")
  if (!base) {
    const normalized = thumbnail.startsWith("/") ? thumbnail : `/${thumbnail}`
    return normalized.startsWith("/static/")
      ? normalized
      : `/static/${normalized.replace(/^\//, "")}`
  }
  try {
    const u = new URL(thumbnail, base)
    // نام فایل ممکن است قبلاً percent-encoded باشد (مثل %20) ⇒ ابتداdecode، سپس encodeURI یک‌باره (فاصله و '正确encoded می‌شوند)
    u.pathname = decodeURI(u.pathname)
      .split("/")
      .map((s) => encodeURI(s).replace(/'/g, "%27"))
      .join("/")
    return u.toString()
  } catch {
    return null
  }
}

/** عکس بندانگی محصول از ماژول محصول Medusa (بدون migration و dependency جدید). */
async function productThumbnailFromMedusa(
  scope: any,
  handle: string | null
): Promise<string | null> {
  if (!handle) return null
  try {
    const productModuleService = scope.resolve(ModuleRegistrationName.PRODUCT)
    if (
      !productModuleService ||
      typeof productModuleService.listProducts !== "function"
    )
      return null
    const [products] = await productModuleService.listProducts(
      { handle },
      { take: 1, select: ["id", "thumbnail"] }
    )
    return products?.[0]?.thumbnail ?? null
  } catch {
    return null
  }
}

/** عکس نهایی کارت: thumbnail KB ⇒ thumbnail Medusa ⇒ null (همه ابسولوت). */
async function resolveCardImage(scope: any, doc: KbDoc): Promise<string | null> {
  const direct = absoluteImageUrl(doc.thumbnail ?? null)
  if (direct) return direct
  const thumb = await productThumbnailFromMedusa(scope, doc.handle ?? null)
  return thumb ? absoluteImageUrl(thumb ?? null) : null
}

/** دلیل کد شده بر اساس مشخصات سند — جمله طبیعی (بدون عبارة ممنوع). */
function buildCardReason(doc: KbDoc): string {
  const a: Record<string, any> = doc.attributes ?? {}
  const parts: string[] = []
  if (a.hair_type) {
    parts.push(a.hair_type === "چرب" ? "مناسب پوست سر چرب" : `مناسب ${a.hair_type}`)
  } else if (a.skin_type) {
    parts.push(`مناسب پوست ${a.skin_type}`)
  }
  const text = `${doc.title ?? ""} ${doc.body ?? ""}`
  const pushIf = (key: string, phrase: string) => {
    if (text.includes(key) && !parts.includes(phrase)) parts.push(phrase)
  }
  pushIf("شوره", "ضد شوره")
  pushIf("مخورده", "ضد شوره")
  pushIf("ریزش", "مقابله با ریزش مو")
  pushIf("وز", "افزایش حجم مو")
  pushIf("حجم", "افزایش حجم مو")
  pushIf("خشک", "رطوبت برای مو و پوست خشک")
  pushIf("بی‌حالتی", "بازگشت تم و چمک")
  pushIf("کم‌پشتی", "حجم بیشتر")
  pushIf("بی‌حجمی", "حجم بیشتر")
  pushIf("جوش", "مقابله با جوش")
  pushIf("لک", "تعدیل لک")
  pushIf("چینه‌وچروک", "کاهش چین‌وچروک")
  pushIf("چین‌وچروک", "کاهش چین‌وچروک")
  pushIf("چین و چروک", "کاهش چین‌وچروک")
  pushIf("حساسیت", "مناسب پوست حساس")
  pushIf("چربی", "کنترل چربی پوست سر")
  if (parts.length === 0) parts.push("محصولی متناسب با انتخاب‌های شما")
  return parts.slice(0, 2).join(" · ").replace(/قارشه/g, "شوره")
}

function consultUniqueStrings(arr: unknown[]): string[] {
  return Array.from(
    new Set(
      arr
        .filter((v): v is string => typeof v === "string")
        .map((s) => s.trim())
        .filter(Boolean)
    )
  )
}

/**
 * پرامپت سیستمی تصریحی برای consult_result (یک فراخوانی AI).
 * فقط ۳ خط و حداکثر ۴۵ کلمه؛ نام/قیمت/لینک/هشدار نمی‌نویسد (این‌ها由 کد افزوده می‌شوند).
 * max_tokens=150 تا متن قطع نشود.
 */
const CONSULT_RESULT_SYSTEM_PROMPT =
  "🔎 تحلیل دقیقاً بر اساس پاسخ‌های کاربر (مقادیر انتخابی کاربر در پیام هستند؛ با جواب‌های کاربر تناقض ایجاد نکن؛ نام/قیمت/لینک/هشدار ننویس)\\n" +
  "🧪 ۲ ترکیب کلیدی مناسب\\n" +
  "🗓 روتین یک‌خطی"

async function runConsultResultReply(
  scope: any,
  chat: any,
  conversationId: string,
  meta: Record<string, any>
): Promise<void> {
  const domain = meta.domain === "hair" ? "hair" : "skin"
  const metaKeywords = consultUniqueStrings(meta.keywords ?? [])
  const answerKeywords = consultUniqueStrings(
    Object.values(meta.answers ?? {})
      .flat()
      .filter((v) => v !== "none" && v !== "هیچکدام")
  )
  const keywords = consultUniqueStrings([...metaKeywords, ...answerKeywords])

  const range = consultBudgetRangeToman(meta.answers?.budget ?? null)

  const kb: any = scope.resolve(KB_MODULE)
  let docs: KbDoc[] = await searchKbByKeywords(kb, keywords, 30)
  docs = docs.filter((d) => d.source === "product")
  docs = docs.filter((d) => docDomain(d) === domain)
  if (range) docs = docs.filter((d) => priceInRangeToman(d.price_amount, range))
  docs = docs.slice(0, 3)

  let badgeApplied = false
  if (docs.length === 0 && range && range.max !== undefined) {
    const allDomain = (await searchKbByKeywords(kb, keywords, 50)).filter(
      (d) => d.source === "product" && docDomain(d) === domain
    )
    docs = nearestAboveBudget(allDomain, range.max).slice(0, 2)
    badgeApplied = docs.length > 0
  }

  const aiConfig = await resolveAiConfig(chat)
  let aiText = ""
  let aiOk = false
  if (CONSULT_USE_AI && aiConfig.apiKey) {
    try {
      const aiResult = await fetchConsultResultAI(docs, meta, keywords, chat)
      aiText = aiResult.text
      aiOk = true
      if (aiResult.usage) {
        try {
          await chat.recordAiUsage?.({
            conversation_id: conversationId,
            prompt_tokens: aiResult.usage.prompt_tokens ?? 0,
            completion_tokens: aiResult.usage.completion_tokens ?? 0,
            total_tokens: aiResult.usage.total_tokens ?? 0,
          })
        } catch (err) {
          console.error(
            "[ai-responder] خطای ثبت مصرف در consult_result:",
            err instanceof Error ? err.message : String(err)
          )
        }
      }
    } catch (error) {
      console.error(
        "[ai-responder] خطای AI consult_result:",
        error instanceof Error ? error.message : String(error)
      )
    }
  }

  const reply = await buildConsultResultReply(scope, docs, aiText, aiOk, keywords, meta, badgeApplied)
  await chat.createChatMessages({
    conversation_id: conversationId,
    role: "operator",
    content: reply,
    content_html: escapeHtml(reply),
    status: "sent",
    client_message_id: "ai_" + crypto.randomUUID(),
  })
}

/** پرامپت کاربر برای AI consult_result: فقط دامنه و پاسخ‌های کاربر (بدون لیست محصولات/KB). */
function consultResultUserContent(meta: Record<string, any>, keywords: string[]): string {
  const domainLabel = meta.domain === "hair" ? "مو" : "پوست"
  const answers = Object.entries(meta.answers ?? {})
    .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join("، ") : v}`)
    .join("؛ ")
  return (
    "دامنه: " +
    domainLabel +
    "\nپاسخ‌های کاربر: " +
    answers +
    "\nکلمات کلیدی: " +
    (meta.keywords ?? []).join("، ")
  )
}

async function fetchConsultResultAI(
  docs: KbDoc[],
  meta: Record<string, any>,
  keywords: string[],
  chat: any
): Promise<{
  text: string
  usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number }
}> {
  const aiConfig = await resolveAiConfig(chat)
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 20000)
  let res: Response
  try {
    res = await fetch(aiConfig.baseUrl + "/chat/completions", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + aiConfig.apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: aiConfig.model,
        max_tokens: 150,
        temperature: 0.4,
        messages: [
          { role: "system", content: CONSULT_RESULT_SYSTEM_PROMPT },
          { role: "user", content: consultResultUserContent(meta, keywords) },
        ],
      }),
      signal: controller.signal,
    })
  } finally {
    clearTimeout(timeout)
  }
  if (!res.ok) throw new Error("AI responded " + res.status)
  const data = await res.json()
  return {
    text: capWords(String(data.choices?.[0]?.message?.content ?? ""), 60),
    usage: data?.usage,
  }
}

const CONSULT_LABEL: Record<string, string> = {
  straight: "صاف", wavy: "موج‌دار", curly: "فر",
  oily: "چرب", dry: "خشک", normal: "نرمال", sensitive: "حساس", combination: "مختلط",
  dandruff: "شوره", itchy: "خارش", loss: "ریزش", dandruff_hair: "مخورده", volume: "وز",
  dryness: "خشکی", flatness: "کم‌پشتی", dullness: "بی‌حالتی",
  acne: "جوش", spot: "لک", wrinkle: "چین‌وچروک", dehydration: "کم‌آبی", pores: "منافذ باز", redness: "قرمزی",
}

/**逐ی: چربی > خشکی > ریزش > شوره > جوش > لک */
const CONSULT_INGREDIENTS: Record<string, string> = {
  چربی: "چای سبز، زینک",
  خشکی: "پانتنول، آلوئه‌ورا",
  ریزش: "کافئین، بیوتین",
  شوره: "پيروکتون، روغن درخت چای",
  جوش: "نیاسینامید، سالیسیلیک",
  لک: "ویتامین C، آربوتین",
}

const CONSULT_ROUTINE: Record<string, string> = {
  چربی: "یک روز در میان شامپو، هفته‌ای یکبار ماسک",
  خشکی: "شامپو سه‌روزه، ماسک مرطوب‌کننده هفتگی",
  ریزش: "سرم ضدریزش روزانه، شامپو سه‌روزه",
  شوره: "شامپو ضدشوره دو بار در هفته، شست‌وشو منظم",
  جوش: "کلینسر صبح و شب، مرطوب‌کننده خالی از تکه",
  لک: "سرم ویتامین C صبح، ضدآفتاب روزانه",
}

function consultCategory(meta: Record<string, any>): string {
  const answers = meta.answers ?? {}
  const get = (key: string): string[] => {
    const v = answers[key]
    return Array.isArray(v) ? v.map(String) : v ? [String(v)] : []
  }
  const order: string[] = []
  const typeId = String(answers.scalp_type ?? answers.hair_type ?? answers.skin_type ?? "")
  if (/چرب|oily/.test(typeId)) order.push("چربی")
  if (/خشک|dry/.test(typeId)) order.push("خشکی")
  for (const c of get("hair_concern").concat(get("concern"))) {
    if (/ریزش|loss/.test(c)) order.push("ریزش")
    if (/شوره|dandruff/.test(c)) order.push("شوره")
    if (/جوش|acne/.test(c)) order.push("جوش")
    if (/لک|spot/.test(c)) order.push("لک")
    if (/خشکی|dryness/.test(c)) order.push("خشکی")
  }
  const seen: string[] = []
  for (const c of order) if (!seen.includes(c)) seen.push(c)
  return seen[0] ?? "چربی"
}

/** analyzeی کد از جدول ثابت: دقیقاً ۳ خط، ۰ توکن، بدون نام محصول. */
function defaultConsultAnalysis(meta: Record<string, any>): string {
  const isHair = meta.domain === "hair"
  const d = isHair ? "مو" : "پوست"
  const answers = meta.answers ?? {}
  const get = (key: string): string[] => {
    const v = answers[key]
    return Array.isArray(v) ? v.map(String) : v ? [String(v)] : []
  }
  const cat = consultCategory(meta)
  const typeId = String(answers.scalp_type ?? answers.hair_type ?? answers.skin_type ?? "")
  const typeLabel = CONSULT_LABEL[typeId] || (isHair ? "مو" : "پوست")
  let head = isHair ? `مو ${typeLabel}` : `پوست ${typeLabel}`
  if (isHair && answers.scalp_type) {
    head += `، پوست سر ${CONSULT_LABEL[String(answers.scalp_type)] || String(answers.scalp_type)}`
  }
  const concernLabels = get("hair_concern")
    .concat(get("concern"))
    .map((v) => CONSULT_LABEL[v] || v)
    .filter((v, i, arr) => arr.indexOf(v) === i && v !== "none" && v !== "هیچکدام")
  if (concernLabels.length) head += " + " + concernLabels.join("، ")
  // بخش دغدغه خالی ⇒ در پیام نمایش داده نمی‌شود (بدون «none»/«هیچکدام»).
  return (
    "🔎 " +
    head +
    "\n🧪 " +
    CONSULT_INGREDIENTS[cat] +
    "\n🗓 " +
    (CONSULT_ROUTINE[cat] || "شست‌وشو صبح و شب، مرطوب‌کننده روزانه")
  )
}

/** warningها由 کد (نه AI): فقط اگر گزینه متناظر انتخاب شده باشد. */
function consultWarnings(meta: Record<string, any>): string[] {
  const warnings: string[] = []
  const allText = [
    ...Object.keys(meta.answers ?? {}),
    ...Object.values(meta.answers ?? {}).flat(),
    ...(meta.keywords ?? []),
  ]
    .join(" ")
  if (/بارداری|حمل|pregnancy/i.test(allText)) {
    warnings.push(
      "⛔ بارداری: رتینول در بارداری ممنوع است؛ قبل از هر استفاده به متخصص مراجعه کنید."
    )
  }
  if (/رنگ|دکلره/i.test(allText)) {
    warnings.push("⚠️ رنگ/دکلره: قبل از استفاده روی مو رنگ‌شده/دکلره‌شده تست کنید.")
  }
  if (/ریزش/i.test(allText)) {
    warnings.push(
      "⚠️ ریزش: در ریزش ناگهانی مو، مراجعه به متخصص پوست و موی توصیه می‌شود."
    )
  }
  if (/جوش/i.test(allText)) {
    warnings.push("⚠️ جوش: در جوش شدید پوست، مراجعه به متخصص پوست توصیه می‌شود.")
  }
  return warnings
}

async function buildCards(
  scope: any,
  docs: KbDoc[],
  keywords: string[],
  badgeApplied: boolean,
  userType: string
): Promise<string | null> {
  if (!docs.length) return null
  const type = String(userType ?? "")
  const ranked = type
    ? [...docs].sort((a, b) => {
        const at = String(a.title ?? "").includes(type) ? 1 : 0
        const bt = String(b.title ?? "").includes(type) ? 1 : 0
        return bt - at
      })
    : docs
  const items: ProductCardItem[] = []
  for (const [i, d] of ranked.entries()) {
    items.push({
      title: d.title ?? "محصول بدون عنوان",
      price_toman: priceToToman(d.price_amount) ?? 0,
      image: await resolveCardImage(scope, d),
      url: d.product_url ?? null,
      reason: buildCardReason(d),
      badge: i === 0 ? "⭐ بهترین انتخاب" : badgeApplied ? BADGE_ABOVE_BUDGET : null,
    })
  }
  return "\n```atico-products\n" + JSON.stringify(items) + "\n```"
}

/** تمیزسازی خروجی AI (فاز ۵): حذف خطوط با # یا شماره‌گذاری، حذف خطوط حاوی نام محصول،
 * نگه‌داشتن حداکثر ۳ خط و ۴۵ کلمه، شروع خطوط با 🔎/🧪/🗓. خالی ⇒ تحلیل پیش‌فرض. */
function sanitizeAiOutput(
  text: string,
  productNames: string[],
  fallback: string
): string {
  const lines = String(text ?? "")
    .split(/\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  const kept: string[] = []
  for (const line of lines) {
    if (/#/.test(line)) continue
    if (/^([-•*]|\d+[\.\)]|[۰-۹]+[\.\)])\s*/.test(line)) continue
    if (productNames.some((n) => n && line.includes(n))) continue
    if (!/^[🔎🧪🗓]/.test(line)) continue
    kept.push(line)
  }
  const words = kept
    .slice(0, 3)
    .join(" ")
    .split(/\s+/)
    .slice(0, 45)
  return words.length ? words.join(" ") : fallback
}

async function buildConsultResultReply(
  scope: any,
  docs: KbDoc[],
  aiText: string,
  aiOk: boolean,
  keywords: string[],
  meta: Record<string, any>,
  badgeApplied: boolean
): Promise<string> {
  const parts: string[] = []
  const productNames = docs.map((d) => d.title ?? "").filter(Boolean)
  parts.push(
    aiOk && aiText.trim()
      ? sanitizeAiOutput(aiText, productNames, defaultConsultAnalysis(meta))
      : defaultConsultAnalysis(meta)
  )
  const userType = String(
    meta.answers?.scalp_type ?? meta.answers?.hair_type ?? meta.answers?.skin_type ?? ""
  )
  const cards = await buildCards(scope, docs, keywords, badgeApplied, userType)
  if (cards) parts.push(cards)
  return parts.join("\n") + "\n\n__BTNS__مشاوره دوباره|سوال دیگه دارم|صحبت با اپراتور"
}

export async function runAiReply(
  scope: any,
  conversationId: string,
  customerText: string,
  delaySeconds: number = 60,
  metadata?: unknown
): Promise<void> {
  const chat: any = scope.resolve(CHAT_MODULE)
  try {
    let settings: Record<string, any> | null = null
    try {
      settings = await chat.getChatSettings?.()
    } catch {
      settings = null
    }

    const aiEnabled =
      settings?.ai_enabled === undefined || settings?.ai_enabled === true
    if (!aiEnabled) {
      await sendFallbackReply(chat, conversationId, customerText, "ai_disabled", scope)
      return
    }

    const meta =
      metadata && typeof metadata === "object"
        ? (metadata as Record<string, any>)
        : null
    const isConsultResult = meta?.type === "consult_result"

    if (isOperatorOnline()) return

    if (isExplicitOperatorRequest(customerText)) return

    // مسیر مشاوره‌ی مرحله‌ای: بدون تأخیر و بدون AI تا پایان مرحلهٔ ۳
    // (فاز A: فقط فرانت — بک‌اند غیرفعال است تا سوال تکراری نفرستد)
    const consultMeta =
      CONSULT_BACKEND_STAGES_ENABLED
        ? await getConsultMeta(chat, conversationId).catch(() => null)
        : null
    const delay =
      consultMeta || isConsultRequest(customerText) || isConsultResult
        ? 0
        : delaySeconds
    if (delay > 0) {
      await new Promise((resolve) =>
        setTimeout(resolve, delay * 1000)
      )
      if (isOperatorOnline()) return
      try {
        const lastMsg = await chat.getLastMessage?.(conversationId)
        if (lastMsg?.role === "operator") return
      } catch {
        // نادیده گرفتن
      }
    }

    if (isConsultResult) {
      await runConsultResultReply(scope, chat, conversationId, meta)
      return
    }

    const aiConfig = await resolveAiConfig(chat)

    if (!aiConfig.apiKey) {
      await sendFallbackReply(chat, conversationId, customerText, "no_key", scope)
      return
    }

    if (isConsultRequest(customerText)) {
      await setConsultMeta(chat, conversationId, { step: 1, answers: {} })
      const reply = buildConsultStartReply()
      await chat.createChatMessages({
        conversation_id: conversationId,
        role: "operator",
        content: reply,
        content_html: escapeHtml(reply),
        status: "sent",
        client_message_id: "ai_" + crypto.randomUUID(),
      })
      return
    }

    if (CONSULT_BACKEND_STAGES_ENABLED && consultMeta) {
      const step = consultMeta.step
      const current = CONSULT_STEPS[step - 1]
      if (current && current.options.includes(customerText.trim())) {
        const answers = { ...consultMeta.answers, [current.key]: customerText.trim() }
        if (step === CONSULT_STEPS.length) {
          await setConsultMeta(chat, conversationId, null)
          await runConsultRecommendation(scope, chat, conversationId, settings, answers)
          return
        }
        await setConsultMeta(chat, conversationId, { step: step + 1, answers })
        const reply = buildConsultStepReply(step + 1)
        await chat.createChatMessages({
          conversation_id: conversationId,
          role: "operator",
          content: reply,
          content_html: escapeHtml(reply),
          status: "sent",
          client_message_id: "ai_" + crypto.randomUUID(),
        })
        return
      }
      // متن آزاد وسط مسیر → ادامه می‌پایید و پرامپت کوتاهعمال می‌شود
    }

    // فاز ۵ — به AI فقط پاسخ‌های کاربر می‌رود: لیست محصولات، متن KB و تاریخچه ارسال نمی‌شود.
    const systemPrompt = buildAiSystemPrompt(settings)

    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 20000)
    let res: Response
    try {
      res = await fetch(
        aiConfig.baseUrl + "/chat/completions",
        {
          method: "POST",
          headers: {
            Authorization: "Bearer " + aiConfig.apiKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: aiConfig.model,
            max_tokens: 150,
            temperature: 0.4,
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: customerText },
            ],
          }),
          signal: controller.signal,
        }
      )
    } finally {
      clearTimeout(timeout)
    }

    if (!res.ok) {
      throw new Error("AI responded " + res.status)
    }
    const data = await res.json()
    const reply: string = sanitizeAiOutput(
      String(data.choices?.[0]?.message.content ?? ""),
      [],
      buildFallbackReply(customerText)
    )

    await chat.createChatMessages({
      conversation_id: conversationId,
      role: "operator",
      content: reply,
      content_html: escapeHtml(reply),
      status: "sent",
      client_message_id: "ai_" + crypto.randomUUID(),
    })

    AI_FAIL_COUNT.delete(conversationId)

    const usage = data.usage
    if (usage) {
      try {
        await chat.recordAiUsage?.({
          conversation_id: conversationId,
          prompt_tokens: usage.prompt_tokens ?? 0,
          completion_tokens: usage.completion_tokens ?? 0,
          total_tokens: usage.total_tokens ?? 0,
        })
      } catch {
        // نادیده گرفتن
      }
    }
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    console.error("[ai-responder] خطا:", msg)

    const isTimeout =
      /abort/i.test(msg) || /timeout/i.test(msg) || msg.includes("AbortError")
    await sendFallbackReply(
      chat,
      conversationId,
      customerText,
      isTimeout ? "timeout" : "error",
      scope
    )
  }
}
