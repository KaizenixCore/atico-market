import type { AdminPageBlock } from '@/types/pages';
import { TSX_TEMPLATE } from './tsx-template';
import {
  PRODUCT_DESCRIPTION_ALLOWLIST,
  PRODUCT_WARRANTY_ALLOWLIST,
} from '@atico/content-core';

/**
 * Block palette + Persian labels for the visual page editor.
 *
 * SECURITY: this file contains NO free-form styling surface. Every knob is a
 * closed enum that mirrors `packages/content-core/src/blocks/page-blocks.ts`
 * one-for-one; the storefront maps each value to Tailwind classes IT controls.
 * Raw enum values live only in the JSON we send — the UI shows Persian words.
 */

export type BlockGroup = 'basic' | 'media' | 'section' | 'advanced';

export interface PaletteEntry {
  type: string;
  /** Persian label shown in the palette and on each block card. */
  label: string;
  group: BlockGroup;
  /** Short Persian description for the palette tooltip. */
  hint: string;
  /** A schema-valid starting block body (mirrors the zod defaults). */
  make: () => Record<string, unknown>;
}

export const BLOCK_GROUP_LABELS: Record<BlockGroup, string> = {
  basic: 'پایه',
  media: 'رسانه',
  section: 'بخش‌ها',
  advanced: 'پیشرفته',
};

/**
 * Palette entries. `code_block` is deliberately ABSENT (per instruction it stays
 * in the schema but must not surface in the add-block menu).
 */
export const BLOCK_PALETTE: readonly PaletteEntry[] = [
  // ── basic ────────────────────────────────────────────────────────────────
  {
    type: 'heading',
    label: 'عنوان',
    group: 'basic',
    hint: 'یک تیتر در سه سطح',
    make: () => ({ text: '', level: 2, align: 'start' }),
  },
  {
    type: 'rich_text',
    label: 'متن',
    group: 'basic',
    hint: 'پاراگراف متنی',
    make: () => ({ text: '' }),
  },
  {
    type: 'cta',
    label: 'دکمه / فراخوان',
    group: 'basic',
    hint: 'دکمهٔ اقدام با لینک',
    make: () => ({ label: '', href: '/', variant: 'primary', newTab: false }),
  },
  {
    type: 'quote',
    label: 'نقل‌قول',
    group: 'basic',
    hint: 'جملهٔ نقل‌شده با منبع',
    make: () => ({ style: 'bordered', text: '', attribution: '' }),
  },
  {
    type: 'divider',
    label: 'جداکننده',
    group: 'basic',
    hint: 'خط جداکنندهٔ بین بخش‌ها',
    make: () => ({ style: 'thin', spacing: 'md' }),
  },
  {
    type: 'spacer',
    label: 'فاصله',
    group: 'basic',
    hint: 'فضای خالی عمودی',
    make: () => ({ size: 'md' }),
  },

  // ── media ────────────────────────────────────────────────────────────────
  {
    type: 'image',
    label: 'تصویر',
    group: 'media',
    hint: 'تصویر با متن جایگزین (alt)',
    make: () => ({ url: '', alt: '', caption: '', widthPreset: 'wide', rounded: true }),
  },
  {
    type: 'gallery',
    label: 'گالری',
    group: 'media',
    hint: 'چند تصویر در یک شبکه',
    make: () => ({ items: [], columns: 3, lightbox: false }),
  },
  {
    type: 'video_embed',
    label: 'ویدیو',
    group: 'media',
    hint: 'ویدیوی یوتیوب، ویمیو یا آپارات',
    make: () => ({ host: 'youtube', videoId: '', title: '' }),
  },

  // ── section ──────────────────────────────────────────────────────────────
  {
    type: 'hero',
    label: 'هیرو',
    group: 'section',
    hint: 'سربرگ بزرگ ابتدای برگه',
    make: () => ({ variant: 'center', gradient: 'warm', title: '', subtitle: '' }),
  },
  {
    type: 'feature_cards',
    label: 'کارت‌های ویژگی',
    group: 'section',
    hint: 'کارت‌هایی با آیکون یا تصویر',
    make: () => ({ perRow: 3, items: [] }),
  },
  {
    type: 'accordion',
    label: 'پرسش و پاسخ',
    group: 'section',
    hint: 'بخش تاشو — مناسب سوالات متداول',
    make: () => ({ style: 'bordered', items: [] }),
  },
  {
    type: 'callout',
    label: 'جعبهٔ اطلاع',
    group: 'section',
    hint: 'پیام اطلاعاتی، موفق، هشدار یا خطا',
    make: () => ({ tone: 'info', title: '', text: '', showIcon: true }),
  },
  {
    type: 'stats',
    label: 'آمار و اعداد',
    group: 'section',
    hint: 'ردیفی از اعداد کلیدی',
    make: () => ({ perRow: 4, items: [] }),
  },
  {
    type: 'steps',
    label: 'مراحل',
    group: 'section',
    hint: 'فرایند شماره‌گذاری‌شده',
    make: () => ({ orientation: 'vertical', items: [] }),
  },
  {
    type: 'columns',
    label: 'ستون‌ها',
    group: 'section',
    hint: 'دو یا سه ستون کنار هم',
    make: () => ({ count: 2, items: [] }),
  },
  {
    type: 'table',
    label: 'جدول',
    group: 'section',
    hint: 'جدول ساده با سرستون',
    make: () => ({ headers: [], rows: [], striped: false }),
  },

  // ── advanced ─────────────────────────────────────────────────────────────
  // Re-added per direction (this reverses the earlier removal). It is the ONLY
  // block that carries raw HTML, and the storefront renders it exclusively in a
  // sandboxed iframe (allow-scripts, NO allow-same-origin, NO allow-top-
  // navigation) — see PageBlockRenderer CustomHtmlBlock. The editor warns the
  // author about this.
  {
    type: 'custom_html',
    label: 'HTML سفارشی (ایزوله)',
    group: 'advanced',
    hint: 'کد دلخواه؛ فقط در iframe سندباکس اجرا می‌شود',
    make: () => ({ html: '', height: 320, title: '' }),
  },
  // Gate 3A / G6 (A1) — the React/TSX code block. Authored TSX is compiled ONCE
  // by the backend at save time and rendered as a real component inside the
  // storefront's own React tree (no iframe, no browser-side compilation).
  {
    type: 'react_component',
    label: 'کد React (TSX)',
    group: 'advanced',
    hint: 'کامپوننت واقعی ریاکت — کد در سرور کامپایل و در درخت ریاکت سایت رندر می‌شود',
    make: () => ({ source: TSX_TEMPLATE }),
  },
];

/**
 * G36 — PRODUCT block vocabulary (admin side). The product-only block types live
 * here (they are NOT CMS page types but they ARE in the shared registry schema):
 * `feature_list` and `image_text`. The actual allowlists ship from
 * `@atico/content-core` (`PRODUCT_DESCRIPTION_ALLOWLIST` /
 * `PRODUCT_WARRANTY_ALLOWLIST`) — the palettes below are DERIVED from the
 * existing `BLOCK_PALETTE` + these two entries, never a hand-copied subset, so
 * schema and UI can never drift apart.
 *
 * SECURITY red line (G36): `custom_html` / `react_component` are excluded from
 * both derived palettes by the shared allowlists. There is no code path that can
 * put them into a product field — the admin palette, the backend middleware and
 * the storefront renderer all read the same allowlist.
 */
export const PRODUCT_ONLY_PALETTE_ENTRIES: readonly PaletteEntry[] = [
  {
    type: 'feature_list',
    label: 'لیست ویژگی (آیکون)',
    group: 'section',
    hint: 'آیتم‌های آیکون + متن (گرید ۱–۲ ستون)',
    make: () => ({ perRow: 2, items: [] }),
  },
  {
    type: 'image_text',
    label: 'تصویر + متن',
    group: 'media',
    hint: 'تصویر کنار متن — در موبایل زیر هم می‌چینند',
    make: () => ({ image: null, text: '', reverse: false }),
  },
];

const ALL_CMS_AND_PRODUCT_ENTRIES: readonly PaletteEntry[] = [
  ...BLOCK_PALETTE,
  ...PRODUCT_ONLY_PALETTE_ENTRIES,
];

/** «توضیحات کامل» — the shared page blocks the description allowlist includes. */
export const PRODUCT_DESCRIPTION_PALETTE: readonly PaletteEntry[] =
  ALL_CMS_AND_PRODUCT_ENTRIES.filter((e) =>
    PRODUCT_DESCRIPTION_ALLOWLIST.includes(e.type)
  );

/** «متن گارانتی» — only the small confined subset of the warranty allowlist. */
export const PRODUCT_WARRANTY_PALETTE: readonly PaletteEntry[] =
  ALL_CMS_AND_PRODUCT_ENTRIES.filter((e) =>
    PRODUCT_WARRANTY_ALLOWLIST.includes(e.type)
  );

// ─── Persian labels for the per-type fields ─────────────────────────────────
// Same rule as the shared options: closed enums, Persian wording in the UI,
// logical English values in the stored JSON.

export const HEADING_LEVEL_LABELS: OptionChoice[] = [
  { value: '1', label: 'سطح ۱ (بزرگ)' },
  { value: '2', label: 'سطح ۲' },
  { value: '3', label: 'سطح ۳ (کوچک)' },
];

export const IMAGE_WIDTH_LABELS: OptionChoice[] = [
  { value: 'full', label: 'تمام‌عرض' },
  { value: 'wide', label: 'پهن' },
  { value: 'normal', label: 'معمولی' },
];

export const DIVIDER_STYLE_LABELS: OptionChoice[] = [
  { value: 'thin', label: 'نازک' },
  { value: 'thick', label: 'ضخیم' },
  { value: 'dotted', label: 'نقطه‌چین' },
];

export const DIVIDER_SPACING_LABELS: OptionChoice[] = [
  { value: 'sm', label: 'کم' },
  { value: 'md', label: 'متوسط' },
  { value: 'lg', label: 'زیاد' },
];

export const SPACER_SIZE_LABELS: OptionChoice[] = [
  { value: 'sm', label: 'کم' },
  { value: 'md', label: 'متوسط' },
  { value: 'lg', label: 'زیاد' },
  { value: 'xl', label: 'خیلی زیاد' },
];

export const CTA_VARIANT_LABELS: OptionChoice[] = [
  { value: 'primary', label: 'اصلی' },
  { value: 'secondary', label: 'فرعی' },
];

export const QUOTE_STYLE_LABELS: OptionChoice[] = [
  { value: 'bordered', label: 'کادردار' },
  { value: 'large', label: 'درشت' },
];

export const CALLOUT_TONE_LABELS: OptionChoice[] = [
  { value: 'info', label: 'اطلاع‌رسانی' },
  { value: 'success', label: 'موفقیت' },
  { value: 'warning', label: 'هشدار' },
  { value: 'danger', label: 'خطا' },
];

export const VIDEO_HOST_LABELS: OptionChoice[] = [
  { value: 'youtube', label: 'یوتیوب' },
  { value: 'vimeo', label: 'ویمیو' },
  { value: 'aparat', label: 'آپارات' },
];

export const BOOLEAN_LABELS: OptionChoice[] = [
  { value: 'true', label: 'بله' },
  { value: 'false', label: 'خیر' },
];

/**
 * Turn a pasted video URL into the bare id the schema stores, for the
 * whitelisted hosts only. Anything unrecognised is passed through unchanged and
 * the backend's own validation remains the authority (we never build a URL from
 * user text — the renderer builds iframes from `host` + `videoId` itself).
 */
export function extractVideoId(input: string, host: string): string {
  const v = (input || '').trim();
  if (!v) return '';
  if (host === 'youtube') {
    if (/^[\w-]{11}$/.test(v)) return v;
    const m = v.match(/(?:youtu\.be\/|[?&]v=|embed\/|shorts\/|live\/)([\w-]{11})/);
    if (m) return m[1];
  } else if (host === 'vimeo') {
    if (/^\d+$/.test(v)) return v;
    const m = v.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    if (m) return m[1];
  } else if (host === 'aparat') {
    if (/^[\w-]+$/.test(v)) return v;
    const m = v.match(/aparat\.com\/v\/([\w-]+)/);
    if (m) return m[1];
  }
  return v;
}

/** Types whose content fields the editor can render today (half B coverage). */
export const TYPES_WITH_CONTENT_FIELDS: readonly string[] = [
  'heading', 'rich_text', 'image', 'cta', 'quote', 'callout', 'divider', 'spacer',
  'video_embed',
  // half B2 — structured / repeatable blocks
  'hero', 'gallery', 'feature_cards', 'accordion', 'stats', 'steps', 'columns', 'table',
  // Section 1 — custom_html (sandboxed code block), re-enabled by direction
  'custom_html',
];

// ─── per-type enum labels for the structured blocks (half B2) ───────────────

export const HERO_VARIANT_LABELS: OptionChoice[] = [
  { value: 'center', label: 'وسط‌چین' },
  { value: 'split-image-right', label: 'تصویر سمت راست' },
  { value: 'split-image-left', label: 'تصویر سمت چپ' },
  { value: 'cover', label: 'تصویر پس‌زمینه (تمام‌عرض)' },
];

export const HERO_GRADIENT_LABELS: OptionChoice[] = [
  { value: 'none', label: 'بدون گرادیان' },
  { value: 'warm', label: 'گرم' },
  { value: 'cool', label: 'سرد' },
];

export const GALLERY_COLUMNS_LABELS: OptionChoice[] = [
  { value: '2', label: '۲ ستون' },
  { value: '3', label: '۳ ستون' },
  { value: '4', label: '۴ ستون' },
];

export const PER_ROW_LABELS: OptionChoice[] = [
  { value: '2', label: '۲ در هر ردیف' },
  { value: '3', label: '۳ در هر ردیف' },
  { value: '4', label: '۴ در هر ردیف' },
];

export const ACCORDION_STYLE_LABELS: OptionChoice[] = [
  { value: 'bordered', label: 'کادردار' },
  { value: 'plain', label: 'ساده' },
];

export const STEPS_ORIENTATION_LABELS: OptionChoice[] = [
  { value: 'vertical', label: 'عمودی' },
  { value: 'horizontal', label: 'افقی' },
];

export const COLUMNS_COUNT_LABELS: OptionChoice[] = [
  { value: '2', label: '۲ ستون' },
  { value: '3', label: '۳ ستون' },
];

/**
 * Persian names for the WHITELISTED lucide icons (mirrors LUCIDE_ICON_NAMES in
 * @atico/content-core). The stored value is the English icon name; only the UI
 * shows Persian. An icon name outside this list cannot be stored.
 */
export const ICON_LABELS: Record<string, string> = {
  'truck': 'کامیون (ارسال)',
  'shield-check': 'سپر امنیت',
  'badge-check': 'نشان تأیید',
  'headphones': 'پشتیبانی',
  'refresh-cw': 'بازگشت کالا',
  'credit-card': 'پرداخت',
  'sparkles': 'ویژه',
  'zap': 'سریع',
  'heart': 'محبوب',
  'star': 'ستاره',
  'home': 'خانه',
  'wrench': 'نصب و تعمیر',
  'layers': 'دسته‌بندی',
  'trending-up': 'رشد و پیشرفت',
  'gift': 'هدیه',
  'wallet': 'کیف پول',
  'users': 'کاربران',
  'settings': 'تنظیمات',
  'package': 'بسته‌بندی',
  'shopping-cart': 'سبد خرید',
  'thumbs-up': 'تضمین کیفیت',
  'book-open': 'راهنما',
  'clock': 'ساعت',
  'map-pin': 'موقعیت مکانی',
};

/** Icon choices in the canonical whitelist order, Persian-labelled. */
export const ICON_CHOICES: OptionChoice[] = Object.keys(ICON_LABELS).map((name) => ({
  value: name,
  label: ICON_LABELS[name],
}));

/** Sub-block types allowed inside a `columns` block (closed subset). */
export const COLUMN_ITEM_TYPES: OptionChoice[] = [
  { value: 'heading', label: 'عنوان' },
  { value: 'rich_text', label: 'متن' },
  { value: 'image', label: 'تصویر' },
  { value: 'cta', label: 'دکمه' },
];



export const BLOCK_LABELS: Record<string, string> = Object.fromEntries(
  ALL_CMS_AND_PRODUCT_ENTRIES.map((e) => [e.type, e.label])
);

export const PALETTE_BY_TYPE: Record<string, PaletteEntry> = Object.fromEntries(
  ALL_CMS_AND_PRODUCT_ENTRIES.map((e) => [e.type, e])
);

/** Human label for any block type, including ones with no palette entry. */
export function blockLabel(type: string): string {
  return BLOCK_LABELS[type] || type;
}
// ─── Persian labels for the shared presentation options ─────────────────────
// Stored values stay logical/English (start/end/none/…) — only the UI speaks
// Persian. These maps are the single place that wording lives.

export interface OptionChoice {
  value: string;
  label: string;
}

export const ALIGN_LABELS: OptionChoice[] = [
  { value: 'start', label: 'راست‌چین' },
  { value: 'center', label: 'وسط' },
  { value: 'end', label: 'چپ‌چین' },
];

export const BACKGROUND_LABELS: OptionChoice[] = [
  { value: 'none', label: 'بدون پس‌زمینه' },
  { value: 'subtle', label: 'ملایم' },
  { value: 'brand', label: 'رنگ برند' },
  { value: 'dark', label: 'تیره' },
];

export const PADDING_LABELS: OptionChoice[] = [
  { value: 'none', label: 'بدون فاصله' },
  { value: 'sm', label: 'کم' },
  { value: 'md', label: 'متوسط' },
  { value: 'lg', label: 'زیاد' },
];

export const WIDTH_LABELS: OptionChoice[] = [
  { value: 'narrow', label: 'باریک' },
  { value: 'normal', label: 'معمولی' },
  { value: 'wide', label: 'پهن' },
  { value: 'full', label: 'تمام‌عرض' },
];

export const MOTION_LABELS: OptionChoice[] = [
  { value: 'none', label: 'بدون انیمیشن' },
  { value: 'fade', label: 'محو شدن' },
  { value: 'slide-up', label: 'سُر خوردن از پایین' },
];

export const OPTION_GROUPS: { key: string; title: string; options: OptionChoice[] }[] = [
  { key: 'align', title: 'چینش', options: ALIGN_LABELS },
  { key: 'background', title: 'پس‌زمینه', options: BACKGROUND_LABELS },
  { key: 'padding', title: 'فاصلهٔ داخلی', options: PADDING_LABELS },
  { key: 'width', title: 'عرض', options: WIDTH_LABELS },
  { key: 'motion', title: 'انیمیشن ورود', options: MOTION_LABELS },
];

export const OPTION_DEFAULTS: Record<string, string> = {
  align: 'start',
  background: 'none',
  padding: 'none',
  width: 'normal',
  motion: 'none',
};

/**
 * Required-field problems for a block — the client-side mirror of the backend's
 * strict rules that the schema cannot express as a simple default (the zod
 * `.min(1)` fields). Returns Persian messages; empty when the block is complete.
 * This is what turns a 400 round-trip into instant inline feedback.
 */
export function blockProblems(block: AdminPageBlock): string[] {
  const d = (block.data || {}) as Record<string, unknown>;
  const problems: string[] = [];
  switch (block.type) {
    case 'image':
      if (!String(d.alt || '').trim()) problems.push('متن جایگزین (alt) تصویر الزامی است');
      break;
    case 'gallery': {
      const items = Array.isArray(d.items) ? (d.items as Record<string, unknown>[]) : [];
      if (items.some((it) => !String(it?.url || '').trim())) {
        problems.push('همهٔ تصاویر گالری باید انتخاب شده باشند');
      }
      if (items.some((it) => !String(it?.alt || '').trim())) {
        problems.push('متن جایگزین (alt) همهٔ تصاویر گالری الزامی است');
      }
      break;
    }
    case 'video_embed':
      if (!String(d.videoId || '').trim()) problems.push('شناسهٔ ویدیو الزامی است');
      break;
    case 'custom_html': {
      const height = Number(d.height ?? 320);
      if (!Number.isFinite(height) || height < 80 || height > 1200) {
        problems.push('ارتفاع بلاک باید بین ۸۰ تا ۱۲۰۰ پیکسل باشد');
      }
      break;
    }
    case 'hero': {
      const image =
        d.image && typeof d.image === 'object' ? (d.image as Record<string, unknown>) : null;
      const cta =
        d.cta && typeof d.cta === 'object' ? (d.cta as Record<string, unknown>) : null;
      if (image && !String(image.url || '').trim()) {
        problems.push('تصویر هیرو باید انتخاب شده باشد');
      }
      if (cta && !String(cta.label || '').trim()) {
        problems.push('دکمهٔ هیرو باید متن داشته باشد');
      }
      if (cta && !String(cta.href || '').trim()) {
        problems.push('دکمهٔ هیرو باید نشانی (لینک) داشته باشد');
      }
      break;
    }
    case 'feature_cards': {
      const items = Array.isArray(d.items) ? (d.items as Record<string, unknown>[]) : [];
      if (items.some((it) => {
        const m = it?.media as Record<string, unknown> | undefined;
        return m && m.kind === 'image' && !String(m.url || '').trim();
      })) {
        problems.push('تصاویر کارت‌ها باید انتخاب شده باشند');
      }
      if (items.some((it) => {
        const m = it?.media as Record<string, unknown> | undefined;
        return m && m.kind === 'image' && !String(m.alt || '').trim();
      })) {
        problems.push('متن جایگزین (alt) تصاویر کارت‌ها الزامی است');
      }
      break;
    }
    default:
      break;
  }
  return problems;
}

/** All problems across the document, keyed by block id. */
export function collectBlockProblems(blocks: AdminPageBlock[]): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const b of blocks) {
    const p = blockProblems(b);
    if (p.length) out[b.id] = p;
  }
  return out;
}

/** One-line summary shown on a collapsed block card. */
export function blockSummary(block: AdminPageBlock): string {
  const d = (block.data || {}) as Record<string, unknown>;
  const one = (v: unknown) => {
    const s = String(v ?? '').replace(/\s+/g, ' ').trim();
    return s.length > 60 ? s.slice(0, 60) + '…' : s;
  };
  const arrLen = (v: unknown) => (Array.isArray(v) ? v.length : 0);
  switch (block.type) {
    case 'heading':
    case 'rich_text':
      return one(d.text) || '—';
    case 'hero':
      return one(d.title) || '—';
    case 'image':
      return one(d.alt) || one(d.url) || '—';
    case 'gallery':
      return `${arrLen(d.items)} تصویر`;
    case 'video_embed':
      return one(d.videoId) || '—';
    case 'feature_cards':
      return `${arrLen(d.items)} کارت`;
    case 'accordion':
      return `${arrLen(d.items)} پرسش`;
    case 'callout':
      return one(d.title) || one(d.text) || '—';
    case 'stats':
      return `${arrLen(d.items)} عدد`;
    case 'steps':
      return `${arrLen(d.items)} مرحله`;
    case 'columns':
      return `${d.count ?? 2} ستون`;
    case 'table':
      return `${arrLen(d.headers)} ستون / ${arrLen(d.rows)} سطر`;
    case 'quote':
      return one(d.text) || '—';
    case 'cta':
      return one(d.label) || '—';
    case 'custom_html':
      return one(d.title) || `${String(d.html || '').length} کاراکتر HTML`;
    case 'react_component':
      return `${String(d.source || '').length} کاراکتر TSX`;
    default:
      return '';
  }
}

