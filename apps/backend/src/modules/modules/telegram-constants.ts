/**
 * F13.1 — ثابت‌های دانش پایهٔ Bot API تلگرام (PHASE A)
 * این محدودیت‌ها به‌صورت constant در کد تعریف شده و در سراسر موتور قالب رعایت می‌شوند.
 */

/** حداکثر طول caption در sendPhoto / media[0] در sendMediaGroup */
export const TELEGRAM_CAPTION_MAX = 1024;

/** حداکثر طول متن در sendMessage */
export const TELEGRAM_MESSAGE_MAX = 4096;

/** حداکثر تعداد آیتم در sendMediaGroup */
export const TELEGRAM_MEDIA_GROUP_MAX = 10;

/** حداقل فاصلهٔ زمانی بین دو پست به یک چت (میلی‌ثانیه) — A5 */
export const TELEGRAM_MIN_POST_INTERVAL_MS = 3000;

/** حداکثر تلاش برای 429/retry_after — A5 */
export const TELEGRAM_MAX_RETRY_ATTEMPTS = 3;

/** تگ‌های HTML مجاز تلگرام (parse_mode=HTML) — A4 */
export const TELEGRAM_ALLOWED_TAGS = new Set([
  "b",
  "strong",
  "i",
  "em",
  "u",
  "ins",
  "s",
  "strike",
  "del",
  "a",
  "code",
  "pre",
  "tg-spoiler",
  "blockquote",
]);

/** Schemeهای مجاز inline button url — A3 */
export const ALLOWED_BUTTON_SCHEMES = ["https:", "tg:"];

/** حداکثر سایز هر فایل تصویر (بایت) — A6 */
export const TELEGRAM_MAX_FILE_BYTES = 10 * 1024 * 1024;

/** regex شناسایی URL عمومی https برای تصاویر */
export const HTTPS_URL_RE = /^https:\/\/[^\s]+$/i;

/** regex شناسایی خطای «failed to get HTTP URL content» از تلگرام */
export const TELEGRAM_URL_CONTENT_ERROR_RE = /failed to get http url content/i;

/** پیش‌فرض‌های قالب (فقط در seed استفاده می‌شوند — hardcode نکنید) */
export const DEFAULT_TEMPLATE_ID = "default";

export const DEFAULT_CAPTION_TEMPLATE = `🛍 {{title_hashtag}}

📦 کد محصول: #{{sku}}
{{#if options}}⬜️ {{options_label}}: {{options}}
{{/if}}{{#if has_discount}}💰 قیمت: <s>{{original_price}}</s> ← {{final_price}} تومان (تخفیف {{discount_percent}}٪)
{{else}}💰 قیمت: {{final_price}} تومان
{{/if}}📦 وضعیت: {{stock_status}}
{{#if short_description}}
📝 توضیحات:
{{short_description}}
{{/if}}
🗂 دسته‌بندی: {{category_hashtags}}

🔗 لینک خرید: {{product_url}}`;

export const DEFAULT_CTA_TEXT = "👇 برای خرید کلیک کنید";

export const DEFAULT_BUTTONS = [
  { key: "buy", enabled: true, row: 1, order: 1, label: "🛒 خرید محصول", url: "{{product_url}}" },
  { key: "call", enabled: true, row: 2, order: 1, label: "📞 تماس", url: "https://aticomarket.com/contact" },
  { key: "whatsapp", enabled: true, row: 2, order: 2, label: "🟢 واتساپ", url: "https://wa.me/989000000000" },
  { key: "instagram", enabled: true, row: 2, order: 3, label: "📸 اینستاگرام", url: "https://instagram.com/aticomarket" },
  { key: "etrust", enabled: true, row: 3, order: 1, label: "🛡️ نماد اعتماد الکترونیکی", url: "https://aticomarket.com/enamad" },
] as const;

/** لیست متغیرهای قابل استفاده در قالب — برای API و راهنمای پنل */
export const TEMPLATE_VARS = [
  { key: "title", desc: "نام کالا", sample: "ماشین لباسشویی ۸ کیلوگرم یونیوا" },
  { key: "title_hashtag", desc: "نام کالا به‌صورت هشتگ", sample: "#ماشین_لباسشویی_۸_کیلوگرم" },
  { key: "sku", desc: "شناسهٔ محصول (sku واریانت یا handle)", sample: "uniwa-8kg" },
  { key: "brand", desc: "برند", sample: "یونیوا" },
  { key: "price", desc: "قیمت پایه", sample: "۸۵,۰۰۰,۰۰۰" },
  { key: "final_price", desc: "قیمت نهایی", sample: "۷۹,۹۰۰,۰۰۰" },
  { key: "original_price", desc: "قیمت قبل از تخفیف", sample: "۸۵,۰۰۰,۰۰۰" },
  { key: "discount_percent", desc: "درصد تخفیف", sample: "۶" },
  { key: "has_discount", desc: "آیا تخفیف دارد", sample: "true" },
  { key: "currency", desc: "واحد پول", sample: "تومان" },
  { key: "short_description", desc: "توضیح کوتاه (کوتاه‌شده)", sample: "شست‌وشوی قدرتمند با موتور کم‌صدا…" },
  { key: "full_description", desc: "توضیح کامل", sample: "…" },
  { key: "category", desc: "نام دسته", sample: "لوازم خانگی" },
  { key: "category_hashtags", desc: "هشتگ دسته‌ها", sample: "#لوازم_خانگی" },
  { key: "options", desc: "گزینه‌ها (مثل رنگ‌ها)", sample: "سفید، طوسی" },
  { key: "options_label", desc: "برچسب گزینه‌ها", sample: "رنگ‌بندی" },
  { key: "variants_summary", desc: "خلاصهٔ واریانت‌ها", sample: "۲ گزینه" },
  { key: "stock_status", desc: "وضعیت موجودی", sample: "✅ موجود" },
  { key: "product_url", desc: "لینک محصول", sample: "https://aticomarket.com/ir/products/uniwa-8kg" },
] as const;
