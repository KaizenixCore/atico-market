/**
 * G63-TOROB-FULL مرحله ۲ — کش درون‌پروسه‌ای فید ترب (in-memory Map + TTL).
 *
 *  - کلید کش از پارامترهای درخواست (mode/sort/page/cursor/ids) + تنظیمات
 *    مؤثر فید (api_hostname/storefront_url/product_path_prefix/price_unit) ساخته می‌شود.
 *  - TTL از TOROB_CACHE_TTL_SECONDS (پیش‌فرض ۶۰ ثانیه)؛ صفر/منفی → کش غیرفعال.
 *  - سقف تعداد کلید از TOROB_CACHE_MAX_KEYS (پیش‌فرض ۲۵۶) برای جلوگیری از رشد حافظه؛
 *    پر شدن → قدیمی‌ترین کلید (LFU-lite بر اساس expiresAt) یک به یک اخراج می‌شود.
 *  - ابطال: global version counter با bumpTorobFeedVersion() که در مسیرهای نوشتن
 *    قیمت/موجودی/محصول صدا زده می‌شود؛ کلیدها نسخهٔ ساخت خود را همراه دارند و
 *    کلیدِ قدیمی در get رد می‌شود.
 *
 * این ماژول فقط دادهٔ فید (لیست محصولات) کش می‌کند؛ هرگز توکن/کلید/قیمت خام
 * در لاگ چاپ نمی‌شود.
 */
import type { BuildFeedResult } from "./feed"
import type { TorobConfig } from "./config"

export interface TorobCacheEntry {
  feed: BuildFeedResult
  builtAt: number
  expiresAt: number
  version: number
}

const store = new Map<string, TorobCacheEntry>()
let globalVersion = 0

/** TTL بر حسب میلی‌ثانیه (پیش‌فرض ۶۰s از TOROB_CACHE_TTL_SECONDS). ≤0 → غیرفعال. */
export function getTorobCacheTtlMs(): number {
  const raw = Number(process.env.TOROB_CACHE_TTL_SECONDS)
  if (!Number.isFinite(raw) || raw <= 0) {
    // env نامعتبر/خالی → پیش‌فرض؛ فقط صریحِ صفر/منفی کش را خاموش می‌کند
    const explicit = process.env.TOROB_CACHE_TTL_SECONDS
    return explicit !== undefined && explicit !== "" ? 0 : 60_000
  }
  return Math.min(Math.floor(raw), 3600) * 1000
}

/** سقف تعداد کلید مجاز (پیش‌فرض ۲۵۶). */
export function getTorobCacheMaxKeys(): number {
  const raw = Number(process.env.TOROB_CACHE_MAX_KEYS)
  if (!Number.isFinite(raw) || raw < 1) return 256
  return Math.min(Math.floor(raw), 10_000)
}

/** نسخهٔ فعلی (برای تست). */
export function getTorobCacheVersion(): number {
  return globalVersion
}

/**
 * ابطال همهٔ کش‌ها — روی تغییر قیمت/موجودی/محصول صدا زده می‌شود.
 * فقط نسخه را bump می‌کند؛ کلیدهای قدیمی در get رد می‌شوند و در اخراج
 * بعدی جمع می‌شوند (هیچ پاک‌سازی همگمان نیست).
 */
export function bumpTorobFeedVersion(): void {
  globalVersion += 1
}

/**
 * کلید کش پایدار: پارامترهای درخواست + تنظیمات مؤثر فید.
 * خروجی deterministic است (همیشه کلید یکسانی برای ورودی یکسان).
 */
export function buildTorobCacheKey(
  params: Record<string, unknown>,
  config: TorobConfig
): string {
  const effective = {
    api_hostname: config.api_hostname,
    storefront_url: config.storefront_url,
    product_path_prefix: config.product_path_prefix,
    price_unit: config.price_unit,
  }
  return JSON.stringify({ p: params, c: effective, v: 1 })
}

function evictIfNeeded(): void {
  const max = getTorobCacheMaxKeys()
  if (store.size < max) return
  // قدیمی‌ترین بر اساس expiresAt را یک به یک اخراج کن (هزینه O(n) فقط در پر شدن)
  let oldestKey: string | null = null
  let oldestExp = Number.POSITIVE_INFINITY
  for (const [key, entry] of store) {
    if (entry.expiresAt < oldestExp) {
      oldestExp = entry.expiresAt
      oldestKey = key
    }
  }
  if (oldestKey) store.delete(oldestKey)
}

/**
 * خواندن از کش؛ null وقتی غیرفعال/منقضی/نسخهٔ قدیمی/ناموجود.
 * کلیدهای منقضی را به‌صورت تنبل پاک می‌کند.
 */
export function getTorobCache(key: string): BuildFeedResult | null {
  const ttl = getTorobCacheTtlMs()
  if (ttl <= 0) return null
  const entry = store.get(key)
  if (!entry) return null
  if (entry.version !== globalVersion || Date.now() > entry.expiresAt) {
    store.delete(key)
    return null
  }
  return entry.feed
}

/** نوشتن در کش (در صورت فعال بودن و وجود کلید). */
export function setTorobCache(key: string, feed: BuildFeedResult): void {
  const ttl = getTorobCacheTtlMs()
  if (ttl <= 0) return
  evictIfNeeded()
  store.set(key, {
    feed,
    builtAt: Date.now(),
    expiresAt: Date.now() + ttl,
    version: globalVersion,
  })
}

/** پاک‌سازی کامل (فقط تست). */
export function clearTorobCache(): void {
  store.clear()
}
