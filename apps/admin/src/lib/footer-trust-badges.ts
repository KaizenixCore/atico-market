/**
 * G27b — مدل و اعتبارسنجی نمادهای اعتماد فوتر در پنل ادمین.
 *
 * «یک منبع حقیقت»: سانیتایزر HTML از پکیج مشترک @atico/content-core می‌آید
 * (packages/content-core/src/trust-html.ts) — همان تابعی که استورفرانت در SSR
 * استفاده می‌کند. پس پیش‌نمایش پنل دقیقاً همان چیزی است که سایت رندر می‌کند و
 * اعتبارسنجی پنل دقیقاً همان آیتم‌هایی را «قابل‌رندر» می‌داند که استورفرانت
 * می‌پذیرد (pickManagedTrustItems).
 */
import { isSafeUrl, sanitizeTrustHtml } from "@atico/content-core"

export type TrustBadgeType = "image" | "html"
export type TrustBadgeClick = "none" | "url" | "page" | "modal"

export interface TrustBadgeForm {
  id: string
  type: TrustBadgeType
  title: string
  image_url: string
  alt: string
  invert: boolean
  click: TrustBadgeClick
  href: string
  page_handle: string
  modal_image_url: string
  modal_caption: string
  html: string
}

export const TRUST_CLICK_OPTIONS: { value: TrustBadgeClick; label: string }[] = [
  { value: 'none', label: 'بدون کلیک' },
  { value: 'url', label: 'لینک خارجی (تب جدید)' },
  { value: 'page', label: 'صفحه داخلی (همان تب)' },
  { value: 'modal', label: 'باز کردن لایت‌باکس' },
]

/**
 * ابعاد نهایی رندر در سایت — آینهٔ FooterTrustBadges.tsx (`h-10 md:h-12` و
 * سقف عرض `130px/160px`). هر تغییر در CSS باید اینجا هم به‌روز شود تا
 * پیش‌نمایش پنل به مالک دروغ نگوید.
 */
export const TRUST_BADGE_HEIGHT_PX = { mobile: 40, desktop: 48 } as const
export const TRUST_BADGE_MAX_WIDTH_PX = { mobile: 130, desktop: 160 } as const

export function emptyTrustBadge(): TrustBadgeForm {
  return {
    id: `tb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    type: 'image', title: '', image_url: '', alt: '', invert: false,
    click: 'none', href: '', page_handle: '', modal_image_url: '', modal_caption: '', html: '',
  };
}

export function readTrustBadges(raw: unknown): TrustBadgeForm[] {
  const items = raw && typeof raw === 'object' ? (raw as { items?: unknown }).items : null;
  if (!Array.isArray(items)) return [];
  return items
    .filter((x: any) => x && typeof x === 'object')
    .map((x: any) => ({
      id: String(x.id ?? `tb-${Math.random().toString(36).slice(2, 8)}`),
      type: x.type === 'html' ? 'html' : 'image',
      title: String(x.title ?? ''),
      image_url: String(x.image_url ?? ''),
      alt: String(x.alt ?? ''),
      invert: x.invert === true,
      click:
        x.click === 'none' || x.click === 'url' || x.click === 'page' || x.click === 'modal'
          ? x.click
          : 'none',
      href: String(x.href ?? ''),
      page_handle: String(x.page_handle ?? ''),
      modal_image_url: String(x.modal_image_url ?? ''),
      modal_caption: String(x.modal_caption ?? ''),
      html: String(x.html ?? ''),
    }));
}

/** خروجی نهایی سانیتایز (همان تابع استورفرانت) — پایهٔ پیش‌نمایش و اعتبارسنجی. */
export function sanitizedTrustBadgeHtml(raw: string): string {
  return sanitizeTrustHtml(raw)
}

/**
 * آیا این آیتم در سایت رندر می‌شود؟
 * قواعد صددرصد منطبق با pickManagedTrustItems استورفرانت:
 *   - type=html  ⇒ html باید پس از سانیتایز غیرخالی باشد
 *   - type=image ⇒ image_url باید غیرخالی باشد
 * (مشکل کلیک باعث «حذف آیتم» نمی‌شود؛ استورفرانت کلیک را به none تنزل می‌دهد.)
 */
export function isTrustBadgeRenderable(badge: TrustBadgeForm): boolean {
  if (badge.type === 'html') return sanitizedTrustBadgeHtml(badge.html) !== ''
  return badge.image_url.trim() !== ''
}

export interface TrustBadgeIssue {
  /** فیلد مسئول — برای هدف‌گیری پیام در UI */
  field: 'html' | 'image_url' | 'href' | 'page_handle' | 'title'
  message: string
  /** true = آیتم در سایت رندر نمی‌شود (بلاک‌کننده) */
  blocking: boolean
}

/**
 * اعتبارسنجی شرطی بر اساس نوع/کلیک — پیام‌ها فقط برای فیلدهای مربوطه.
 * blocking=false یعنی سایت آیتم را نشان می‌دهد ولی رفتار ناقص/کیفیت پایین است.
 */
export function trustBadgeIssues(badge: TrustBadgeForm): TrustBadgeIssue[] {
  const issues: TrustBadgeIssue[] = []

  if (badge.type === 'html') {
    const sanitized = sanitizedTrustBadgeHtml(badge.html)
    if (!badge.html.trim()) {
      issues.push({
        field: 'html',
        message: 'کد HTML خالی است — این آیتم در سایت رندر نمی‌شود.',
        blocking: true,
      })
    } else if (!sanitized) {
      issues.push({
        field: 'html',
        message:
          'این کد پس از پاک‌سازی خالی می‌شود (هیچ تگ/تصویر مجازی باقی نمی‌ماند) — در سایت رندر نمی‌شود.',
        blocking: true,
      })
    }
  } else if (!badge.image_url.trim()) {
    issues.push({
      field: 'image_url',
      message: 'برای نوع «تصویر» انتخاب تصویر الزامی است — در سایت رندر نمی‌شود.',
      blocking: true,
    })
  }

  if (badge.click === 'url') {
    const href = badge.href.trim()
    if (!href) {
      issues.push({
        field: 'href',
        message: 'آدرس خارجی خالی است — سایت کلیک را غیرفعال می‌کند (نماد بدون لینک).',
        blocking: false,
      })
    } else if (!isSafeUrl(href)) {
      issues.push({
        field: 'href',
        message: 'آدرس باید با https:// یا / شروع شود؛ در غیر این صورت هنگام رندر حذف می‌شود.',
        blocking: false,
      })
    }
  }

  if (badge.click === 'page' && !badge.page_handle.trim()) {
    issues.push({
      field: 'page_handle',
      message: 'آدرس صفحه داخلی خالی است — سایت کلیک را غیرفعال می‌کند.',
      blocking: false,
    })
  }

  if (!badge.title.trim() && !(badge.type === 'image' && badge.alt.trim())) {
    issues.push({
      field: 'title',
      message: 'برای دسترس‌پذیری (alt تصویر) عنوان یا متن جایگزین را پر کنید.',
      blocking: false,
    })
  }

  return issues
}

/** فقط مسائل بلاک‌کننده — همان چیزی که استورفرانت آیتم را برایش دور می‌ریزد. */
export function blockingTrustBadgeIssues(badge: TrustBadgeForm): TrustBadgeIssue[] {
  return trustBadgeIssues(badge).filter((i) => i.blocking)
}
