/**
 * Mapping محلی عکس‌های دسته‌بندی.
 *
 * کلید: handle دسته‌بندی (slug)
 * مقدار: مسیر عکس در پوشه public/images/categories/
 *
 * وقتی عکس‌های واقعی دسته‌بندی‌ها (لوازم خانگی) آماده شد،
 * این مپ را پر کنید. عکس‌ها را در public/images/categories/ قرار دهید.
 *
 * مثال:
 *   "washing-machine": "/images/categories/washing-machine.png",
 *   "refrigerator": "/images/categories/refrigerator.png",
 *   "tv": "/images/categories/tv.png",
 */
export const CATEGORY_IMAGES: Record<string, string> = {
  // TODO: بعد از دریافت عکس‌های واقعی دسته‌بندی‌ها، این مپ را پر کنید
}

/**
 * دریافت مسیر عکس محلی برای یک handle.
 * اگر handle در مپ وجود نداشت، null برمی‌گرداند.
 */
export function getCategoryImage(handle: string): string | null {
  return CATEGORY_IMAGES[handle] || null
}