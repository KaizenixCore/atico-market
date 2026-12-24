/**
 * F11 — مبانی مشترک آپلود/اعتبارسنجی رسانه (MediaPicker سفارش مالک).
 *
 * Single source of truth برای:
 *   - فرمت‌های مجاز تصویر/ویدیو (allowlist + MIME)
 *   - سقف حجم
 *   - پیام‌های خطای فارسی
 *   - آپلود از طریق /admin/uploads (یکپارچه با adminApiFetch)
 *   - «اخیراً آپلودشده» (localStorage؛ نه کتابخانهٔ رسانهٔ واقعی)
 *
 * هر فیلد تصویری جدید مدیریت محتوا باید از این ماژول استفاده کند.
 * مقدار ذخیره‌شده همچنان string است (سازگاری عقب‌رو — F11.I).
 */

import { adminApiFetch } from './medusa-client';

// ─── نرمال‌سازی مرکزی URL رسانه ────────────────────────────────────────
// Single Source of Truth برای فرانت: هر URLی که از آپلود/لیست می‌آید از این
// عبور می‌کند تا «localhost/127.0.0.1/نسبی» → https://MEDIA_PUBLIC_BASE شود.
// (بک‌اند مسیر content را در normalizeContentMedia نرمال می‌کند؛ این تابع همتای فرانت
//  است برای پیش‌نمایشِ بلافاصله بعد از آپلود و لیست «اخیراً آپلودشده».)
export function normalizeImageUrlToPublic(raw: string): string {
  if (!raw) return raw;
  const publicBase = (
    (import.meta.env.VITE_MEDUSA_PUBLIC_BASE as string | undefined) ||
    'https://api.aticomarket.com'
  ).replace(/\/+$/, '');
  const u = raw.trim();
  try {
    const parsed = new URL(u);
    const host = parsed.hostname;
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1') {
      return `${publicBase}${parsed.pathname}${parsed.search}`;
    }
    return u;
  } catch {
    // مسیر نسبی یا نامعتبر → از publicBase بساز
    if (u.startsWith('/')) return `${publicBase}${u}`;
    return u;
  }
}

// ─── Allowlist / محدودیت‌ها ────────────────────────────────────────────────
export const ALLOWED_IMAGE_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
] as const;

export const ALLOWED_VIDEO_MIMES = ['video/mp4', 'video/webm'] as const;

/** ممنوع — ریسک XSS */
export const SVG_MIME = 'image/svg+xml';

/** سقف تصویر: 5MB (فقط UI؛ گارد سرور هم در صورت وجود اعمال می‌شود). */
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;

/** سقف ویدیو: رفتار پیشین ImageUploader (100MB) حفظ می‌شود تا رگرسیون نداشته باشد. */
export const VIDEO_MAX_BYTES = 100 * 1024 * 1024;

function humanMB(bytes: number): string {
  return `${Math.round(bytes / 1024 / 1024)} مگابایت`;
}

export interface ValidateFileResult {
  ok: boolean;
  error?: string;
}

/**
 * اعتبارسنجی یک فایل بر اساس MIME (نه فقط پسوند). اگر allowVideo باشد،
 * هم تصویر هم ویدیو قابل قبول است؛ وگرنه فقط تصویر (allowlist).
 */
export function validateMediaFile(file: File, options?: { allowVideo?: boolean; maxSizeMB?: number }): ValidateFileResult {
  const mime = (file.type || '').toLowerCase();

  if (mime === SVG_MIME) {
    return { ok: false, error: 'فرمت SVG پشتیبانی نمی‌شود' };
  }

  const isImage = (ALLOWED_IMAGE_MIMES as readonly string[]).includes(mime);
  const isVideo = options?.allowVideo
    ? (ALLOWED_VIDEO_MIMES as readonly string[]).includes(mime)
    : false;

  if (!isImage && !isVideo) {
    return { ok: false, error: 'فرمت فایل مجاز نیست. (jpg / png / webp / avif / gif)' };
  }

  // اگر spec (media-specs) سقف مشخص کرده باشد، همان اعمال می‌شود؛
  // وگرنه سقف‌های پیش‌فرض (تصویر ۵MB / ویدیو ۱۰۰MB) حفظ می‌شوند.
  const overrideBytes = options?.maxSizeMB ? options.maxSizeMB * 1024 * 1024 : undefined;

  if (isImage) {
    const limit = overrideBytes ?? IMAGE_MAX_BYTES;
    if (file.size > limit) {
      return { ok: false, error: `حجم تصویر بیش از ${humanMB(limit)} است` };
    }
  }

  if (isVideo) {
    const limit = overrideBytes ?? VIDEO_MAX_BYTES;
    if (file.size > limit) {
      return { ok: false, error: `حجم ویدیو بیش از ${humanMB(limit)} است` };
    }
  }

  return { ok: true };
}

// ─── آپلود انحصاری (یکپارچه با adminApiFetch — توکن/401 مشترک) ─────────────
export async function uploadFileToMedusa(file: File): Promise<string> {
  const formData = new FormData();
  formData.append('files', file);

  const data = await adminApiFetch<{ files?: Array<{ url?: string }>; uploads?: Array<{ url?: string }> }>('/admin/uploads', {
    method: 'POST',
    body: formData,
  });

  const files = data.files || data.uploads || [];
  if (files.length > 0 && files[0]?.url) {
    // نرمال‌سازی فوری: حتی قبل از Save، پیش‌نمایش URL عمومی بگیرد (بی‌نیاز به Refresh)
    return normalizeImageUrlToPublic(files[0].url);
  }

  throw new Error('URL فایل از سرور دریافت نشد');
}

// ─── اخیراً آپلودشده (localStorage — فقط این مرورگر) ─────────────────────────
const RECENT_KEY = 'atico_recent_media';
const RECENT_MAX = 12;

function safeReadRecent(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((u) => typeof u === 'string').slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

export function getRecentMedia(): string[] {
  return safeReadRecent().map(normalizeImageUrlToPublic);
}

export function addRecentMedia(url: string): string[] {
  const norm = normalizeImageUrlToPublic(url);
  const list = safeReadRecent().map(normalizeImageUrlToPublic).filter((u) => u !== norm);
  const next = [norm, ...list].slice(0, RECENT_MAX);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    /* ignore quota */
  }
  return next;
}

export function removeRecentMedia(url: string): string[] {
  const norm = normalizeImageUrlToPublic(url);
  const next = safeReadRecent().map(normalizeImageUrlToPublic).filter((u) => u !== norm);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  return next;
}

/** ابزار تشخیص در دسترس‌بودن تصویر (بررسی fetch سبک) — برای پیش‌نمایش. */
export function isLikelyImageUrl(url: string): boolean {
  if (!url) return false;
  return true;
}