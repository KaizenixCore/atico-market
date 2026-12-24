/**
 * ATICO-CHAT-D — وضعیت «در حال تایپ» در حافظهٔ سرور.
 *
 * طراحی:
 *  - Map ماژول‌سطح conversationId → { customer_at, operator_at } با
 *    TTL شش‌ثانیه‌ای؛ بدون DB، بدون migration و بدون dependency.
 *  - خواندن/نوشتن فقط با زمان‌سنج داخلی (Date.now)؛ هیچ فیلد حساسی
 *    ذخیره یا بازنمی‌گردد (فقط شناسهٔ گفتگو + مهر زمانی).
 *
 * پایداری در DEV: فرایند سروِ ۹۱۰۰ تک‌پروسه است؛ Map بین درخواست‌ها
 * پایدار می‌ماند. با ری‌استارت child (reload توسعه) خالی می‌شود که
 * برای وضعیت چندثانیه‌ای بی‌اثر است.
 * در production چندپروسه‌ای این الگو کار نمی‌کند → نیازمند store
 * اشتراکی (مثل Redis) است؛ تا آن زمان ادعا نمی‌شود.
 */

/** مدت اعتبار هر نوبت تایپ (میلی‌ثانیه). */
export const TYPING_TTL_MS = 6000

interface TypingEntry {
  customer_at: number
  operator_at: number
}

const typingByConversation = new Map<string, TypingEntry>()

/** سقف رشد Map در حالت DEV؛ فراتر از آن ورودی‌های منقضی جارو می‌شوند. */
const PRUNE_THRESHOLD = 256

function pruneExpired(now: number): void {
  for (const [id, entry] of typingByConversation) {
    if (
      now - entry.customer_at >= TYPING_TTL_MS &&
      now - entry.operator_at >= TYPING_TTL_MS
    ) {
      typingByConversation.delete(id)
    }
  }
}

/** ثبت تایپ مشتری (از route store). `now` فقط برای تست واحد است. */
export function markCustomerTyping(
  conversationId: string,
  now: number = Date.now()
): void {
  let entry = typingByConversation.get(conversationId)
  if (!entry) {
    entry = { customer_at: 0, operator_at: 0 }
    typingByConversation.set(conversationId, entry)
  }
  entry.customer_at = now
  if (typingByConversation.size > PRUNE_THRESHOLD) pruneExpired(now)
}

/** ثبت تایپ اپراتور (از route ادمین). `now` فقط برای تست واحد است. */
export function markOperatorTyping(
  conversationId: string,
  now: number = Date.now()
): void {
  let entry = typingByConversation.get(conversationId)
  if (!entry) {
    entry = { customer_at: 0, operator_at: 0 }
    typingByConversation.set(conversationId, entry)
  }
  entry.operator_at = now
  if (typingByConversation.size > PRUNE_THRESHOLD) pruneExpired(now)
}

/**
 * آیا مشتریِ همین گفتگو داخل TTL تایپ می‌کند؟
 * برای پاسخ poll پنل ادمین (typing_customer).
 */
export function isCustomerTyping(
  conversationId: string,
  now: number = Date.now()
): boolean {
  const entry = typingByConversation.get(conversationId)
  if (!entry) return false
  return now - entry.customer_at < TYPING_TTL_MS
}

/**
 * آیا اپراتورِ همین گفتگو داخل TTL تایپ می‌کند؟
 * برای پاسخ poll ویجت (peer_typing).
 */
export function isOperatorTyping(
  conversationId: string,
  now: number = Date.now()
): boolean {
  const entry = typingByConversation.get(conversationId)
  if (!entry) return false
  return now - entry.operator_at < TYPING_TTL_MS
}
