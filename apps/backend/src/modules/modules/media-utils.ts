/**
 * F13.2 PHASE C — resolveMediaUrls
 *
 * نرمال‌سازی + در دسترس‌بودن تصاویر محصول برای ارسال تلگرام.
 *   گام ۱ normalize: localhost/127.0.0.1 → MEDIA_PUBLIC_BASE، مسیر نسبی → base+path، https عمومی → untouched
 *   گام ۲ reachability: HEAD با timeout 5s؛ شرط قبولی status=200 + content-type image/* + length<=9MB
 *   گام ۳ طبقه‌بندی: publicUrls[] (https عمومی معتبر) | bufferable[] (فقط از سمت سرور قابل دانلود)
 *                   | rejected[] (با دلیل)
 * نتیجهٔ HEAD ۱۰ دقیقه در حافظه cache می‌شود.
 */
import { TELEGRAM_MAX_FILE_BYTES } from "./telegram-constants";
import { getMediaPublicBase } from "../../lib/public-urls";

// Re-export so consumers of media-utils (and only media-utils) can resolve the
// configured public media origin from the single source of truth.
export { getMediaPublicBase };

const CACHE_TTL_MS = 10 * 60 * 1000;
const HEAD_TIMEOUT_MS = 5000;
const ALLOWED_IMG_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/jpg"]);

const headCache = new Map<string, { ok: boolean; contentType?: string; length?: number; at: number }>();

export interface MediaClassified {
  publicUrls: string[]; // https عمومی + HEAD موفق
  bufferable: { url: string; normalized: string }[]; // از سرور قابل دانلود (بعد از normalize)
  rejected: { url: string; reason: string }[];
}

/** نرمال‌سازی idempotent آدرس تصویر به MEDIA_PUBLIC_BASE.
 *  Single Source of Truth — بدون مسیر موازی.
 *
 *  ورودی‌ها → خروجی یکسان (همگی absolute روی دامنهٔ عمومی):
 *   raw-filename             → {base}/static/<name>
 *   /static/<x>              → {base}/static/<x>
 *   http://localhost:9000/static/<x> → {base}/static/<x>
 *   https://{base}/static/<x>        → بدون تغییر (idempotent)
 *   /images/... (استورفرانت) → بدون تغییر (تا hero/تصاویر استورفرانت نشکنند)
 */
export function normalizeImageUrl(raw: string, publicBase: string): string {
  const u = String(raw || "").trim();
  if (!u) return "";
  const base = (publicBase || "").replace(/\/+$/, "");

  // ۱) absolute: localhost/127.0.0.1 و هاست قدیمی api.aticomarket.com → host عوض می‌شود؛
  //     https عمومی دیگر → untouched
  if (/^https?:\/\//i.test(u)) {
    try {
      const parsed = new URL(u);
      const host = parsed.hostname;
      if (host === "localhost" || host === "127.0.0.1" || host === "::1") {
        return `${base}${parsed.pathname}${parsed.search}`;
      }
      // Legacy uploads saved as https://api.aticomarket.com/static/... fail TLS on
      // single-domain installs. Move them to the configured media origin.
      if (base && host === "api.aticomarket.com" && parsed.pathname.startsWith("/static/")) {
        return `${base}${parsed.pathname}${parsed.search}`;
      }
      return u;
    } catch {
      return u;
    }
  }

  // ۲) مسیر نسبیِ /static → تبدیل به absolute روی دامنهٔ عمومی (idempotent)
  if (u.startsWith("/static")) {
    return `${base}${u}`;
  }

  // ۳) فایل‌نام خام (بدون اسلش) → آپلودها زیر /static هستند
  if (!u.includes("/")) {
    return `${base}/static/${u}`;
  }

  // ۴) سایر مسیرهای نسبی (/images/... از public استورفرانت) → untouched
  return u;
}

/**
 * ز — normalize-on-write برای موجودیت‌های غیر-محتوامی (products/brands/site-settings).
 *
 * همان قانون idempotent `normalizeImageUrl` را روی یک شیء «بدنهٔ درخواست» اعمال
 * می‌کند تا هیچ‌وقت URL لوکال‌هاست/نسبی در DB ذخیره نشود.
 *
 * - `mediaKeys`: نام فیلدهای مستقیم رشته‌ای (مثل thumbnail / logo_url)
 * - `arrayMediaKeys`: نام فیلدهای آرایه‌ای که هر عضو یا string است یا
 *   `{ url: string }` (مثل images محصولات)
 * - تغییر در محل (mutates همان شیء) و غیرمخرب: مقدار‌هایی که رشته نیستند دست
 *   نمی‌خورند. idempotent است؛ اجرای دوباره خروجی‌ای را که قبلاً نرمال شده
 *   دوباره وصل نمی‌کند.
 */
export function normalizeOnWrite<T extends Record<string, any>>(
  body: T,
  opts: { mediaKeys?: string[]; arrayMediaKeys?: string[]; publicBase?: string } = {}
): T {
  const base = (opts.publicBase || getMediaPublicBase()).replace(/\/+$/, "")
  const b = body as Record<string, any>

  for (const key of opts.mediaKeys || []) {
    const v = b[key]
    if (typeof v === "string" && v.trim()) {
      b[key] = normalizeImageUrl(v, base)
    }
  }

  for (const key of opts.arrayMediaKeys || []) {
    const arr = b[key]
    if (!Array.isArray(arr)) continue
    b[key] = arr.map((item: unknown): unknown => {
      if (typeof item === "string") return normalizeImageUrl(item, base)
      if (item && typeof item === "object" && typeof (item as any).url === "string") {
        return { ...(item as Record<string, unknown>), url: normalizeImageUrl((item as any).url, base) }
      }
      return item
    })
  }

  return body
}

async function headOk(url: string): Promise<{ ok: boolean; contentType?: string; length?: number }> {
  const cached = headCache.get(url);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return { ok: cached.ok, contentType: cached.contentType, length: cached.length };
  }
  let ok = false;
  let contentType: string | undefined;
  let length: number | undefined;
  try {
    const res = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(HEAD_TIMEOUT_MS) });
    contentType = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    const cl = res.headers.get("content-length");
    length = cl ? Number(cl) : undefined;
    ok = res.status === 200 && contentType.startsWith("image/") && (length === undefined || length <= TELEGRAM_MAX_FILE_BYTES);
  } catch {
    ok = false;
  }
  headCache.set(url, { ok, contentType, length, at: Date.now() });
  return { ok, contentType, length };
}

/**
 * طبقه‌بندی آدرس‌های تصویر.
 * opts.publicBase: جایگزین host برای localhost/نسبی
 * opts.requireCheck: اگر false، فقط normalize می‌کند (برای preview سریع). پیش‌فرض true (publish).
 */
export async function resolveMediaUrls(
  urls: string[],
  opts: { publicBase?: string; requireCheck?: boolean } = {}
): Promise<MediaClassified> {
  const publicBase = (opts.publicBase || getMediaPublicBase()).replace(/\/+$/, "");
  const requireCheck = opts.requireCheck !== false;

  const out: MediaClassified = { publicUrls: [], bufferable: [], rejected: [] };

  for (const raw of urls.slice(0, 10)) {
    if (!raw) continue;
    const normalized = normalizeImageUrl(raw, publicBase);
    if (!normalized) {
      out.rejected.push({ url: raw, reason: "آدرس خالی" });
      continue;
    }

    let isPublic = /^https:\/\//i.test(normalized) && !/localhost|127\.0\.0\.1/i.test(normalized);
    if (!isPublic) {
      // غیر-https یا localhost => bufferable (از سرور دانلود می‌کنیم)
      out.bufferable.push({ url: raw, normalized });
      continue;
    }

    if (!requireCheck) {
      out.publicUrls.push(normalized);
      continue;
    }

    const h = await headOk(normalized);
    if (h.ok) {
      out.publicUrls.push(normalized);
    } else {
      out.rejected.push({ url: raw, reason: `HEAD ناموفق (${h.contentType || "?"} / ${h.length ?? "?"})` });
    }
  }
  return out;
}

/** دانلود فایل (برای bufferable) به‌صورت ArrayBuffer با سقف سایز */
export async function downloadToBuffer(url: string, maxBytes = TELEGRAM_MAX_FILE_BYTES): Promise<Buffer> {
  const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`دانلود تصویر ناموفق (HTTP ${res.status})`);
  const arr = await res.arrayBuffer();
  if (arr.byteLength > maxBytes) throw new Error(`تصویر بیش از حد مجاز (${arr.byteLength} > ${maxBytes})`);
  return Buffer.from(arr);
}

/** ساخت رسانهٔ آلبوم از bufferها برای sendMediaGroup با attach:// */
export function mediaGroupFromBuffers(
  buffers: { data: Buffer; filename: string }[],
  caption?: string,
  parseMode?: string
): { media: any[]; form: FormData } {
  const form = new FormData();
  const media: any[] = buffers.map((b, i) => {
    const ref = `file${i}`;
    form.append(ref, new Blob([new Uint8Array(b.data)]), b.filename);
    return { type: "photo" as const, media: `attach://${ref}` };
  });
  if (caption) {
    media[0] = { ...media[0], caption, parse_mode: parseMode || "HTML" };
  }
  return { media, form };
}
