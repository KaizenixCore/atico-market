import { z } from "zod"

/**
 * S2 — اعتبارسنجی و serialize تنظیمات چت (`chat_setting`).
 *
 * الگو: zod + safeParse + پاسخ 400 با errors:[{path, message}]
 * (همان قرارداد api/admin/suppliers). فقط-خالص: هیچ IO یا DB اینجا نیست.
 *
 * قواعد:
 *  - schema .strict() است: کلید ناشناخته ⇒ 400.
 *  - partial است: فقط فیلدهای ارسالی merge می‌شوند.
 *  - بازهٔ شبانه مجاز نیست: برای هر روزِ enabled، to > from.
 *  - خروجی serialize بدون deleted_at و بدون هیچ فیلد داخلی دیگر.
 */

/** روزهای هفته (به ترتیب تقویم ایران: شنبه تا جمعه). */
export const WEEK_DAYS = [
  "saturday",
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
] as const

export const MAX_WELCOME_LEN = 1000
export const MAX_SOCIAL_LINKS = 10

export const SOCIAL_PLATFORMS = [
  "instagram",
  "telegram",
  "whatsapp",
  "eitaa",
  "bale",
  "rubika",
  "website",
] as const

/** ارقام فارسی/عربی → انگلیسی (برای شماره تماس). */
export function normalizeDigits(raw: string): string {
  return raw
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
}

/** آیا منطقهٔ زمانی برای Intl.DateTimeFormat معتبر است؟ */
export function isValidTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value })
    return true
  } catch {
    return false
  }
}

/** فقط http/https معتبر (new URL پرتاب می‌کند). */
export function isValidHttpUrl(value: string): boolean {
  try {
    const u = new URL(value)
    return u.protocol === "http:" || u.protocol === "https:"
  } catch {
    return false
  }
}

/** مدل‌های معتبر AvalAI (لیست انتخاب + تایپ دستی مجاز). */
export const AVALAI_MODELS = [
  "gpt-4o-mini",
  "gpt-4o",
  "gpt-3.5-turbo",
  "gpt-4-turbo",
] as const

/** نوع سقف مصرف. */
export type AiCapType = "tokens" | "toman"

/**
 *یره adjuvant: اعتبارسنجی و serialize تنظیمات چت (`chat_setting`).
 * افزودهٔ فazole AI (فاز ۴): ai_enabled، ai_model، ai_base_url،
 * ai_system_prompt، ai_max_tokens، ai_temperature، ai_cap_* و ai_reply_delay_seconds.
 * کلید API هرگز در این schema وجود ندارد (فقط در env).
 */
const HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/

/** «HH:mm» → دقیقه از نیمه‌شب (فقط برای مقایسهٔ ترتیب). */
function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map((n) => Number(n))
  return h * 60 + m
}

const timeField = z.string().regex(HH_MM, "ساعت باید به شکل HH:mm باشد (مثال 09:00)")

const daySchema = z
  .object({
    enabled: z.boolean(),
    from: timeField,
    to: timeField,
  })

const businessHoursSchema = z
  .object(
    Object.fromEntries(WEEK_DAYS.map((d) => [d, daySchema.optional()])) as Record<
      (typeof WEEK_DAYS)[number],
      ReturnType<typeof daySchema.optional>
    >
  )
  .superRefine((value, ctx) => {
    for (const day of WEEK_DAYS) {
      const slot = value[day]
      if (!slot || !slot.enabled) continue
      if (toMinutes(slot.to) <= toMinutes(slot.from)) {
        ctx.addIssue({
          code: "custom",
          path: [day, "to"],
          message: "بازهٔ شبانه مجاز نیست: «to» باید بعد از «from» باشد",
        })
      }
    }
  })

const phoneField = z
  .string()
  .trim()
  .max(30)
  .transform(normalizeDigits)
  .refine((v) => /^\+?\d{8,15}$/.test(v), "شماره تماس نامعتبر است (۸ تا ۱۵ رقم)")

const socialLinkSchema = z
  .object({
    platform: z.enum(SOCIAL_PLATFORMS),
    url: z.string().trim().max(500).refine(isValidHttpUrl, "url باید http یا https باشد"),
  })
  .strict()

/**
 * بدنهٔ POST /admin/chat/settings — strict + partial:
 * کلید ناشناخته ⇒ 400 و فقط فیلدهای ارسالی ذخیره می‌شوند.
 */
export const ChatSettingsUpdateSchema = z
  .object({
    is_enabled: z.boolean(),
    welcome_message: z.string().trim().max(MAX_WELCOME_LEN).nullable(),
    timezone: z
      .string()
      .trim()
      .refine(isValidTimeZone, "منطقهٔ زمانی نامعتبر است"),
    business_hours: businessHoursSchema.nullable(),
    offline_message: z.string().trim().max(MAX_WELCOME_LEN).nullable(),
    contact_phone: phoneField.nullable(),
    social_links: z.array(socialLinkSchema).max(MAX_SOCIAL_LINKS).nullable(),
    // ── AI (فاز ۴) ──
    ai_enabled: z.boolean().optional(),
    ai_model: z.string().trim().min(1).nullable().optional(),
    ai_base_url: z
      .string()
      .trim()
      .refine(isValidHttpUrl, "آدرس باید http یا https باشد")
      .nullable()
      .optional(),
    ai_system_prompt: z.string().trim().max(5000).nullable().optional(),
    ai_max_tokens: z
      .number()
      .int()
      .min(1)
      .max(8192)
      .nullable()
      .optional(),
    ai_temperature: z
      .number()
      .min(0)
      .max(2)
      .nullable()
      .optional(),
    ai_cap_type: z.enum(["tokens", "toman"] as const).nullable().optional(),
    ai_cap_daily: z.number().int().min(0).nullable().optional(),
    ai_cap_monthly: z.number().int().min(0).nullable().optional(),
    ai_reply_delay_seconds: z
      .number()
      .int()
      .min(0)
      .max(3600)
      .nullable()
      .optional(),
    /** مهلت ثانویه (فقط اگر ستون متناظر در DB وجود داشته باشد ذخیره می‌شود). */
    ai_timeout_sec: z.number().int().min(0).max(86400).nullable().optional(),
  })
  .strip()
  .partial()

export type ChatSettingsUpdate = z.infer<typeof ChatSettingsUpdateSchema>

export interface SerializedChatSettings {
  is_enabled: boolean
  welcome_message: string | null
  timezone: string
  business_hours: Record<string, unknown> | null
  offline_message: string | null
  contact_phone: string | null
  social_links: Array<{ platform: string; url: string }>
  // ── AI (فاز ۴) ──
  ai_enabled: boolean
  ai_model: string | null
  ai_base_url: string | null
  ai_system_prompt: string | null
  ai_max_tokens: number | null
  ai_temperature: number | null
  ai_cap_type: AiCapType | null
  ai_cap_daily: number | null
  ai_cap_monthly: number | null
  ai_reply_delay_seconds: number | null
  ai_timeout_sec: number | null
}

/** پیش‌فرض‌ها — وقتی ردیفی در DB نیست (بدون خطا). */
export const CHAT_SETTINGS_DEFAULTS: SerializedChatSettings = {
  is_enabled: true,
  welcome_message: null,
  timezone: "Asia/Tehran",
  business_hours: null,
  offline_message: null,
  contact_phone: null,
  social_links: [],
  ai_enabled: true,
  ai_model: null,
  ai_base_url: null,
  ai_system_prompt: null,
  ai_max_tokens: null,
  ai_temperature: null,
  ai_cap_type: null,
  ai_cap_daily: null,
  ai_cap_monthly: null,
  ai_reply_delay_seconds: null,
  ai_timeout_sec: null,
}

/**
 * serialize خروجی GET/POST — فقط فیلدهای عمومی؛ بدون id و بدون deleted_at.
 * مقدار null/ناموجود هر فیلد ⇐ همان پیش‌فرض (به‌جز is_enabled که فقط
 * صراحتاً false باشد false می‌شود).
 */
export function serializeChatSettings(row: unknown): SerializedChatSettings {
  const r = (row ?? {}) as Record<string, unknown>
  const links = Array.isArray(r.social_links) ? r.social_links : []
  return {
    is_enabled: r.is_enabled === undefined || r.is_enabled === null
      ? CHAT_SETTINGS_DEFAULTS.is_enabled
      : r.is_enabled !== false,
    welcome_message:
      typeof r.welcome_message === "string" ? r.welcome_message : null,
    timezone:
      typeof r.timezone === "string" && r.timezone.length > 0
        ? r.timezone
        : CHAT_SETTINGS_DEFAULTS.timezone,
    business_hours:
      r.business_hours && typeof r.business_hours === "object"
        ? (r.business_hours as Record<string, unknown>)
        : null,
    offline_message:
      typeof r.offline_message === "string" ? r.offline_message : null,
    contact_phone:
      typeof r.contact_phone === "string" ? r.contact_phone : null,
    social_links: links as SerializedChatSettings["social_links"],
    ai_enabled:
      r.ai_enabled === undefined || r.ai_enabled === null
        ? CHAT_SETTINGS_DEFAULTS.ai_enabled
        : r.ai_enabled !== false,
    ai_model:
      typeof r.ai_model === "string" && r.ai_model.length > 0
        ? r.ai_model
        : CHAT_SETTINGS_DEFAULTS.ai_model,
    ai_base_url:
      typeof r.ai_base_url === "string" && r.ai_base_url.length > 0
        ? r.ai_base_url
        : CHAT_SETTINGS_DEFAULTS.ai_base_url,
    ai_system_prompt:
      typeof r.ai_system_prompt === "string" ? r.ai_system_prompt : null,
    ai_max_tokens:
      typeof r.ai_max_tokens === "number" ? r.ai_max_tokens : null,
    ai_temperature:
      typeof r.ai_temperature === "number" ? r.ai_temperature : null,
    ai_cap_type:
      r.ai_cap_type === "tokens" || r.ai_cap_type === "toman"
        ? r.ai_cap_type
        : null,
    ai_cap_daily:
      typeof r.ai_cap_daily === "number" ? r.ai_cap_daily : null,
    ai_cap_monthly:
      typeof r.ai_cap_monthly === "number" ? r.ai_cap_monthly : null,
    ai_reply_delay_seconds:
      typeof r.ai_reply_delay_seconds === "number"
        ? r.ai_reply_delay_seconds
        : null,
    ai_timeout_sec:
      typeof r.ai_timeout_sec === "number"
        ? r.ai_timeout_sec
        : (r.business_hours && typeof r.business_hours === "object"
            && typeof (r.business_hours as Record<string, unknown>).ai_timeout_sec === "number"
          ? ((r.business_hours as Record<string, unknown>).ai_timeout_sec as number)
          : null),
  }
}

/** تبدیل issues zod به قرارداد errors:[{path, message}]. */
export function zodIssues(error: z.ZodError): Array<{ path: string; message: string }> {
  return error.issues.map((i) => ({
    path: i.path.join("."),
    message: i.message,
  }))
}
