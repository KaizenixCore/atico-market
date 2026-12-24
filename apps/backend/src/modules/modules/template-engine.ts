/**
 * F13.1 PHASE C — موتور قالب پست تلگرام
 * بدون وابستگی خارجی. گرامر: {{var}} / {{{var}}} / {{#if var}}...{{else}}...{{/if}} (یک سطح)
 */
import {
  TELEGRAM_ALLOWED_TAGS,
  ALLOWED_BUTTON_SCHEMES,
} from "./telegram-constants";

export interface RenderContextData {
  [key: string]: unknown;
}

export interface RenderResult {
  html: string;
  plainText: string;
  warnings: string[];
  length: number;
}

export interface TemplateButton {
  key: string;
  enabled: boolean;
  row: number;
  order: number;
  label: string;
  url: string;
}

export interface InlineButton {
  text: string;
  url: string;
}

export function escapeHtml(s: unknown): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** تبدیل HTML به متن ساده */
export function htmlToText(html: string): string {
  return String(html)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

/**
 * کوتاه کردن HTML-خروجی روی مرز کلمه، بدون قطع تگ.
 * این برای سقف caption تلگرام استفاده می‌شود؛ کاراکترهایی که در تگ هستند
 * (بین < و >) در شمارش لحاظ نمی‌شوند، و برش همیشه بعد از بستن تگ‌های باز انجام می‌شود.
 */
export function truncateHtmlSafe(html: string, maxLength: number): string {
  const MAX = Math.max(20, maxLength);

  // ابتدا به متن ساده برو تا نقطهٔ برش روی مرز کلمه پیدا شود
  const plain = htmlToText(html);
  if (plain.length <= MAX) return html;

  // نقطهٔ برش روی مرز کلمه متن ساده
  let cut = MAX;
  while (cut > Math.floor(MAX * 0.8) && !/\s/.test(plain[cut])) cut--;
  if (cut <= Math.floor(MAX * 0.8)) cut = MAX;

  // اکنون همین تعداد «کاراکتر قابل‌دید» از html اصلی را بردار،
  // به‌طوری که محتوای داخل تگ‌ها رد شود.
  let seen = 0;
  let result = "";
  let inTag = false;
  let i = 0;
  while (i < html.length && seen < cut) {
    const ch = html[i];
    if (inTag) {
      result += ch;
      if (ch === ">") inTag = false;
      i++;
      continue;
    }
    if (ch === "<") {
      inTag = true;
      result += ch;
      i++;
      continue;
    }
    result += ch;
    seen++;
    i++;
  }
  // تگ‌های باز را ببند (بدون حفظ attribute — ساده)
  const openTags = [...result.matchAll(/<([a-zA-Z][a-zA-Z0-9-]*)((?:\s[^>]*)?)>/g)]
    .map((m) => (m[0].startsWith("</") ? null : m[1]) as string | null)
    .filter(Boolean)
    .slice(-10);
  let out = result;
  for (let j = openTags.length - 1; j >= 0; j--) {
    const t = openTags[j] as string;
    if (t && t !== "br" && t !== "p" && !result.slice(-20).includes(`</${t}>`)) {
      out += `</${t}>`;
    }
  }
  return out + (plain.length > cut ? "…" : "");
}

/** sanitize: فقط تگ‌های مجاز تلگرام؛ برای <a> فقط href مجاز */
export function sanitizeHtml(html: string): string {
  const allowed = TELEGRAM_ALLOWED_TAGS;
  return String(html).replace(/<\/?([a-zA-Z][a-zA-Z0-9-]*)([^>]*)>/g, (m, tag: string, attrs: string) => {
    const t = tag.toLowerCase();
    if (!allowed.has(t)) return ""; // تگ نامجاز حذف، محتوا حفظ
    if (t === "a") {
      const href = (attrs.match(/\shref=["']([^"']+)["']/i) || [])[1] || "";
      if (href && /^(https?:\/\/|tg:\/\/)/i.test(href)) return `<a href="${href}">`;
      return "";
    }
    if (t === "blockquote") return "<blockquote>";
    return `<${t}>`;
  });
}

/** هشتگ فارسی (C3) */
export function toHashtag(text: unknown, hashtagsEnabled = true): string {
  const t = String(text ?? "")
    .normalize("NFKC")
    .replace(/[\u200B-\u200F\u2060]/g, "")
    .replace(/[،؛.:!؟?()\[\]{}"'<> ]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60);
  if (!t) return "";
  return hashtagsEnabled ? `#${t}` : t;
}

export function hashtagList(text: unknown, hashtagsEnabled = true): string {
  const t = String(text ?? "");
  return t
    .split(/[/,،|]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => toHashtag(s, hashtagsEnabled))
    .join(" ");
}

/** اعتبارسنجی URL دکمه (A3) — template-aware */
export function validateButtonUrl(rawUrl: unknown, context?: RenderContextData): { ok: boolean; error?: string } {
  let raw = String(rawUrl ?? "").trim();
  if (!raw) return { ok: true }; // اجازهٔ placeholder خالی؛ در buildKeyboard رد می‌شود

  // 1) اگر شامل {{ }} است، اول با sample context (یا context واقعی) رندر کن
  if (raw.includes("{{")) {
    const sample: RenderContextData = context || {
      product_url: "https://aticomarket.com/ir/products/sample-product",
      sku: "sample-sku",
      final_price: "۰",
      price: "۰",
      brand: "برند",
    };
    const rendered = renderTemplate(raw, sample).html.trim();
    if (rendered.includes("{{")) {
      return { ok: false, error: `متغیر ناشناس در آدرس دکمه: ${rendered.replace(/\{\{|\}\}/g, "")}` };
    }
    raw = rendered;
  }
  if (!raw) return { ok: false, error: "آدرس دکمه خالی است" };

  // 2) پروتکل‌های مجاز: https, http, tg
  try {
    const parsed = new URL(raw);
    const proto = parsed.protocol.toLowerCase().replace(":", "");
    if (proto === "tel") return { ok: false, error: "تلگرام دکمهٔ تماس مستقیم (tel:) را پشتیبانی نمی‌کند؛ از لینک صفحهٔ تماس یا wa.me استفاده کنید" };
    if (proto === "mailto") return { ok: false, error: "تلگرام mailto را پشتیبانی نمی‌کند" };
    if (!["https", "http", "tg"].includes(proto)) {
      return { ok: false, error: `پروتکل «${proto}» پشتیبانی نمی‌شود؛ فقط https:// ، http:// یا tg:// مجاز است` };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "آدرس دکمه نامعتبر است" };
  }
}

/** اعتبارسنجی برچسب دکمه (حداکثر ۶۴ کاراکتر تلگرام) */
export function validateButtonLabel(label: unknown): { ok: boolean; error?: string } {
  const l = String(label ?? "").trim();
  if (!l) return { ok: false, error: "متن دکمه خالی است" };
  if (l.length > 64) return { ok: false, error: `متن دکمه حداکثر ۶۴ کاراکتر است (اکنون ${l.length})` };
  return { ok: true };
}

/**
 * رندر قالب — پردازش {{var}}/{{{var}}} و #if یک‌سطح.
 * متغیر ناشناس -> '' + warning.
 */
export function renderTemplate(template: string, context: RenderContextData): RenderResult {
  const warnings: string[] = [];

  const lookup = (name: string): unknown => {
    if (!(name in context)) {
      warnings.push(`متغیر ناشناس: {{${name}}}`);
      return "";
    }
    return context[name];
  };
  const fmt = (name: string, raw: boolean): string => {
    const v = lookup(name);
    if (v === null || v === undefined) return "";
    if (Array.isArray(v)) return raw ? v.join("، ") : escapeHtml(v.join("، "));
    return raw ? String(v) : escapeHtml(String(v));
  };

  // ۱) بلوک‌های #if (یک سطح) جایگزین شوند
  let out = String(template);
  out = out.replace(/\{\{#if\s+([a-zA-Z0-9_]+)\}\}([\s\S]*?)(?:\{\{else\}\}([\s\S]*?))?\{\{\/if\}\}/g, (m, name: string, thenBody: string, elseBody: string) => {
    const val = lookup(name);
    const falsy = val === undefined || val === null || val === "" || val === false || (Array.isArray(val) && val.length === 0);
    // برای مقادیر، خود بدنه دوباره render می‌شود (برای {{else}})
    return falsy ? (elseBody || "") : thenBody;
  });

  // 2) متغیرها: اول raw ({{{var}}}), بعد escaped
  out = out.replace(/\{\{\{([a-zA-Z0-9_]+)\}\}\}/g, (_, name: string) => fmt(name, true));
  out = out.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, (_, name: string) => fmt(name, false));

  // 3) پاکسازی: تراکم خط‌خالی، trim، sanitize
  let html = out.replace(/\n{3,}/g, "\n\n").trim();
  html = sanitizeHtml(html);
  const plainText = htmlToText(html);

  return { html, plainText, warnings, length: plainText.length };
}

/** ساخت inline_keyboard (C4) */
export function buildKeyboard(buttons: TemplateButton[], context: RenderContextData): InlineButton[][] | null {
  const active = buttons
    .filter((b) => b.enabled)
    .map((b) => ({
      ...b,
      label: renderTemplate(b.label, context).html.trim(),
      url: renderTemplate(b.url, context).html.trim(),
      row: Number(b.row) || 99,
      order: Number(b.order) || 0,
    }));

  if (active.length === 0) return null;

  const groups = new Map<number, InlineButton[]>();
  for (const b of active) {
    if (!groups.has(b.row)) groups.set(b.row, []);
    groups.get(b.row)!.push({ text: b.label, url: b.url });
  }
  return [...groups.entries()].sort((a, b) => a[0] - b[0]).map(([, list]) => list);
}