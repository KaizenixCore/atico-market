// ─── G50 — نرمال‌سازی و اعتبارسنجی (قبل از هر ارسال، بدون استثنا) ─────────────

import type { SmsEventDef } from "./types";

const FA_AR_DIGITS: Record<string, string> = {
  "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4",
  "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9",
  "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4",
  "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
};

/** ارقام فارسی/عربی → انگلیسی (روی همهٔ پارامترها) */
export function toEnglishDigits(input: unknown): string {
  if (input === null || input === undefined) return "";
  return String(input).replace(/[۰-۹٠-٩]/g, (d) => FA_AR_DIGITS[d] ?? d);
}

/** حذف کاراکترهای کنترلی/newline + trim + فشرده‌سازی فاصله‌ها */
export function stripControl(input: unknown): string {
  return toEnglishDigits(input)
    .replace(/[\u0000-\u001F\u007F\u200B-\u200F\u2028\u2029]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** فقط ارقام */
export function digitsOnly(input: unknown): string {
  return toEnglishDigits(input).replace(/\D+/g, "");
}

export function truncate(value: string, max: number): string {
  return value.length > max ? value.slice(0, max) : value;
}

/**
 * نرمال‌سازی واحد شمارهٔ موبایل ایران → «09XXXXXXXXX» (۱۱ رقم)
 * ورودی‌های مجاز: 09xxxxxxxxx / 9xxxxxxxxx / +989xxxxxxxxx / 00989xxxxxxxxx
 * نامعتبر → null
 */
export function normalizeIranianMobile(input: unknown): string | null {
  let v = toEnglishDigits(input).replace(/[\s\-().]/g, "").trim();
  if (!v) return null;
  if (v.startsWith("+98")) v = "0" + v.slice(3);
  else if (v.startsWith("0098")) v = "0" + v.slice(4);
  else if (v.startsWith("98") && v.length === 12) v = "0" + v.slice(2);
  else if (v.startsWith("9") && v.length === 10) v = "0" + v;
  return /^09\d{9}$/.test(v) ? v : null;
}

const PARAM_MAX: Record<string, number> = {
  b_name: 40,
  b_first_name: 30,
  family: 40,
  token: 40,
};

/** سقف طول name وابسته به رویداد است */
const NAME_MAX_BY_EVENT: Record<string, number> = {
  customer_welcome: 20,
  review_request: 40,
};

/** اولین کاندیدای غیرخالی را (فقط ارقام) برمی‌گرداند — D3 */
export function pickTrackingCode(candidates: Array<unknown>): string {
  for (const c of candidates) {
    const d = digitsOnly(c);
    if (d) return d;
  }
  return "";
}

/**
 * ساخت پارامترهای نهایی برای یک رویداد.
 * - فقط کلیدهای تعریف‌شده در event.params ارسال می‌شوند
 * - tracking_code: فقط ارقام؛ خالی → error='empty_tracking_code'
 * - هیچ مقدار null/undefined ارسال نمی‌شود (رشتهٔ خالی)
 */
export function buildEventParams(
  event: SmsEventDef,
  raw: Record<string, unknown>
): { params: Record<string, string>; error?: string } {
  const params: Record<string, string> = {};
  for (const key of event.params) {
    if (key === "tracking_code") {
      const value = digitsOnly(raw[key]);
      if (!value) return { params, error: "empty_tracking_code" };
      params[key] = value;
      continue;
    }
    let value = stripControl(raw[key]);
    if (key === "name") {
      value = truncate(value, NAME_MAX_BY_EVENT[event.event_key] ?? 40);
    } else if (PARAM_MAX[key]) {
      value = truncate(value, PARAM_MAX[key]);
    }
    params[key] = value;
  }
  return { params };
}

/** ماسک داده‌های حساس پیش از ذخیره در sms_log (R2/S4) */
export function maskParams(params: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(params)) {
    if (k === "code" || k === "password" || k === "verification-code") out[k] = "******";
    else if (k === "token") out[k] = v ? `${v.slice(0, 6)}...` : "";
    else out[k] = v;
  }
  return out;
}

/** رندر قالب fallback با پارامترها */
export function renderTemplate(template: string, params: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_m, key: string) => params[key] ?? "");
}

/**
 * تشخیص خطای unique violation — R1/B1
 * سه لایه (مستقل از هم):
 *  ۱) کد خطای PostgreSQL (23505) — پایدار و مستقل از متن پیام
 *  ۲) نام کلاس خطا / نام constraint (UniqueConstraint | UniqueViolation | ...)
 *  ۳) متن پیام (شامل قالب wrapشدهٔ ORM: «... already exists.»)
 * ⚠️ لایهٔ ORM خطا را wrap می‌کند؛ در نتیجه cause/driverError/originalError/errors
 * هم به‌صورت بازگشتی پیمایش می‌شوند (با محافظ حلقه برای جلوگیری از دور بی‌پایان).
 */
export function isDuplicateKeyError(error: unknown): boolean {
  const seen = new Set<unknown>();

  const inspect = (candidate: unknown): boolean => {
    if (!candidate || typeof candidate !== "object") return false;
    if (seen.has(candidate)) return false;
    seen.add(candidate);

    const e = candidate as Record<string, any>;

    // لایه ۱ — کد خطای پستگرس (مستقل از متن پیام)
    if (e.code === "23505" || e.errno === "23505" || e.sqlState === "23505") return true;

    // لایه ۲ — نام کلاس خطا یا نام constraint
    if (/unique(constraint|violation)/i.test(String(e.name || ""))) return true;
    if (typeof e.constraint === "string" && /unique|_event_order_/i.test(e.constraint)) return true;

    // لایه ۳ — متن پیام (نسخه‌های مختلف ORM/DB)
    const text = `${e.message || ""} ${e.detail || ""}`;
    if (/duplicate key|already exists|unique constraint/i.test(text)) return true;

    // پیمایش خطاهای wrapشده
    if (Array.isArray(e.errors)) {
      for (const nested of e.errors) {
        if (inspect(nested)) return true;
      }
    }
    return inspect(e.cause) || inspect(e.driverError) || inspect(e.originalError);
  };

  return inspect(error);
}
