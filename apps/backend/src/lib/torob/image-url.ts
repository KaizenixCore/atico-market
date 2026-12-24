/**
 * G63-TOROB-4-IMG — نرمال‌سازی سخت‌گیرانهٔ آدرس تصویر برای فید ترب.
 *
 * ترب گزارش داده image_links حاوی code point غیرمجاز طبق استاندارد WHATWG
 * هستند (فاصله، فارسی/غیر ASCII، backslash، …). این helper لینک را به یک
 * URL مطلق http(s) کاملاً percent-encoded تبدیل می‌کند و لینک نامعتبر را
 * حذف می‌کند ("" برمی‌گرداند) تا فرستنده جلوی ارسال لینک خراب را بگیرد.
 *
 * مراحل:
 *  ۱) trim + تبدیل \ به /
 *  ۲) relative → absolute روی base
 *  ۳) فقط http/https مجاز است
 *  ۴) هر segment از path: decodeURIComponent امن (try) سپس encodeURIComponent
 *     → idempotent: لینکِ از قبل encode‌شده دوباره encode نمی‌شود
 *  ۵) hash (#…) حذف می‌شود
 *  ۶) اعتبارسنجی نهایی با regex سخت‌گیرانه؛ نامعتبر → ""
 *
 * توجه: این helper فقط برای image_links ترب است؛ به بقیهٔ فیلدها دست نمی‌زند.
 */

/**.scheme و host مجاز برای تصویر (path/query کاملاً percent-encoded) */
const TOROB_URL_RE = /^https?:\/\/[a-z0-9](?:[a-z0-9\-._]*[a-z0-9])?(?::\d+)?(?:\/[a-z0-9\-._~%!$&'()*+,;=@:?]*)*$/i

/**
 * decode امن: اگر رشته percent-encoding معتبر نداشت یا decode شکست خورد،
 * همان رشتهٔ اصلی برگردانده می‌شود (هرگز throw نمی‌کند).
 */
function safeDecode(segment: string): string {
  if (!segment.includes("%")) return segment
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

/**
 * یک segment از path را به شکل percent-encoded canonical برمی‌گرداند.
 * ابتدا decode می‌کند (تا double-encode نشود) سپس encode می‌کند.
 *
 * encodeURIComponent آپوستروف را encode نمی‌کند (RFC 3986 sub-delim)؛ ولی در
 * عمل برخی کلاینت‌ها/پارسرها URL را در محل ' بریده‌اند و سرور ۴۰۴ برگردانده
 * (مشاهده‌شده روی فید واقعی). بنابراین ' همیشه به %27 تبدیل می‌شود تا لینک
 * در هر شرایطی انتقال‌پذیر بماند.
 */
function encodeSegment(segment: string): string {
  return encodeURIComponent(safeDecode(segment)).replace(/'/g, "%27")
}

/**
 * path + query + hash را نرمال می‌کند: hash حذف، هر segment decode+encode.
 * query string (بعد از ?) نیز همین رفتار را دارد.
 */
function normalizePathSearch(pathAndSearch: string): string {
  if (!pathAndSearch) return ""
  const hashIdx = pathAndSearch.indexOf("#")
  const withoutHash = hashIdx >= 0 ? pathAndSearch.slice(0, hashIdx) : pathAndSearch

  const qIdx = withoutHash.indexOf("?")
  const path = qIdx >= 0 ? withoutHash.slice(0, qIdx) : withoutHash
  const search = qIdx >= 0 ? withoutHash.slice(qIdx + 1) : ""

  const pathPart = path
    .split("/")
    .map((seg) => encodeSegment(seg))
    .join("/")

  if (!search) return pathPart
  const searchPart = search
    .split("&")
    .map((kv) => {
      const eq = kv.indexOf("=")
      if (eq < 0) return encodeSegment(kv)
      return `${encodeSegment(kv.slice(0, eq))}=${encodeSegment(kv.slice(eq + 1))}`
    })
    .join("&")
  return `${pathPart}?${searchPart}`
}

/**
 * فقط طرح (scheme) ورودی خام را بررسی می‌کند:
 *  - طرح صریح غیر http/https (javascript:, data:, vbscript:, ftp:, …) → false
 *  - نسبی، بدون طرح یا خالی → true
 *
 * چرا لازم است: normalizeImageUrl() رشتهٔ بی‌طرحِ "javascript:alert(1)" را به
 * "https://{base}/static/javascript:alert(1)" تبدیل می‌کند و طرح خطرناک را
 * پشت یک URL مطلقِ معتبر پنهان می‌کند. بنابراین این بررسی باید قبل از
 * normalizeImageUrl روی ورودی خام انجام شود، نه بعد از آن.
 */
export function isTorobImageSchemeAllowed(raw: unknown): boolean {
  const u = typeof raw === "string" ? raw.trim() : ""
  const schemeMatch = /^([a-z][a-z0-9+.\-]*):/i.exec(u)
  if (!schemeMatch) return true
  const scheme = schemeMatch[1].toLowerCase()
  return scheme === "http" || scheme === "https"
}

/**
 * یک آدرس تصویر خام را به URL مطلقِ کاملاً encode‌شدهٔ ترب تبدیل می‌کند.
 * @returns لینک نرمال‌شده، یا "" در صورت نامعتبر بودن (حذف از لیست).
 */
export function toTorobImageUrl(raw: unknown, base: string): string {
  const u = typeof raw === "string" ? raw.trim() : ""
  if (!u) return ""

  // ۰) scheme‌های خطرناک/غیر http قبل از هر کاری حذف می‌شوند
  //    (javascript:, data:, vbscript:, ftp:, … — چه مطلق چه نسبی)
  if (!isTorobImageSchemeAllowed(u)) return ""

  // ۱) backslash‌های ویندوزی/تبدیل‌شده → اسلش
  const slashed = u.replace(/\\/g, "/")

  const baseClean = (base || "").trim().replace(/\/+$/, "")

  let absolute: string
  if (/^https?:\/\//i.test(slashed)) {
    absolute = slashed
  } else if (baseClean) {
    // ۲) relative → absolute روی base (بدون اسلشِ تکراری)
    absolute = `${baseClean}/${slashed.replace(/^\/+/, "")}`
  } else {
    // بدون base و بدون scheme → نامعتبر
    return ""
  }

  // ۳) فقط http/https مجاز
  if (!/^https?:\/\//i.test(absolute)) return ""

  let parsed
  try {
    parsed = new URL(absolute)
  } catch {
    return ""
  }

  // ۴ + ۵) path/query نرمال + hash حذف
  const pathSearch = normalizePathSearch(`${parsed.pathname}${parsed.search}`)

  const out = `${parsed.protocol}//${parsed.host}${pathSearch}`

  // ۶) اعتبارسنجی نهایی سخت‌گیرانه (هیچ کاراکتر کنترلی/غیرمجاز نباید باقی بماند)
  if (!TOROB_URL_RE.test(out)) return ""
  // کاراکترهای کنترلی و space خام هرگز مجاز نیستند (encodeURIComponent همه را
  // encode می‌کند، ولی این یک گارد نهایی است)
  if (/[\u0000-\u001F\u007F\s]/.test(out)) return ""
  return out
}

/**
 * آرایه‌ای از لینک‌های تصویر را نرال + dedupe (حفظ ترتیب) می‌کند.
 * موارد نامعتبر حذف می‌شوند.
 */
export function toTorobImageLinks(raws: unknown[], base: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of raws || []) {
    const url = toTorobImageUrl(raw, base)
    if (!url || seen.has(url)) continue
    seen.add(url)
    out.push(url)
  }
  return out
}