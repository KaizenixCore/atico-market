// ─── آدرس استورفرانت (فروشگاه) ─────────────────────────────────────────
// در production از متغیر محیطی VITE_STOREFRONT_URL استفاده می‌شود.
// اگر env تنظیم نشده بود به دامنهٔ اصلی فروشگاه fallback می‌شود (نه localhost
// و نه window.location.origin که پنل است و 404 می‌دهد).
const FALLBACK = 'https://aticomarket.com'

export function getStorefrontUrl(): string {
  const raw = import.meta.env.VITE_STOREFRONT_URL || FALLBACK
  return String(raw).replace(/\/+$/, '') // حذف اسلش انتهایی
}

// مسیر محصول را متمرکز نگه می‌داریم تا اگر locale (مثلاً /ir) تغییر کرد
// فقط یک جا اصلاح شود.
export function getProductUrl(handle: string): string {
  return `${getStorefrontUrl()}/ir/products/${handle}`
}

// مسیر یک برگهٔ CMS در استورفرانت — همان شکل کش-آل فاز ۳
// ([countryCode]/(page)/[...slug]) با کشور پیش‌فرض ir، مثل getProductUrl.
export function getPageUrl(slug: string): string {
  return `${getStorefrontUrl()}/ir/${encodeURIComponent(slug)}`
}

// G48 — مسیر یک پست وبلاگ در استورفرانت (/ir/blog/<slug>).
// جدا از getPageUrl نگه داشته شده تا روتِ اختصاصی وبلاگ مستقل از کش-آل برگه‌ها
// باقی بماند (و اگر روزی locale تغییر کرد فقط همین یک جا اصلاح شود).
export function getBlogPostUrl(slug: string): string {
  return `${getStorefrontUrl()}/ir/blog/${encodeURIComponent(slug)}`
}

// G48 — مسیر آرشیو وبلاگ (/ir/blog) برای دکمهٔ «مشاهده همه» و پیش‌نمایش.
export function getBlogArchiveUrl(): string {
  return `${getStorefrontUrl()}/ir/blog`
}

// G48 — لینک پیش‌نمایش پیش‌نویس: مسیر امضای استورفرانت یک توکن ۵ دقیقه‌ای
// می‌سازد و به /ir/blog/<slug>?preview=1 ریدایرکت می‌کند. پیش‌نویس هرگز از
// Store API عمومی خوانده نمی‌شود (همان مسیر فقط با توکن معتبر قابل مشاهده است).
export function getBlogPreviewUrl(postId: string, slug: string): string {
  const params = new URLSearchParams({ id: postId, slug })
  return `${getStorefrontUrl()}/api/blog/preview?${params.toString()}`
}