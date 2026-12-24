// ─── G50 — رجیستری رویدادها (منبع واحد حقیقت) ─────────────────────────────────
// ۱۰ رویداد seed می‌شوند؛ پترن‌ها در `.local-storage/sms-settings.json` ذخیره و
// از پنل ادمین قابل ویرایش‌اند. متن‌های fallback عمداً بدون ایموجی هستند.

import type { SmsEventDef } from "./types";
import type { SmsSettingsRaw } from "./settings";

/** کد اشتباهِ قدیمی «ثبت سفارش» (order_id ندارد) — G50/D7 */
export const LEGACY_WRONG_ORDER_PATTERN = "1f6ralq1pkvy87h";
/** کد اشتباه «ثبت سفارش» که متغیر b_first_name را عددی می‌خواست — G51 */
export const WRONG_ORDER_PATTERN = "b8pxtgr0s19g3nz";
/** کد درست و فعال «ثبت سفارش» در IPPanel (vars: b_first_name, order_id) — G51 */
export const CORRECT_ORDER_PATTERN = "vizxzuszcdn8dkt";
/** پترن متعلق به پروژهٔ دیگری است — هرگز استفاده/تنظیم نشود */
export const FORBIDDEN_PATTERN = "eq7xyc17pv2pnk6";

/**
 * G51 — نگاشت کدهای اشتباه هر رویداد → کد درست (خودترمیمی در seed).
 * اگر مقدار ذخیره‌شدهٔ کاربر یکی از این کدهای اشتباه باشد، با کد درست عوض می‌شود.
 * ⚠️ otp_login عمداً اینجا نیست: در تصمیم نهایی G51 پترن `3xc5szrt5woct1e` تأیید
 * شد و نباید به vb9y11v0l7n2lff (پترن مرده) برگردد.
 */
export const WRONG_PATTERN_CODES: Record<string, string[]> = {
  order_placed: [LEGACY_WRONG_ORDER_PATTERN, WRONG_ORDER_PATTERN],
  customer_welcome: ["7p3rzjvt9dq7drz"],
};

export const SMS_EVENT_SEEDS: SmsEventDef[] = [
  {
    event_key: "otp_login",
    title_fa: "ورود / ثبت‌نام",
    ippanel_pattern_code: "vb9y11v0l7n2lff",
    params: ["code"],
    fallback_text_template: "رمز یکبار مصرف ورود شما {code} می باشد. آتیکو مارکت",
    enabled: true,
    sort_order: 1,
  },
  {
    event_key: "customer_welcome",
    title_fa: "خوش‌آمدگویی",
    // G51 — کد درست در IPPanel ثبت شده اما وضعیتش «رد شده» است → تا تأیید، خاموش
    ippanel_pattern_code: "hdvdknxdo1yxtn3",
    params: ["name"],
    fallback_text_template:
      "{name} گرامی به آتیکو مارکت، مرجع خرید آنلاین کالاهای متنوع خوش آمدید. aticomarket.com",
    enabled: false,
    sort_order: 2,
  },
  {
    event_key: "order_placed",
    title_fa: "ثبت سفارش",
    // G51 — کد اشتباه قبلی (b8pxtgr0s19g3nz) با کد درست و فعال جایگزین شد
    ippanel_pattern_code: CORRECT_ORDER_PATTERN,
    params: ["b_first_name", "order_id"],
    fallback_text_template:
      "درود {b_first_name} عزیز، سفارش شما با شماره {order_id} ثبت و پرداخت شد. آتیکو مارکت",
    enabled: true,
    sort_order: 3,
  },
  {
    event_key: "order_confirmed",
    title_fa: "تأیید / تماس گرفته شد",
    ippanel_pattern_code: "as189054tcm2mt3",
    params: ["order_id"],
    fallback_text_template: "سفارش {order_id} تایید شد و بزودی بسته‌بندی می‌شود. آتیکو مارکت",
    enabled: true,
    sort_order: 4,
  },
  {
    event_key: "order_packing",
    title_fa: "در حال بسته‌بندی",
    ippanel_pattern_code: "lr0nv7ci9vxmi9q",
    params: ["order_id"],
    fallback_text_template: "سفارش {order_id} در حال بسته‌بندی است و بزودی ارسال می‌شود. آتیکو مارکت",
    enabled: true,
    sort_order: 5,
  },
  {
    event_key: "order_customizing",
    title_fa: "در حال سفارشی‌سازی",
    ippanel_pattern_code: "38911awog151nfr",
    params: ["order_id"],
    fallback_text_template: "سفارش {order_id} در حال آماده‌سازی و سفارشی‌سازی است. آتیکو مارکت",
    enabled: true,
    sort_order: 6,
  },
  {
    event_key: "order_shipped",
    title_fa: "ارسال شد",
    ippanel_pattern_code: "zihc5ivr04v2ohf",
    params: ["order_id", "tracking_code"],
    fallback_text_template: "سفارش {order_id} ارسال شد. کد رهگیری: {tracking_code} آتیکو مارکت",
    enabled: true,
    sort_order: 7,
  },
  {
    event_key: "order_delivered",
    title_fa: "تحویل شد",
    ippanel_pattern_code: "la55hqzb167mtkp",
    params: ["b_name", "order_id"],
    fallback_text_template:
      "{b_name} عزیز، سفارش {order_id} تحویل داده شد. نظر شما برای ما مهم است. آتیکو مارکت",
    enabled: true,
    sort_order: 8,
  },
  {
    event_key: "order_returned",
    title_fa: "مرجوعی",
    ippanel_pattern_code: "xum9jz3ms7z9qmx",
    params: ["order_id"],
    fallback_text_template:
      "سفارش {order_id} درخواست مرجوعی ثبت شد. تا ۴۸ ساعت آینده تماس می‌گیریم. آتیکو مارکت",
    enabled: true,
    sort_order: 9,
  },
  {
    event_key: "review_request",
    title_fa: "نظرسنجی محصول",
    ippanel_pattern_code: "qmhhp466jvpkv0v",
    params: ["name", "family", "token"],
    fallback_text_template:
      "{name} {family} عزیز، از سفارش شما در آتیکو مارکت متشکریم. نظرتان را از این لینک ثبت کنید: https://aticomarket.com/send-order-review?t={token}",
    // صفحهٔ /send-order-review در استورفرانت وجود ندارد → خاموش (تسک نظرسنجی)
    enabled: false,
    sort_order: 10,
  },
  {
    event_key: "order_cancelled",
    title_fa: "لغو سفارش",
    // G51 — پترن در IPPanel ثبت شده اما «در انتظار تأیید» است → تا تأیید، خاموش
    ippanel_pattern_code: "pmwo68hetxg9fae",
    params: ["order_id"],
    fallback_text_template: "سفارش {order_id} لغو شد. آتیکو مارکت",
    enabled: false,
    sort_order: 11,
  },
];

/**
 * Seed ایدمپوتنت رویدادها در تنظیمات + اصلاح پترن اشتباه ثبت سفارش (D7).
 * مقادیر موجود کاربر هرگز overwrite نمی‌شوند (فقط کلیدهای غایب/خالی پر می‌شوند).
 */
export function ensureEventsSeeded(settings: SmsSettingsRaw): {
  settings: SmsSettingsRaw;
  changed: boolean;
} {
  const next: SmsSettingsRaw = JSON.parse(JSON.stringify(settings || {}));
  let changed = false;

  if (!next.events || typeof next.events !== "object") {
    next.events = {};
    changed = true;
  }

  for (const seed of SMS_EVENT_SEEDS) {
    const existing = next.events[seed.event_key];
    if (!existing) {
      next.events[seed.event_key] = { ...seed, params: [...seed.params] };
      changed = true;
      continue;
    }
    if (!existing.ippanel_pattern_code && seed.ippanel_pattern_code) {
      existing.ippanel_pattern_code = seed.ippanel_pattern_code;
      changed = true;
    }
    // G51 — خودترمیمی: کدهای اشتباه شناخته‌شده با کد درست جایگزین می‌شوند
    const wrongCodes = WRONG_PATTERN_CODES[seed.event_key];
    if (
      wrongCodes &&
      existing.ippanel_pattern_code &&
      wrongCodes.includes(existing.ippanel_pattern_code) &&
      seed.ippanel_pattern_code
    ) {
      existing.ippanel_pattern_code = seed.ippanel_pattern_code;
      changed = true;
    }
    if (!Array.isArray(existing.params) || existing.params.length === 0) {
      existing.params = [...seed.params];
      changed = true;
    }
    if (!existing.fallback_text_template && seed.fallback_text_template) {
      existing.fallback_text_template = seed.fallback_text_template;
      changed = true;
    }
    if (typeof existing.enabled !== "boolean") {
      existing.enabled = seed.enabled;
      changed = true;
    }
    if (typeof existing.sort_order !== "number") {
      existing.sort_order = seed.sort_order;
      changed = true;
    }
    if (!existing.title_fa && seed.title_fa) {
      existing.title_fa = seed.title_fa;
      changed = true;
    }
  }

  // D7/G51 — اصلاح پترن اشتباه «ثبت سفارش» در فیلد قدیمی
  const ippanel = next.providers?.ippanel;
  if (
    ippanel?.patterns?.orderPattern &&
    (ippanel.patterns.orderPattern === LEGACY_WRONG_ORDER_PATTERN ||
      ippanel.patterns.orderPattern === WRONG_ORDER_PATTERN)
  ) {
    ippanel.patterns.orderPattern = CORRECT_ORDER_PATTERN;
    changed = true;
  }

  return { settings: next, changed };
}
