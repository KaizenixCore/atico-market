/**
 * S6-P1 — «حضور» اپراتور (operator online) در حافظهٔ سرور.
 *
 * طراحی (الگوی lib/chat/typing.ts):
 *  - یک مهر زمانی سراسری «آخرین دیده‌شدن اپراتور» که با هر GET از
 *    پنل ادمین (/admin/chat/conversations — که پنل هر ۴ ثانیه poll می‌کند)
 *    تازه می‌شود؛ ویجت از همان poll فعلی خودش `operator_online` می‌خواند.
 *  - بدون DB، بدون migration و بدون dependency؛ خواندن/نوشتن با Date.now.
 *
 * محدودیت‌های صادقانه:
 *  - DEV: پروسهٔ تکی ۹۰۰/۹۱۰۰ ⇐ وضعیت بین درخواست‌ها پایدار است؛ با
 *    ری‌استارت، مقدار ریست می‌شود (تا اولین poll ادمین false — بی‌خطر).
 *  - production چندپروسه‌ای: هر پروسه timestamp خودش را دارد و پاسخ
 *    «آفلاینِ دروغین» ممکن است؛ این ادعا تا وجود store اشتراکی (مثل Redis)
 *    پذیرفته نمی‌شود — عین محدودیت مستندشدهٔ typing.ts.
 */

/** مدت اعتبار حضور اپراتور (ms) — 3× فاصلهٔ poll پنل (4s) برای تحمل ۲ poll از‌دست‌رفته. */
export const OPERATOR_ONLINE_TTL_MS = 12_000

/** مهر زمانی آخرین poll ادمین؛ 0 یعنی هنوز هیچ اپراتوری دیده نشده است. */
let lastOperatorSeenAt = 0

/** ثبت «اپراتور پنل را poll می‌کند» — از route ادمین، بدون تغییر در پاسخ او. */
export function markOperatorSeen(now: number = Date.now()): void {
  lastOperatorSeenAt = now
}

/**
 * آیا اپراتور «الان» آنلاین است؟
 * برای پاسخ poll ویجت (فیلد افزودنی operator_online — بدون تغییر رفتار poll).
 */
export function isOperatorOnline(now: number = Date.now()): boolean {
  if (lastOperatorSeenAt === 0) return false
  return now - lastOperatorSeenAt < OPERATOR_ONLINE_TTL_MS
}
