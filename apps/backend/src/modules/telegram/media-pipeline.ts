/**
 * F13.2 PHASE 2 — خط لولهٔ رسانه.
 *
 * P2.1 normalize: URL نسبی -> MEDUSA_BACKEND_URL؛ localhost/127.0.0.1/0.0.0.0 => internal=true
 * P2.2 استراتژی آپلود:
 *   - internal    => بک‌اند خودش فایل را fetch می‌کند و multipart attach://fileN می‌فرستد (اجباری)
 *   - external    => اول با URL امتحان؛ روی خطای EXTERNAL_URL_INVALID/WEBPAGE_CURL_FAILED
 *                    خودکار به multipart (بازخوانی از سرور) برمی‌گردد.
 * P2.3 سقف‌ها: max_items (≤۱۰)، هر فایل ≤10MB، فرمت jpg/jpeg/png/webp.
 */
import { TELEGRAM_MEDIA_GROUP_MAX, TELEGRAM_MAX_FILE_BYTES } from "../../modules/modules/telegram-constants";

const ALLOWED_IMG = /\.(jpe?g|png|webp)$/i;
const MAX_ITEMS_DEFAULT = TELEGRAM_MEDIA_GROUP_MAX;

export interface MediaItem {
  url: string; // URL نرمال‌شده
  internal: boolean;
}

export interface ResolveMediaResult {
  items: MediaItem[]; // قابل‌ارسال (با URL یا buffer)
  warnings: string[];
  internalCount: number;
  externalCount: number;
  rejected: { url: string; reason: string }[];
}

/** normalize URL تصویر */
export function normalizeImageUrl(raw: string, backendBase?: string): { url: string; internal: boolean } {
  const input = String(raw || "").trim();
  const base = (backendBase || process.env.MEDUSA_BACKEND_URL || process.env.STOREFRONT_URL || "").replace(/\/+$/, "");
  if (!input) return { url: "", internal: false };

  let url = input;
  // مسیر نسبی
  if (input.startsWith("/")) {
    url = base ? `${base}${input}` : input;
  }
  let internal = false;
  try {
    const parsed = new URL(url);
    internal = ["localhost", "127.0.0.1", "0.0.0.0", "::1"].includes(parsed.hostname);
  } catch {
    internal = false;
  }
  return { url, internal };
}

/** فیلتر + سقف (P2.3)؛ فرمت نامعتبر/نامربوط حذف + warning */
export function classifyMedia(
  rawUrls: string[],
  opts: { maxItems?: number; backendBase?: string } = {}
): ResolveMediaResult {
  const maxItems = Math.min(opts.maxItems || MAX_ITEMS_DEFAULT, TELEGRAM_MEDIA_GROUP_MAX);
  const warnings: string[] = [];
  const rejected: { url: string; reason: string }[] = [];
  const items: MediaItem[] = [];

  for (const raw of rawUrls) {
    if (items.length >= maxItems) break;
    if (!raw || !raw.trim()) continue;
    const { url, internal } = normalizeImageUrl(raw, opts.backendBase);
    if (!url) { rejected.push({ url: raw, reason: "آدرس خالی" }); continue; }
    if (!ALLOWED_IMG.test(url.split("?")[0])) {
      rejected.push({ url: raw, reason: "فرمت تصویر مجاز نیست (jpg/png/webp)" });
      continue;
    }
    items.push({ url, internal });
  }

  const internalCount = items.filter((i) => i.internal).length;
  const externalCount = items.length - internalCount;
  if (internalCount > 0) {
    warnings.push(`${internalCount} تصویر داخلی (localhost) — از طریق multipart ارسال می‌شود`);
  }
  return { items, warnings, internalCount, externalCount, rejected };
}

/** خواندن باینری از سمت سرور (برای internal) + سقف حجم */
export async function fetchImageBuffer(url: string): Promise<Buffer> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const ab = await res.arrayBuffer();
    if (ab.byteLength > TELEGRAM_MAX_FILE_BYTES) {
      throw new Error(`فایل بزرگ‌تر از ۱۰MB است (${Math.round(ab.byteLength / 1024)}KB)`);
    }
    return Buffer.from(ab);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * ساخت FormData + media array برای sendMediaGroup با attach://fileN.
 * caption (اختیاری، ≤1024) روی media[0].
 */
export function buildMediaGroupForm(
  prepared: { data: Buffer; filename: string }[],
  extra: Record<string, unknown> = {},
  caption?: string,
  parseMode?: string
): { form: FormData; media: any[] } {
  const form = new FormData();
  const media: any[] = prepared.map((p, i) => {
    const ref = `file${i}`;
    form.append(ref, new Blob([new Uint8Array(p.data)]), p.filename);
    return { type: "photo" as const, media: `attach://${ref}` };
  });
  if (caption) {
    media[0] = { ...media[0], caption: String(caption).slice(0, 1024), parse_mode: parseMode || "HTML" };
  }
  // پارامترهای اضافه (chat_id, ...)
  for (const [k, v] of Object.entries(extra)) {
    form.append(k, String(v));
  }
  return { form, media };
}