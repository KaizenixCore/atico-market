import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  Save,
  CheckCircle2,
  AlertCircle,
  Globe,
  ArrowUp,
  ArrowDown,
  Trash2,
  Plus,
  ShieldCheck,
  Lock,
  Truck,
} from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { MediaField } from '@/components/shared/MediaField';
// G28 — کارت‌های تاشوی مشترک: hidden بدون unmount + چرخش شورون + aria + localStorage
import { CollapsibleCard, CollapsibleRow, CollapsibleProvider, useCollapse } from '@/components/shared/CollapsibleCard';
import { cn } from '@/lib/utils';
import { adminApiFetch, getContentPages } from '@/lib/medusa-client';
import {
  buildHeaderFooterPayload,
  emptyHeaderFooterFormData,
  readHeaderFooterFormData,
  type HeaderFooterFormData,
} from '@/lib/header-footer-payload';
// G27b — مدل/اعتبارسنجی/سانیتایزر نمادهای اعتماد (خالص و تست‌شده).
import {
  TRUST_BADGE_HEIGHT_PX,
  TRUST_CLICK_OPTIONS,
  blockingTrustBadgeIssues,
  emptyTrustBadge,
  readTrustBadges,
  sanitizedTrustBadgeHtml,
  trustBadgeIssues,
  type TrustBadgeForm,
} from '@/lib/footer-trust-badges';

/*
 * G22 — تب «مدیریت هدر و فوتر»
 * ------------------------------------------------------------
 * ریسک اصلی که در اینجا رعایت می‌شود: هر تب فقط کلیدهای مالکیت خودش را
 * در POST /admin/site-settings می‌فرستد (نه کل فرم). اگر دو تب هر دو کل
 * full-row بفرستند، ذخیرهٔ یک تب فیلدهای تب دیگر را با رشتهٔ خالی پاک
 * می‌کند (allowlist فقط فیلدهای body[field]!==undefined را می‌نویسد).
 *
 * مالکیت این تب (۱۵ کلید متنی + ۴ کلید json = ۱۹ کلید payload). تنها منبع
 * حقیقت: HEADER_FOOTER_OWNED_KEYS در @/lib/header-footer-payload — و تست
 * واحدش ثابت می‌کند ۵ کلید کد قدیمی هرگز از payload حذف نمی‌شوند.
 *
 * G27b — یکپارچه‌سازی مدیریت نمادهای اعتماد:
 *   • دو کارت قدیمی («نمادهای اعتماد» و «روش پیشرفته») از UI حذف شدند؛
 *     هر ۵ کلید کد قدیمی همچنان مالکیت و عبور بایت‌به‌بایت دارند و «سطح ۲»
 *     رندر فوترند (زمانی که footer_trust_badges_json خالی باشد).
 *   • مدیریت واحد = کارت «نمادهای اعتماد و روش‌های پرداخت (قابل‌مدیریت)»
 *     با دو نوع آیتم: «تصویر (آپلود/انتخاب)» و «کد HTML (نماد اعتماد)».
 *   • پیش‌نمایش نوع HTML با همان سانیتایزر استورفرانت
 *     (@atico/content-core) و با ارتفاع واقعی سایت (۴۸px) رندر می‌شود.
 */

type ToastType = 'success' | 'error';
interface Toast { message: string; type: ToastType; id: number; }

function ToastContainer({ toasts }: { toasts: Toast[] }) {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex flex-col gap-2 max-w-sm w-full px-4">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={cn(
            'flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium backdrop-blur-sm animate-in slide-in-from-bottom-2 rtl',
            toast.type === 'success' && 'bg-emerald-600 text-white',
            toast.type === 'error' && 'bg-rose-600 text-white',
          )}
        >
          {toast.type === 'success' ? <CheckCircle2 className="w-5 h-5 flex-shrink-0" /> : <AlertCircle className="w-5 h-5 flex-shrink-0" />}
          <span>{toast.message}</span>
        </div>
      ))}
    </div>
  );
}

/* ─── G24/G28 — کارت‌های تاشو — پیاده‌سازی در کامپوننت مشترک
   @/components/shared/CollapsibleCard (CollapsibleCard): همهٔ کارت‌ها آکاردئونی‌اند
   (defaultOpen=true) به‌جز نمادهای اعتماد (defaultOpen=false) تا صفحه خلوت‌تر شود.
   G28: بستن کارت با `hidden` انجام می‌شود — محتوا هرگز unmount نمی‌شود و state
   فرم حفظ می‌شود؛ هدر کارت کلّاً کلیک‌پذیر است و شورون ۱۸۰° می‌چرخد؛ وضعیت
   باز/بسته در localStorage (atico:hf-collapse:v1) ذخیره می‌شود. */

function FormInput({ label, value, onChange, placeholder, dir, type = 'text', disabled, hint, error }: {
  label?: string; value: string; onChange: (v: string) => void; placeholder?: string; dir?: 'ltr' | 'rtl' | 'auto'; type?: string;
  disabled?: boolean; hint?: string; error?: string;
}) {
  return (
    <div className="space-y-1.5">
      {label && <label className="block text-sm font-medium text-slate-700">{label}</label>}
      <input type={type} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} dir={dir} disabled={disabled}
        className={cn('w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 transition-all',
          'placeholder:text-slate-400', disabled && 'bg-slate-50 text-slate-400 cursor-not-allowed', error && 'border-rose-300 focus:ring-rose-500/20')} />
      {hint && !error && <p className="text-xs text-slate-400">{hint}</p>}
      {error && <p className="text-xs text-rose-500">{error}</p>}
    </div>
  );
}

function FormTextarea({ label, value, onChange, placeholder, dir, rows = 3, hint }: {
  label?: string; value: string; onChange: (v: string) => void; placeholder?: string; dir?: 'ltr' | 'rtl' | 'auto'; rows?: number; hint?: string;
}) {
  return (
    <div className="space-y-1.5">
      {label && <label className="block text-sm font-medium text-slate-700">{label}</label>}
      <textarea value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} dir={dir} rows={rows}
        className={cn('w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 transition-all resize-y',
          'placeholder:text-slate-400')} />
      {hint && <p className="text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

function FormSelect({ label, value, onChange, options, hint, disabled }: {
  label?: string; value: string; onChange: (v: string) => void;
  options: { value: string; label: string }[]; hint?: string; disabled?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      {label && <label className="block text-sm font-medium text-slate-700">{label}</label>}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className={cn('w-full cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 transition-all',
          disabled && 'bg-slate-50 text-slate-400 cursor-not-allowed')}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>{opt.label}</option>
        ))}
      </select>
      {hint && <p className="text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

function Button({ children, onClick, disabled, loading, loadingText, variant = 'primary', className }: {
  children: React.ReactNode; onClick?: () => void; disabled?: boolean; loading?: boolean; loadingText?: string; variant?: 'primary' | 'secondary' | 'outline'; className?: string;
}) {
  const base = 'inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-medium rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed';
  const vars = {
    primary: 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm',
    secondary: 'bg-slate-100 text-slate-700 hover:bg-slate-200',
    outline: 'border border-slate-200 text-slate-700 hover:bg-slate-50',
  };
  return (
    <button type="button" onClick={onClick} disabled={disabled || loading} className={cn(base, vars[variant], className)}>
      {loading ? (<><div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />{loadingText || 'در حال ذخیره...'}</>) : children}
    </button>
  );
}

/* ─── G23/G24 — کارت ویرایش یک لیست لینک (افزودن/حذف/جابه‌جایی/ویرایش) ───
   G24: generic شد تا برای لیست‌های فوتر (footer_links_json) و لیست‌های هدر
   (header_nav_json) مشترک باشد. دکمه‌های ↑/↓/🗑 هم طبق قواعد UI به‌اندازهٔ
   36px (w-9 h-9) بزرگ شدند. */
function LinkListCard({
  title,
  collapseId,
  listKey,
  items,
  onAdd,
  onRemove,
  onMove,
  onChange,
  hint,
}: {
  title: string
  collapseId: string
  listKey: string
  items: LinkEntry[]
  onAdd: (k: string) => void
  onRemove: (k: string, i: number) => void
  onMove: (k: string, i: number, d: -1 | 1) => void
  onChange: (k: string, i: number, f: 'label' | 'href', v: string) => void
  hint?: string
}) {
  const incomplete = items.filter((it) => !it.label.trim() || !it.href.trim()).length
  const inputCls =
    'min-w-0 flex-1 rounded-lg border border-slate-200 px-2.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 placeholder:text-slate-400'
  const btnCls =
    'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors disabled:opacity-30'
  return (
    <CollapsibleCard title={title} collapseId={collapseId} icon={<Globe className="w-5 h-5" />}>
      <div className="space-y-3">
        {items.length === 0 && (
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
            لیست خالی است — استورفرانت لیست پیش‌فرض خودش را نمایش می‌دهد.
          </p>
        )}

        {items.map((item, index) => {
          const bad = !item.label.trim() || !item.href.trim()
          return (
            <div key={index} className="rounded-xl border border-slate-200 p-3">
              <div className="flex items-center gap-2">
                <span className="w-5 shrink-0 text-center text-[11px] font-bold text-slate-400">{index + 1}</span>
                <input
                  value={item.label}
                  onChange={(e) => onChange(listKey, index, 'label', e.target.value)}
                  dir="rtl"
                  placeholder="عنوان"
                  aria-label={`عنوان آیتم ${index + 1}`}
                  className={inputCls}
                />
                <input
                  value={item.href}
                  onChange={(e) => onChange(listKey, index, 'href', e.target.value)}
                  dir="ltr"
                  placeholder="/about"
                  aria-label={`لینک آیتم ${index + 1}`}
                  className={inputCls}
                />
                <div className="flex shrink-0 items-center gap-0.5">
                  <button type="button" onClick={() => onMove(listKey, index, -1)} disabled={index === 0} title="انتقال به بالا" aria-label="انتقال به بالا" className={cn(btnCls, 'text-slate-400 hover:bg-slate-100 hover:text-slate-700')}>
                    <ArrowUp size={16} />
                  </button>
                  <button type="button" onClick={() => onMove(listKey, index, 1)} disabled={index === items.length - 1} title="انتقال به پایین" aria-label="انتقال به پایین" className={cn(btnCls, 'text-slate-400 hover:bg-slate-100 hover:text-slate-700')}>
                    <ArrowDown size={16} />
                  </button>
                  <button type="button" onClick={() => onRemove(listKey, index)} title="حذف" aria-label="حذف" className={cn(btnCls, 'text-rose-400 hover:bg-rose-50 hover:text-rose-600')}>
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
              {bad && (
                <p className="mt-1.5 text-[11px] text-amber-600">
                  عنوان و لینک باید کامل باشند؛ آیتم ناقص در سایت نمایش داده نمی‌شود.
                </p>
              )}
            </div>
          )
        })}

        <button
          type="button"
          onClick={() => onAdd(listKey)}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 px-3 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:border-indigo-400 hover:bg-indigo-50/50 hover:text-indigo-700"
        >
          <Plus size={14} /> افزودن آیتم
        </button>

        <p className="text-xs text-slate-400">
          {items.length} آیتم{incomplete > 0 ? ` — ${incomplete} آیتم ناقص` : ''}
        </p>
      </div>
    </CollapsibleCard>
  )
}

// G27b — تایپ و کلیدهای مالکیت به ماژول خالص @/lib/header-footer-payload
// منتقل شدند تا تست واحد بتواند حذف‌نشدن ۵ کلید کد قدیمی را ثابت کند.
type FormData = HeaderFooterFormData;

/* ─── G23 — لیست‌های فوتر (footer_links_json) ───
   اسکیما: { version, quick_links[], customer_service_links[], footer_legal_links[] }
   هر آیتم { label, href }. آرایهٔ خالی ⇒ استورفرانت به fallback هاردکد برمی‌گردد. */
type LinkListKey = 'quick_links' | 'customer_service_links' | 'footer_legal_links';
interface LinkEntry { label: string; href: string }
type LinkLists = Record<LinkListKey, LinkEntry[]>;

const LINK_LIST_CARDS: { key: LinkListKey; title: string }[] = [
  { key: 'quick_links', title: 'دسترسی سریع' },
  { key: 'customer_service_links', title: 'خدمات مشتریان' },
  { key: 'footer_legal_links', title: 'لینک‌های پایین فوتر' },
];

// لیست‌های هاردکد فعلی استورفرانت — به‌عنوان مقدار اولیهٔ فرم نمایش داده می‌شوند
// تا مالک همان چیزی را ببیند که الان روی سایت زنده است (ذخیره‌شان اختیاری است).
const DEFAULT_LINK_LISTS: LinkLists = {
  quick_links: [
    { label: 'درباره ما', href: '/about' },
    { label: 'فروشگاه', href: '/store' },
    { label: 'مجله و راهنمای خرید', href: '/blog' },
    { label: 'فرصت‌های شغلی', href: '/careers' },
    { label: 'حریم خصوصی', href: '/privacy' },
    { label: 'رویه‌های ارسال', href: '/shipping-policy' },
  ],
  customer_service_links: [
    { label: 'پرسش‌های متداول', href: '/faq' },
    { label: 'روش‌های پرداخت', href: '/payment-methods' },
    { label: 'شرایط استفاده', href: '/terms' },
    { label: 'سیاست بازگشت کالا', href: '/return-policy' },
    { label: 'پیگیری سفارش', href: '/account/orders' },
    { label: 'تماس با ما', href: '/contact' },
  ],
  footer_legal_links: [
    { label: 'قوانین و مقررات', href: '/terms' },
    { label: 'حریم خصوصی', href: '/privacy' },
    { label: 'طراحی و توسعه', href: '#' },
  ],
};

/** خواندن لیست‌های ذخیره‌شده از DB؛ در نبود/خلأیی هر لیست، پیش‌فرض فعلی سایت. */
function readLinkLists(raw: any): LinkLists {
  const pick = (k: LinkListKey): LinkEntry[] => {
    const v = raw && typeof raw === 'object' ? raw[k] : null;
    if (!Array.isArray(v)) return DEFAULT_LINK_LISTS[k];
    const rows = v
      .filter((x: any) => x && typeof x === 'object')
      .map((x: any) => ({ label: String(x.label ?? ''), href: String(x.href ?? '') }));
    return rows.length > 0 ? rows : DEFAULT_LINK_LISTS[k];
  };
  return {
    quick_links: pick('quick_links'),
    customer_service_links: pick('customer_service_links'),
    footer_legal_links: pick('footer_legal_links'),
  };
}

/* ─── G24 — هدر داینامیک (header_nav_json / header_trust_bar_json) ───
   اسکیما (توافق‌شده در گام ۱):
     header_nav_json = {
       version: 1,
       top_links:  [{ label, href }],   // نوار بالا؛ شماره تلفن خودکار ضمیمه می‌شود
       main_links: [{ label, href }],   // منوی اصلی
       banner:     { text, href }       // دکمهٔ سمت راست منوی اصلی
     }
     header_trust_bar_json = { version: 1, items: [{ label, icon }] }
     icon ∈ {"shield","lock","truck"} — سمت استورفرانت به Lucide نگاشت می‌شود
     (نام خام کامپوننت در JSON ذخیره نمی‌شود). */
type HeaderNavEntry = { label: string; href: string }
interface HeaderNavState {
  top_links: HeaderNavEntry[]
  main_links: HeaderNavEntry[]
  banner: { text: string; href: string }
}
type HeaderTrustItem = { label: string; icon: string }

const TRUST_ICON_OPTIONS: { value: string; label: string; Component: React.ComponentType<{ className?: string }> }[] = [
  { value: 'shield', label: 'سپر — ضمانت اصالت', Component: ShieldCheck },
  { value: 'lock', label: 'قفل — پرداخت امن', Component: Lock },
  { value: 'truck', label: 'پیک/تخلیه — ارسال سریع', Component: Truck },
]
const TRUST_ICON_SET = new Set(TRUST_ICON_OPTIONS.map((o) => o.value))

// پیش‌فرض هدر = همان چیزی که امروز روی سایت زنده است (fallback استورفرانت).
// ذخیره‌ی فرم اختیاری است؛ اگر فیلدها دست‌نخورده بمانند تغییری رخ نمی‌دهد.
const DEFAULT_HEADER_NAV: HeaderNavState = {
  top_links: [
    { label: 'قوانین و مقررات', href: '/rules' },
    { label: 'سوالات متداول', href: '/faq' },
    { label: 'پیگیری سفارش', href: '/account/orders' },
  ],
  main_links: [
    { label: 'خانه', href: '/' },
    { label: 'فروشگاه', href: '/store' },
    { label: 'وبلاگ', href: '/blog' },
    { label: 'درباره ما', href: '/about' },
    { label: 'تماس با ما', href: '/contact' },
    { label: 'پشتیبانی', href: '/faq' },
  ],
  banner: { text: 'تخفیف‌ها و پیشنهادهای ویژه', href: '/store' },
}

const DEFAULT_HEADER_TRUST_BAR: HeaderTrustItem[] = [
  { label: 'ضمانت اصالت کالا', icon: 'shield' },
  { label: 'پرداخت امن', icon: 'lock' },
  { label: 'ارسال سریع به سراسر کشور', icon: 'truck' },
]

function readHeaderNav(raw: any): HeaderNavState {
  const pick = (k: 'top_links' | 'main_links'): HeaderNavEntry[] => {
    const v = raw && typeof raw === 'object' ? raw[k] : null;
    if (!Array.isArray(v)) return DEFAULT_HEADER_NAV[k];
    const rows = v
      .filter((x: any) => x && typeof x === 'object')
      .map((x: any) => ({ label: String(x.label ?? ''), href: String(x.href ?? '') }));
    return rows.length > 0 ? rows : DEFAULT_HEADER_NAV[k];
  };
  const b = raw && typeof raw === 'object' ? raw.banner : null;
  const banner =
    b && typeof b === 'object' && typeof b.text === 'string' && b.text.trim() && typeof b.href === 'string' && b.href.trim()
      ? { text: b.text, href: b.href }
      : DEFAULT_HEADER_NAV.banner;
  return { top_links: pick('top_links'), main_links: pick('main_links'), banner };
}

function readHeaderTrustBar(raw: any): HeaderTrustItem[] {
  const v = raw && typeof raw === 'object' ? raw.items : null;
  if (!Array.isArray(v)) return DEFAULT_HEADER_TRUST_BAR;
  const rows = v
    .filter((x: any) => x && typeof x === 'object' && String(x.label ?? '').trim())
    .map((x: any) => ({
      label: String(x.label ?? ''),
      icon: TRUST_ICON_SET.has(String(x.icon ?? '')) ? String(x.icon) : 'shield',
    }));
  return rows.length > 0 ? rows : DEFAULT_HEADER_TRUST_BAR;
}

// ─── G25 — نمادهای اعتماد فوتر (footer_trust_badges_json) ────────────────
// اسکیما: { version, items[{ id, type, title, image_url, alt, invert, click,
//   href, page_handle, modal_image_url, modal_caption, html }] }
// اولویت در استورفرانت: managed JSON (این کارت) ← ۵ فیلد کد قدیمی ← fallback هاردکد.
/* G27b — TrustBadgeForm / TRUST_CLICK_OPTIONS / emptyTrustBadge /
   readTrustBadges به @/lib/footer-trust-badges منتقل شدند (خالص + تست واحد).
   اعتبارسنجی و سانیتایز همان‌جا با تابع مشترک استورفرانت انجام می‌شود. */

/* ─── G27b — پیش‌نمایش آیتم نوع «کد HTML» ───
   دقیقاً با همان سانیتایزر استورفرانت (@atico/content-core) و با ارتفاع
   واقعی رندر در سایت (TRUST_BADGE_HEIGHT_PX) نمایش داده می‌شود تا مالک
   همان چیزی را ببیند که روی سایت می‌نشیند. کد خام هرگز به DOM تزریق
   نمی‌شود — فقط خروجی سانیتایزشده (صفر script/onclick). */
function TrustHtmlPreview({ html }: { html: string }) {
  const [showCode, setShowCode] = useState(false);
  const sanitized = sanitizedTrustBadgeHtml(html);

  if (!html.trim()) {
    return (
      <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
        برای دیدن پیش‌نمایش، کد HTML را در کادر بالا وارد کنید.
      </p>
    );
  }

  if (!sanitized) {
    return (
      <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs leading-relaxed text-rose-700">
        این کد پس از پاک‌سازی خالی می‌شود (هیچ تصویر/لینک مجازی باقی نمی‌ماند) — در سایت هم رندر نخواهد شد.
      </p>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-3 py-1.5">
        <span className="text-[11px] font-medium text-slate-500">
          پیش‌نمایش سانیتایزشده — ارتفاع واقعی سایت: {TRUST_BADGE_HEIGHT_PX.desktop}px دسکتاپ / {TRUST_BADGE_HEIGHT_PX.mobile}px موبایل
        </span>
        <button type="button" onClick={() => setShowCode((v) => !v)} className="text-[11px] font-medium text-indigo-600 hover:text-indigo-700">
          {showCode ? 'پنهان‌کردن کد پاک‌شده' : 'نمایش کد پاک‌شده'}
        </button>
      </div>
      {/* پس‌زمینهٔ تیره = همان پس‌زمینهٔ فوتر سایت، تا نماد شفاف همان‌طور که هست دیده شود */}
      <div className="flex min-h-[72px] items-center justify-center gap-4 bg-slate-800 px-4 py-3">
        <div
          dir="auto"
          className="inline-flex items-center justify-center [&_img]:h-12 [&_img]:w-auto [&_img]:max-w-[160px] [&_img]:object-contain [&_a]:inline-flex [&_a]:items-center [&_a]:justify-center [&_div]:inline-flex [&_div]:items-center [&_div]:justify-center"
          // امن: sanitized خروجی sanitizeTrustHtml است (whitelist، صفر on*/script)
          dangerouslySetInnerHTML={{ __html: sanitized }}
        />
      </div>
      {showCode && (
        <pre dir="ltr" className="max-h-40 overflow-auto bg-slate-900 px-3 py-2 text-[10px] leading-relaxed text-slate-200">{sanitized}</pre>
      )}
      {sanitized !== html.trim() && (
        <p className="border-t border-slate-100 bg-amber-50/60 px-3 py-1.5 text-[11px] text-amber-700">
          کد شما هنگام رندر پاکسازی می‌شود (script/onclick و آدرس‌های ناامن حذف می‌شوند)؛ چیزی که بالا می‌بینید خروجی نهایی سایت است.
        </p>
      )}
    </div>
  );
}

/* G28 — ارائه‌دهندهٔ وضعیت تاشو (localStorage) root صفحه */
export function HeaderFooterSettingsPage() {
  return (
    <CollapsibleProvider>
      <HeaderFooterSettingsPageInner />
    </CollapsibleProvider>
  );
}

function HeaderFooterSettingsPageInner() {
  const { setAll: collapseAll } = useCollapse();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [formData, setFormData] = useState<FormData>(emptyHeaderFooterFormData);

  // G23 — لیست‌های فوتر برای ویرایش در پنل (در payload به footer_links_json تبدیل می‌شوند)
  const [linkLists, setLinkLists] = useState<LinkLists>(DEFAULT_LINK_LISTS);

  // G24 — هدر داینامیک: ناوبری (top_links/main_links/banner) و نوار اعتماد
  const [headerNav, setHeaderNav] = useState<HeaderNavState>(DEFAULT_HEADER_NAV);
  const [headerTrustBar, setHeaderTrustBar] = useState<HeaderTrustItem[]>(DEFAULT_HEADER_TRUST_BAR);

  // G25 — نمادهای اعتماد فوتر (managed jsonb؛ خالی ⇒ کد قدیمی/پیش‌فرض)
  const [trustBadges, setTrustBadges] = useState<TrustBadgeForm[]>([]);
  // لیست صفحه‌های محتوایی برای dropdown «صفحه داخلی» (از /admin/content/pages)
  const [contentPages, setContentPages] = useState<{ slug: string; title: string }[]>([]);

  // useRef to always have latest state in callbacks (avoid stale closure)
  const formDataRef = useRef(formData);
  formDataRef.current = formData;
  const linkListsRef = useRef(linkLists);
  linkListsRef.current = linkLists;
  const headerNavRef = useRef(headerNav);
  headerNavRef.current = headerNav;
  const headerTrustRef = useRef(headerTrustBar);
  headerTrustRef.current = headerTrustBar;
  const trustBadgesRef = useRef(trustBadges);
  trustBadgesRef.current = trustBadges;

  // ─── G23 — عملیات لیست فوتر (افزودن/حذف/جابه‌جایی/ویرایش آیتم) — G24: کلید generic
  const addLinkItem = useCallback((key: string) => {
    setLinkLists((prev) => ({ ...prev, [key as LinkListKey]: [...prev[key as LinkListKey], { label: '', href: '' }] }));
  }, []);
  const removeLinkItem = useCallback((key: string, index: number) => {
    setLinkLists((prev) => ({ ...prev, [key as LinkListKey]: prev[key as LinkListKey].filter((_, i) => i !== index) }));
  }, []);
  const moveLinkItem = useCallback((key: string, index: number, dir: -1 | 1) => {
    setLinkLists((prev) => {
      const list = [...prev[key as LinkListKey]];
      const target = index + dir;
      if (target < 0 || target >= list.length) return prev;
      ;[list[index], list[target]] = [list[target], list[index]];
      return { ...prev, [key as LinkListKey]: list };
    });
  }, []);
  const updateLinkItem = useCallback((key: string, index: number, field: 'label' | 'href', value: string) => {
    setLinkLists((prev) => {
      const list = prev[key as LinkListKey].map((item, i) => (i === index ? { ...item, [field]: value } : item));
      return { ...prev, [key as LinkListKey]: list };
    });
  }, []);

  // ─── G24 — عملیات لیست‌های هدر (top_links / main_links) ───
  const addHeaderNavItem = useCallback((key: string) => {
    setHeaderNav((prev) => ({ ...prev, [key as 'top_links' | 'main_links']: [...prev[key as 'top_links' | 'main_links'], { label: '', href: '' }] }));
  }, []);
  const removeHeaderNavItem = useCallback((key: string, index: number) => {
    setHeaderNav((prev) => ({ ...prev, [key as 'top_links' | 'main_links']: prev[key as 'top_links' | 'main_links'].filter((_, i) => i !== index) }));
  }, []);
  const moveHeaderNavItem = useCallback((key: string, index: number, dir: -1 | 1) => {
    setHeaderNav((prev) => {
      const k = key as 'top_links' | 'main_links';
      const list = [...prev[k]];
      const target = index + dir;
      if (target < 0 || target >= list.length) return prev;
      ;[list[index], list[target]] = [list[target], list[index]];
      return { ...prev, [k]: list };
    });
  }, []);
  const updateHeaderNavItem = useCallback((key: string, index: number, field: 'label' | 'href', value: string) => {
    setHeaderNav((prev) => {
      const k = key as 'top_links' | 'main_links';
      const list = prev[k].map((item, i) => (i === index ? { ...item, [field]: value } : item));
      return { ...prev, [k]: list };
    });
  }, []);
  const updateHeaderBanner = useCallback((field: 'text' | 'href', value: string) => {
    setHeaderNav((prev) => ({ ...prev, banner: { ...prev.banner, [field]: value } }));
  }, []);

  // ─── G24 — عملیات نوار اعتماد هدر (label / icon) ───
  const addTrustItem = useCallback(() => {
    setHeaderTrustBar((prev) => [...prev, { label: '', icon: 'shield' }]);
  }, []);
  const removeTrustItem = useCallback((index: number) => {
    setHeaderTrustBar((prev) => prev.filter((_, i) => i !== index));
  }, []);
  const moveTrustItem = useCallback((index: number, dir: -1 | 1) => {
    setHeaderTrustBar((prev) => {
      const list = [...prev];
      const target = index + dir;
      if (target < 0 || target >= list.length) return prev;
      ;[list[index], list[target]] = [list[target], list[index]];
      return list;
    });
  }, []);
  const updateTrustItem = useCallback((index: number, field: 'label' | 'icon', value: string) => {
    setHeaderTrustBar((prev) => prev.map((item, i) => (i === index ? { ...item, [field]: value } : item)));
  }, []);

  // ─── G25 — عملیات نمادهای اعتماد فوتر (add/remove/move/update field) ───
  const addTrustBadge = useCallback(() => {
    setTrustBadges((prev) => [...prev, emptyTrustBadge()]);
  }, []);
  const removeTrustBadge = useCallback((index: number) => {
    setTrustBadges((prev) => prev.filter((_, i) => i !== index));
  }, []);
  const moveTrustBadge = useCallback((index: number, dir: -1 | 1) => {
    setTrustBadges((prev) => {
      const list = [...prev];
      const target = index + dir;
      if (target < 0 || target >= list.length) return prev;
      ;[list[index], list[target]] = [list[target], list[index]];
      return list;
    });
  }, []);
  const updateTrustBadgeField = useCallback((index: number, field: keyof TrustBadgeForm, value: TrustBadgeForm[keyof TrustBadgeForm]) => {
    setTrustBadges((prev) => prev.map((item, i) => (i === index ? { ...item, [field]: value } : item)));
  }, []);

  const showToast = useCallback((message: string, type: ToastType) => {
    const id = Date.now();
    setToasts((prev) => [...prev.slice(-4), { message, type, id }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4000);
  }, []);

  // G25 — بارگیری صفحه‌های محتوایی برای dropdown «صفحه داخلی» (published فقط)
  useEffect(() => {
    (async () => {
      try {
        const res = await getContentPages({ status: 'published', limit: 200, page: 1 });
        const pages = (res?.pages || [])
          .filter((p: any) => p && typeof p.slug === 'string' && p.slug.trim())
          .map((p: any) => ({ slug: p.slug.trim(), title: String(p.title ?? p.slug) }));
        setContentPages(pages);
      } catch {
        setContentPages([]); // بدون صفحه — ورود دستی slug همچنان ممکن است
      }
    })();
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const data = await adminApiFetch<{ site_settings: any }>('/admin/site-settings');
        if (data.site_settings) {
          // G27b — فقط رشته‌ها عبور می‌کنند؛ بقیهٔ کلیدها (null/غیررشته) خالی
          setFormData(readHeaderFooterFormData(data.site_settings));
          // G23 — لیست‌ها: مقدار DB در اولویت، وگرنه پیش‌فرض فعلی سایت
          setLinkLists(readLinkLists(data.site_settings.footer_links_json));
          // G24 — هدر: مقدار DB در اولویت، وگرنه پیش‌فرض فعلی سایت
          setHeaderNav(readHeaderNav(data.site_settings.header_nav_json));
          setHeaderTrustBar(readHeaderTrustBar(data.site_settings.header_trust_bar_json));
          // G25 — نمادهای اعتماد فوتر (managed jsonb؛ خالی ⇒ کد قدیمی/fallback)
          setTrustBadges(readTrustBadges(data.site_settings.footer_trust_badges_json));
        }
      } catch { showToast('خطا در بارگیری تنظیمات', 'error'); }
      finally { setLoading(false); }
    })();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    // G22/G23/G27b — payload از ماژول خالص ساخته می‌شود: ۱۵ کلید متنی
    // (شامل ۵ کلید کد قدیمی که کارتشان از UI حذف شده) + ۴ کلید json.
    // تست واحد تضمین می‌کند این ۵ کلید بایت‌به‌بایت عبور کنند ⇒ سطح ۲ رندر
    // فوتر هنگام ذخیرهٔ این تب پاک نمی‌شود.
    const payload = buildHeaderFooterPayload({
      form: formDataRef.current,
      linkLists: { ...linkListsRef.current },
      headerNav: { ...headerNavRef.current },
      headerTrustBar: headerTrustRef.current,
      trustBadges: trustBadgesRef.current,
    });
    console.log('SAVE PAYLOAD (header/footer):', JSON.stringify(payload));
    try {
      await adminApiFetch('/admin/site-settings', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      showToast('تنظیمات هدر و فوتر با موفقیت ذخیره شد', 'success');
    } catch { showToast('خطا در ذخیره تنظیمات', 'error'); }
    setSaving(false);
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="مدیریت هدر و فوتر" subtitle="اطلاعات تماس، ساعات پاسخگویی، متن‌ها و نمادهای اعتماد" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="bg-white rounded-2xl p-5 card-shadow border border-slate-100">
              <div className="h-5 w-36 bg-slate-100 rounded animate-pulse mb-4" />
              <div className="space-y-3"><div className="h-10 bg-slate-100 rounded-lg animate-pulse" /><div className="h-10 bg-slate-100 rounded-lg animate-pulse" /></div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title="مدیریت هدر و فوتر" subtitle="اطلاعات تماس، ساعات پاسخگویی، متن‌ها و نمادهای اعتماد" />

      {/* G28 — کنترل سراسری: باز/بستن همهٔ کارت‌ها (وضعیت در localStorage هم ذخیره می‌شود) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2.5">
        <p className="text-xs leading-relaxed text-slate-500">
          روی هدر هر کارت کلیک کنید تا باز/بسته شود — محتوا هنگام بستن پاک نمی‌شود و state فرم حفظ می‌ماند؛
          وضعیت باز/بسته در مرور ماندگار ذخیره می‌شود (atico:hf-collapse:v1).
        </p>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => collapseAll(true)} className="px-3 py-2 text-xs">بازکردن همه</Button>
          <Button variant="outline" onClick={() => collapseAll(false)} className="px-3 py-2 text-xs">بستن همه</Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 auto-rows-min">
        {/* G24 — ناوبری هدر (header_nav_json) */}
        <CollapsibleCard title="ناوبری هدر" collapseId="header-nav" icon={<Globe className="w-5 h-5" />} className="lg:col-span-2">
          <div className="space-y-4">
            <p className="text-xs text-slate-500 leading-relaxed">
              مدیریت لینک‌های نوار بالای هدر، منوی اصلی و بنر سمت راست منو. شمارهٔ تماس انتهای نوار بالا
              به‌صورت خودکار از فیلد «شماره تماس» پایین همین صفحه اضافه می‌شود.
            </p>
            <LinkListCard
              title="لینک‌های نوار بالا (قوانین | سوالات متداول | پیگیری سفارش | ...)"
              collapseId="header-top-links"
              listKey="top_links"
              items={headerNav.top_links}
              onAdd={addHeaderNavItem}
              onRemove={removeHeaderNavItem}
              onMove={moveHeaderNavItem}
              onChange={updateHeaderNavItem}
            />
            <LinkListCard
              title="منوی اصلی (خانه | فروشگاه | وبلاگ | ...)"
              collapseId="header-main-links"
              listKey="main_links"
              items={headerNav.main_links}
              onAdd={addHeaderNavItem}
              onRemove={removeHeaderNavItem}
              onMove={moveHeaderNavItem}
              onChange={updateHeaderNavItem}
            />
            <div className="rounded-xl border border-slate-200 p-3 space-y-3">
              <p className="text-sm font-medium text-slate-700">بنر سمت راست منوی اصلی</p>
              <div className="flex items-center gap-2">
                <input
                  value={headerNav.banner.text}
                  onChange={(e) => updateHeaderBanner('text', e.target.value)}
                  dir="rtl"
                  placeholder="متن بنر (مثلاً: تخفیف‌ها و پیشنهادهای ویژه)"
                  aria-label="متن بنر هدر"
                  className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 placeholder:text-slate-400"
                />
                <input
                  value={headerNav.banner.href}
                  onChange={(e) => updateHeaderBanner('href', e.target.value)}
                  dir="ltr"
                  placeholder="/store"
                  aria-label="لینک بنر هدر"
                  className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 placeholder:text-slate-400"
                />
              </div>
            </div>
          </div>
        </CollapsibleCard>

        {/* G24 — نوار تراست هدر (header_trust_bar_json) */}
        <CollapsibleCard title="نوار تراست هدر" collapseId="header-trust-bar" icon={<ShieldCheck className="w-5 h-5" />} className="lg:col-span-2">
          <div className="space-y-3">
            {headerTrustBar.length === 0 && (
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
                لیست خالی است — نوار اعتماد پیش‌فرض سایت نمایش داده می‌شود.
              </p>
            )}
            {headerTrustBar.map((item, index) => (
              <div key={index} className="rounded-xl border border-slate-200 p-3">
                <div className="flex items-center gap-2">
                  <span className="w-5 shrink-0 text-center text-[11px] font-bold text-slate-400">{index + 1}</span>
                  <input
                    value={item.label}
                    onChange={(e) => updateTrustItem(index, 'label', e.target.value)}
                    dir="rtl"
                    placeholder="متن (مثلاً: پرداخت امن)"
                    aria-label={`متن آیتم ${index + 1}`}
                    className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 placeholder:text-slate-400"
                  />
                  <select
                    value={item.icon}
                    onChange={(e) => updateTrustItem(index, 'icon', e.target.value)}
                    aria-label={`آیکون آیتم ${index + 1}`}
                    className="h-10 shrink-0 cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
                  >
                    {TRUST_ICON_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button type="button" onClick={() => moveTrustItem(index, -1)} disabled={index === 0} title="انتقال به بالا" aria-label="انتقال به بالا"
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30">
                      <ArrowUp size={16} />
                    </button>
                    <button type="button" onClick={() => moveTrustItem(index, 1)} disabled={index === headerTrustBar.length - 1} title="انتقال به پایین" aria-label="انتقال به پایین"
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30">
                      <ArrowDown size={16} />
                    </button>
                    <button type="button" onClick={() => removeTrustItem(index)} title="حذف" aria-label="حذف"
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-rose-400 transition-colors hover:bg-rose-50 hover:text-rose-600">
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={addTrustItem}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 px-3 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:border-indigo-400 hover:bg-indigo-50/50 hover:text-indigo-700"
            >
              <Plus size={16} /> افزودن آیتم
            </button>
            <p className="text-xs text-slate-400">
              {headerTrustBar.length} آیتم — آیکون‌ها در سایت به‌صورت آیکن Lucide رندر می‌شوند (سپر/قفل/پیک).
            </p>
          </div>
        </CollapsibleCard>

        {/* اطلاعات تماس */}
        <CollapsibleCard title="اطلاعات تماس" collapseId="contact" icon={<Globe className="w-5 h-5" />}>
          <div className="space-y-4">
            <FormInput label="شماره تماس" value={formData.footer_phone} onChange={(v) => setFormData(prev => ({ ...prev, footer_phone: v }))} placeholder="۰۹۱۳۴۹۶۷۳۹۰" dir="ltr" hint="یک شماره واحد برای هدر و فوتر — در G21 همان فیلد footer_phone وصل شد" />
            <FormInput label="ایمیل" value={formData.footer_email} onChange={(v) => setFormData(prev => ({ ...prev, footer_email: v }))} placeholder="info@aticomarket.com" dir="ltr" type="email" />
            <FormTextarea label="آدرس" value={formData.footer_address} onChange={(v) => setFormData(prev => ({ ...prev, footer_address: v }))} placeholder="تهران، ..." dir="rtl" rows={3} />
          </div>
        </CollapsibleCard>

        {/* ساعات پاسخگویی */}
        <CollapsibleCard title="ساعات پاسخگویی" collapseId="hours" icon={<Globe className="w-5 h-5" />}>
          <div className="space-y-4">
            <FormTextarea
              label="ساعات پاسخگویی (footer_hours)"
              value={formData.footer_hours}
              onChange={(v) => setFormData(prev => ({ ...prev, footer_hours: v }))}
              placeholder="مثال: شنبه تا پنجشنبه ۹ الی ۱۸ | جمعه‌ها ۱۰ الی ۱۴"
              dir="rtl"
              rows={3}
              hint="متن آزاد چندخطی — اگر خالی باشد، ردیف ساعات در فوتر کلاً نمایش داده نمی‌شود (رفتار G21)"
            />
          </div>
        </CollapsibleCard>

{/* درباره ما و کپی‌رایت */}
        <CollapsibleCard title="درباره ما و کپی‌رایت" collapseId="about" icon={<Globe className="w-5 h-5" />}>
          <div className="space-y-4">
            <FormTextarea label="متن درباره ما در فوتر" value={formData.footer_about_text} onChange={(v) => setFormData(prev => ({ ...prev, footer_about_text: v }))} placeholder="آتیکو مارکت، انتخابی هوشمندانه..." dir="rtl" rows={3} />
            <FormInput label="متن کپی‌رایت" value={formData.footer_copyright_text} onChange={(v) => setFormData(prev => ({ ...prev, footer_copyright_text: v }))} placeholder="© 2024 آتیکو مارکت. کلیه حقوق محفوظ است." dir="rtl" />
          </div>
        </CollapsibleCard>

        {/* شبکه‌های اجتماعی */}
        <CollapsibleCard title="شبکه‌های اجتماعی" collapseId="social" icon={<Globe className="w-5 h-5" />}>
          <div className="space-y-4">
            <FormInput label="لینک اینستاگرام" value={formData.footer_instagram} onChange={(v) => setFormData(prev => ({ ...prev, footer_instagram: v }))} placeholder="https://..." dir="ltr" />
            <FormInput label="لینک تلگرام" value={formData.footer_telegram} onChange={(v) => setFormData(prev => ({ ...prev, footer_telegram: v }))} placeholder="https://..." dir="ltr" />
            <FormInput label="لینک واتساپ" value={formData.footer_whatsapp} onChange={(v) => setFormData(prev => ({ ...prev, footer_whatsapp: v }))} placeholder="https://..." dir="ltr" />
            <FormInput label="لینک لینکدین" value={formData.footer_linkedin} onChange={(v) => setFormData(prev => ({ ...prev, footer_linkedin: v }))} placeholder="https://linkedin.com/in/..." dir="ltr" hint="اختیاری — اگر خالی باشد، آیکون لینکدین در فوتر و منوی موبایل نمایش داده نمی‌شود" />
          </div>
        </CollapsibleCard>

        {/* G23 — لیست‌های قابل‌مدیریت فوتر (footer_links_json) */}
        <LinkListCard
          title="دسترسی سریع (لینک‌های ستون)"
          collapseId="footer-links-quick"
          listKey="quick_links"
          items={linkLists.quick_links}
          onAdd={addLinkItem}
          onRemove={removeLinkItem}
          onMove={moveLinkItem}
          onChange={updateLinkItem}
        />
        <LinkListCard
          title="خدمات مشتریان (لینک‌های ستون)"
          collapseId="footer-links-customer"
          listKey="customer_service_links"
          items={linkLists.customer_service_links}
          onAdd={addLinkItem}
          onRemove={removeLinkItem}
          onMove={moveLinkItem}
          onChange={updateLinkItem}
        />
        <LinkListCard
          title="لینک‌های پایین فوتر (قوانین | حریم خصوصی | ...)"
          collapseId="footer-links-legal"
          listKey="footer_legal_links"
          items={linkLists.footer_legal_links}
          onAdd={addLinkItem}
          onRemove={removeLinkItem}
          onMove={moveLinkItem}
          onChange={updateLinkItem}
        />

{/* G25 — نمادهای اعتماد قابل‌مدیریت (footer_trust_badges_json) — سطح ۱ */}
        <CollapsibleCard title="نمادهای اعتماد و روش‌های پرداخت (قابل‌مدیریت)" collapseId="trust-badges" icon={<ShieldCheck className="w-5 h-5" />} className="lg:col-span-2" defaultOpen={false}>
          <div className="space-y-4">
            {/* G27b — متن راهنما بازنویسی شد: این کارت تنها محل مدیریت نمادهاست. */}
            <p className="rounded-lg bg-indigo-50/70 px-3 py-2 text-xs leading-relaxed text-slate-600">
              این لیست <strong>تنها محل مدیریت نمادهای اعتماد</strong> است. کدهایی که قبلاً در دو کارت قدیمی
              («نمادهای اعتماد» و «روش پیشرفته») ذخیره شده بودند به اینجا منتقل شده‌اند و همچنان در فوتر سایت
              رندر می‌شوند؛ پس چیزی گم نمی‌شود.
              <span className="mt-1 block text-slate-500">
                اولویت نمایش در سایت: این لیست ← کدهای منتقل‌شده ← پیش‌فرض سایت (هرگز دو سطح هم‌زمان).
              </span>
            </p>

            {trustBadges.length === 0 && (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-700">
                این لیست خالی است — سایت فعلاً نمادهای منتقل‌شده/پیش‌فرض را نشان می‌دهد. برای مدیریت کامل،
                آیتم‌ها را همین‌جا اضافه کنید (نوع «تصویر» یا «کد HTML»).
              </p>
            )}
            {trustBadges.map((badge, index) => {
              // G27b — اعتبارسنجی شرطی از ماژول خالص (همان قواعد استورفرانت):
              // blocking ⇒ آیتم در سایت رندر نمی‌شود؛ warning ⇒ رندر می‌شود ولی
              // رفتار/کیفیت ناقص است (مثلاً کلیک به «بدون کلیک» تنزل می‌کند).
              const issues = trustBadgeIssues(badge);
              const blocking = blockingTrustBadgeIssues(badge);
              const imageInvalid = issues.some((i) => i.field === 'image_url');
              const incomplete = blocking.length > 0;
              return (
                <CollapsibleRow
                  key={badge.id}
                  collapseId={`badge-${badge.id}`}
                  bodyClassName="px-3 pb-3"
                  summary={
                    <>
                      <span className="w-5 shrink-0 text-center text-[11px] font-bold text-slate-400">{index + 1}</span>
                    <select
                      value={badge.type}
                      onChange={(e) => updateTrustBadgeField(index, 'type', e.target.value === 'html' ? 'html' : 'image')}
                      aria-label={`نوع آیتم ${index + 1}`}
                      className="h-10 shrink-0 cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
                    >
                      <option value="image">تصویر (آپلود/انتخاب)</option>
                      <option value="html">کد HTML (نماد اعتماد)</option>
                    </select>
                    <input
                      value={badge.title}
                      onChange={(e) => updateTrustBadgeField(index, 'title', e.target.value)}
                      dir="rtl"
                      placeholder="عنوان (alt)"
                      aria-label={`عنوان آیتم ${index + 1}`}
                      className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 placeholder:text-slate-400"
                    />
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button type="button" onClick={() => moveTrustBadge(index, -1)} disabled={index === 0} title="انتقال به بالا" aria-label="انتقال به بالا"
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30">
                        <ArrowUp size={16} />
                      </button>
                      <button type="button" onClick={() => moveTrustBadge(index, 1)} disabled={index === trustBadges.length - 1} title="انتقال به پایین" aria-label="انتقال به پایین"
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30">
                        <ArrowDown size={16} />
                      </button>
                      <button type="button" onClick={() => removeTrustBadge(index)} title="حذف" aria-label="حذف"
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-rose-400 transition-colors hover:bg-rose-50 hover:text-rose-600">
                        <Trash2 size={16} />
                      </button>
                    </div>
                    </>
                  }
                >
                  {/* ردیف ۲: فیلدهای حسب نوع */}
                  {badge.type === 'image' ? (
                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {/* G26 — گالری رسانه به‌جای ورودی متن: آپلود/کتابخانه + پیش‌نمایش
                          و ابعاد پیشنهادی از media-specs. مسیر دستی هم در
                          «روش پیشرفته: استفاده از آدرس تصویر» همان فیلد باقی است. */}
                      <MediaField
                        label="تصویر نماد (image_url)"
                        value={badge.image_url}
                        onChange={(v) => updateTrustBadgeField(index, 'image_url', v)}
                        specKey="trust-badge"
                        required
                        hint={imageInvalid ? 'برای نوع «تصویر (آپلود/انتخاب)» انتخاب تصویر الزامی است؛ بدون آن آیتم در سایت رندر نمی‌شود' : undefined}
                      />
                      <FormInput label="متن جایگزین (alt)" value={badge.alt} onChange={(v) => updateTrustBadgeField(index, 'alt', v)} placeholder="نماد اعتماد …" dir="rtl" />
                      <div className="flex items-center gap-2 sm:col-span-2">
                        <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600">
                          <input type="checkbox" checked={badge.invert} onChange={(e) => updateTrustBadgeField(index, 'invert', e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500/30" />
                          وارونه‌سازی رنگ (برای SVG تیره روی پس‌زمینه تیره)
                        </label>
                      </div>
                      <FormSelect label="رفتار کلیک" value={badge.click} onChange={(v) => updateTrustBadgeField(index, 'click', v as TrustBadgeForm['click'])} options={TRUST_CLICK_OPTIONS} hint="برای «لینک خارجی» فقط https:// یا / معتبر است" />
                      {badge.click === 'url' && (
                        <FormInput label="آدرس خارجی (href)" value={badge.href} onChange={(v) => updateTrustBadgeField(index, 'href', v)} placeholder="https://trustseal.enamad.ir/?id=..." dir="ltr" error={badge.click === 'url' && !badge.href.trim() ? 'الزامی' : undefined} />
                      )}
                      {badge.click === 'page' && (
                        <>
                          <FormInput label="آدرس صفحه داخلی (slug)" value={badge.page_handle} onChange={(v) => updateTrustBadgeField(index, 'page_handle', v)} placeholder="about" dir="ltr" error={badge.click === 'page' && !badge.page_handle.trim() ? 'الزامی' : undefined} />
                          <FormSelect
                            label="انتخاب از صفحه‌های منتشرشده"
                            value={contentPages.some((p) => p.slug === badge.page_handle) ? badge.page_handle : ''}
                            onChange={(v) => { if (v) updateTrustBadgeField(index, 'page_handle', v); }}
                            options={[{ value: '', label: '— انتخاب صفحه —' }, ...contentPages.map((p) => ({ value: p.slug, label: `${p.title} (/${p.slug})` }))]}
                            hint={contentPages.length === 0 ? 'صفحه‌ای برای انتخاب یافت نشد — slug را دستی وارد کنید' : 'slug در همان تب باز می‌شود'}
                          />
                        </>
                      )}
                      {badge.click === 'modal' && (
                        <>
                          {/* G26 — همان گالری رسانه برای تصویر لایت‌باکس */}
                          <MediaField
                            label="تصویر لایت‌باکس (modal_image_url)"
                            value={badge.modal_image_url}
                            onChange={(v) => updateTrustBadgeField(index, 'modal_image_url', v)}
                            specKey="trust-badge-full"
                            hint="خالی بماند = تصویر خود بج در لایت‌باکس نشان داده می‌شود"
                          />
                          <FormInput label="زیرنویس لایت‌باکس" value={badge.modal_caption} onChange={(v) => updateTrustBadgeField(index, 'modal_caption', v)} placeholder="توضیح کوتاه" dir="rtl" />
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="mt-3 space-y-3">
                      <FormTextarea label="کد HTML (خام)" value={badge.html} onChange={(v) => updateTrustBadgeField(index, 'html', v)} placeholder='<div id="enamad-badge">…<a href="…"><img src="…"></a>…</div>' dir="ltr" rows={6} hint="کد کامل را همان‌طور که از اینماد/ساماندهی گرفته‌اید اینجا paste کنید؛ هنگام رندر سایت onclick و script‌ها پاک می‌شوند و لینک ساماندهی به یک <a target=_blank> واقعی تبدیل می‌شود." />
                      <TrustHtmlPreview html={badge.html} />
                    </div>
                  )}

                  {issues.length > 0 && (
                    <ul className={cn('mt-2 space-y-1 rounded-lg px-3 py-2 text-[11px] leading-relaxed',
                      incomplete ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700')}>
                      {issues.map((issue, i) => (
                        <li key={i} className="flex gap-1.5">
                          <span className="shrink-0 font-bold">{issue.blocking ? '\u2715' : '!'}</span>
                          <span>{issue.message}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </CollapsibleRow>
              );
            })}

            <button
              type="button"
              onClick={addTrustBadge}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 px-3 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:border-indigo-400 hover:bg-indigo-50/50 hover:text-indigo-700"
            >
              <Plus size={14} /> افزودن نماد
            </button>

            <p className="text-xs text-slate-400">
              {trustBadges.length} آیتم — 
              {trustBadges.filter((b) => blockingTrustBadgeIssues(b).length > 0).length} آیتم ناقص (این آیتم‌ها در سایت رندر نمی‌شوند).
            </p>
          </div>
        </CollapsibleCard>

      </div>

      {/* Save Button — همان endpoint مشترک، payload محدود به این تب */}
      <div className="flex items-center justify-end gap-3">
        <Button onClick={handleSave} disabled={saving} loading={saving} loadingText="در حال ذخیره..." variant="primary">
          <Save className="w-3.5 h-3.5" /> ذخیره تغییرات
        </Button>
      </div>

      <ToastContainer toasts={toasts} />
    </div>
  );
}