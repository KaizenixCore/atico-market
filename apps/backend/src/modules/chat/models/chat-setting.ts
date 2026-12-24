import { model } from "@medusajs/framework/utils"

/**
 * S1 — تنظیمات چت و پشتیبانی (singleton).
 *
 * جدول «chat_setting» (مفرد، هم‌نام با site_setting) فقط یک ردیف دارد؛
 * سرویس با take: 1 می‌خواند و در صورت نبود ردیف، route ها مقادیر پیش‌فرض
 * برمی‌گردانند (بدون خطا) تا رفتار فعلی ویجت عوض نشود.
 *
 * فیلدها:
 *  - is_enabled      : چت فعال باشد یا نه (پیش‌فرض true = رفتار امروز ویجت)
 *  - welcome_message : پیام خوش‌آمد خودکار
 *  - timezone        : منطقهٔ زمانی محاسبهٔ ساعات کاری (پیش‌فرض Asia/Tehran)
 *  - business_hours  : json — روزهای هفته با بازهٔ from/to
 *                      (بازهٔ شبانه مجاز نیست: to باید بعد از from باشد — در S2 با zod)
 *  - offline_message : پیام خارج از ساعت کاری
 *  - contact_phone   : شماره تماس برای ارجاع به کارشناس
 *  - social_links    : json — لینک‌های شبکه‌های اجتماعی
 *  - ai_enabled      : boolean — پاسخ خودکار AI (پیش‌فرض true)
 *  - ai_model        : text — مدل AvalAI (انتخاب یا تایپ دستی)
 *  - ai_base_url     : text — Base URL (پیش‌فرض https://api.avalai.ir/v1)
 *  - ai_system_prompt: text — System Prompt (لحن و شخصیت دستیار)
 *  - ai_max_tokens   : integer — سقف توکن هر پاسخ
 *  - ai_temperature  : float — دایರೆ حرارت پاسخ
 *  - ai_cap_type     : text — نوع سقف: 'tokens' یا 'toman'
 *  - ai_cap_daily    : integer — سقف مصرف روزانه
 *  - ai_cap_monthly  : integer — سقف مصرف ماهانه
 *  - ai_reply_delay_seconds: integer — تأخیر پاسخ خودکار (ثانیه)
 *
 * created_at/updated_at/deleted_at توسط DML افزوده می‌شوند.
 */
export default model.define("chat_setting", {
  id: model.id({ prefix: "chats" }).primaryKey(),
  is_enabled: model.boolean().default(true),
  welcome_message: model.text().nullable(),
  timezone: model.text().default("Asia/Tehran"),
  business_hours: model.json().nullable(),
  offline_message: model.text().nullable(),
  contact_phone: model.text().nullable(),
  social_links: model.json().nullable(),
  // AI (فاز ۴)
  ai_enabled: model.boolean().default(true),
  ai_model: model.text().nullable(),
  ai_base_url: model.text().nullable(),
  ai_system_prompt: model.text().nullable(),
  ai_max_tokens: model.number().nullable(),
  ai_temperature: model.number().nullable(),
  ai_cap_type: model.text().nullable(),
  ai_cap_daily: model.number().nullable(),
  ai_cap_monthly: model.number().nullable(),
  ai_reply_delay_seconds: model.number().nullable(),
}).indexes([
  {
    name: "IDX_chat_setting_deleted_at",
    on: ["deleted_at"],
    where: "deleted_at IS NULL",
  },
])
