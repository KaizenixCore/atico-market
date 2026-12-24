import { normalizeImageUrl, getMediaPublicBase } from "../modules/media-utils"

/**
 * Normalizer مشترک برای تمام رسانه‌های Content Engine.
 *
 * تنها منبع حقیقت برای تبدیل «آدرس ذخیره‌شده» به «آدرس قابل‌نمایش»:
 *   - http://localhost:9000/...  →  https://MEDIA_PUBLIC_BASE/...
 *   - /relative/...             →  https://MEDIA_PUBLIC_BASE/relative/...
 *   - https عمومی               →  بدون تغییر
 * هر فیلد تصویری (url / mobileUrl / image.url) بازگشتی اسکن می‌شود.
 * دادهٔ ذخیره‌شده دست نمی‌خورد؛ فقط خروجیِ (GET) نرمال می‌شود. (L2)
 */
export function normalizeContentMedia(node: unknown): unknown {
  if (!node || typeof node !== "object") return node
  if (Array.isArray(node)) return node.map((x) => normalizeContentMedia(x))

  const out: Record<string, unknown> = {}
  const base = getMediaPublicBase()

  for (const [k, v] of Object.entries(node)) {
    if ((k === "url" || k === "mobileUrl" || k === "logo" || k === "banner") && typeof v === "string") {
      out[k] = normalizeImageUrl(v, base)
      continue
    }
    out[k] = v !== null && typeof v === "object" ? normalizeContentMedia(v) : v
  }
  return out
}