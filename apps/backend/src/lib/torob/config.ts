/**
 * G63-TOROB-1 — تنظیمات ماژول ترب + تبدیل واحد قیمت.
 *
 * واحد قیمت در DB: ریال (currency irr ، decimal_digits=0) — نمایش استورفرانت
 * قیمت را ÷۱۰ و به «تومان» نشان می‌دهد (شواهد: product-pricing/helpers.ts ،
 * fix-product-prices-rial.ts ، zarinpal lib ×۱۰). مستندات ترب صراحتاً خروجی
 * «Toman» می‌خواهد → price_unit پیش‌فرض "rial" یعنی خروجی = Math.round(amount / 10).
 */
export const TOROB_MODULE_KEY = "torob"

export const TOROB_DEFAULT_API_HOSTNAME = "api.aticomarket.com"
export const TOROB_DEFAULT_STOREFRONT_URL = "https://aticomarket.com"
export const TOROB_DEFAULT_PRODUCT_PATH = "/ir/products/"
export const TOROB_PAGE_SIZE = 100

export const TOROB_SELLER_TRUNCATE = 200

export type TorobPriceUnit = "rial" | "toman"

export interface TorobConfig {
  price_unit: TorobPriceUnit
  api_hostname: string
  storefront_url: string
  product_path_prefix: string
  seller_name: string | null
  seller_city: string | null
}

export function normalizeTorobConfig(
  raw: Record<string, unknown> | null | undefined
): TorobConfig {
  const src = raw && typeof raw === "object" ? raw : {}
  const str = (v: unknown, fallback: string): string =>
    typeof v === "string" && v.trim() ? v.trim() : fallback
  const nullableStr = (v: unknown): string | null =>
    typeof v === "string" && v.trim() ? v.trim() : null

  const envStorefront = (process.env.STOREFRONT_URL || "").trim()
  return {
    price_unit: src.price_unit === "toman" ? "toman" : "rial",
    api_hostname: str(src.api_hostname, TOROB_DEFAULT_API_HOSTNAME),
    storefront_url: str(
      src.storefront_url,
      envStorefront || TOROB_DEFAULT_STOREFRONT_URL
    ).replace(/\/+$/, ""),
    product_path_prefix: str(src.product_path_prefix, TOROB_DEFAULT_PRODUCT_PATH),
    seller_name: nullableStr(src.seller_name),
    seller_city: nullableStr(src.seller_city),
  }
}

/**
 * تبدیل amount (integer) به تومان طبق واحد پیکربندی.
 *  - "rial":  DB ریال است → Math.round(amount / 10)
 *  - "toman": DB تومان است → Math.round(amount)
 * خروجی همیشه عدد صحیح تومان است.
 */
export function toToman(amount: number, unit: TorobPriceUnit): number {
  const value = Number(amount)
  if (!Number.isFinite(value)) return 0
  return unit === "toman" ? Math.round(value) : Math.round(value / 10)
}

// ─── TOROB-FULL مرحله ۱ — JWT قابل تنظیم (env) ────────────────────────────────

export type TorobJwtMode = "off" | "log" | "enforce"

/**
 * کلید عمومی رسمی ترب — فقط fallback وقتی TOROB_PUBLIC_KEY ست نشده (SPKI کامل).
 */
export const TOROB_PUBLIC_KEY_PEM = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAt6Mu4T0pBORY11W+QeM35UsmLO3vsf+6yKpFDEImFk0=
-----END PUBLIC KEY-----`

/** حالت پیش‌فرض اعتبارسنجی: log (رد نکن، فقط لاگ کن). */
export const TOROB_DEFAULT_JWT_MODE: TorobJwtMode = "log"

/**
 * حالت اعتبارسنجی توکن ترب از TOROB_JWT_MODE:
 *  off     → بدون اعتبارسنجی
 *  log     → اعتبارسنجی کن ولی رد نکن؛ فقط نتیجه را لاگ بگیر (پیش‌فرض)
 *  enforce → توکن نامعتبر = 401
 */
export function getTorobJwtMode(): TorobJwtMode {
  const raw = (process.env.TOROB_JWT_MODE || "").trim().toLowerCase()
  return raw === "off" || raw === "enforce" ? raw : "log"
}

/** aud مورد انتظار از TOROB_AUD (پیش‌فرض api.aticomarket.com). */
export function getTorobJwtAud(): string {
  return (process.env.TOROB_AUD || "").trim() || TOROB_DEFAULT_API_HOSTNAME
}

/**
 * PEM کلید عمومی ترب از TOROB_PUBLIC_KEY:
 *  - PEM کامل (SPKI) → همان‌طور که هست
 *  - base64 خام (بدون BEGIN) → در قالب PEM استاندارد قرار می‌گیرد (بدون پیچش DER)
 *  - خالی → ثابت fallback (TOROB_PUBLIC_KEY_PEM)
 */
export function getTorobJwtPublicKey(): string {
  // ابتدا \n لیترال (رشتهٔ "\\n") را به newline واقعی تبدیل کن (env/JSON ممکن است این‌گونه بدهند)
  const raw = (process.env.TOROB_PUBLIC_KEY || "").replace(/\\n/g, "\n").trim()
  if (!raw) return TOROB_PUBLIC_KEY_PEM
  if (raw.includes("BEGIN PUBLIC KEY")) return raw
  return `-----BEGIN PUBLIC KEY-----\n${raw}\n-----END PUBLIC KEY-----`
}