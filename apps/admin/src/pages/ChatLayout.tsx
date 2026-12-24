import React, { useCallback, useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  MessageCircle,
  Settings,
  BookOpen,
  Loader2,
  RefreshCw,
  Save,
  Plus,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Zap,
  Battery,
  CreditCard,
  Shield,
  TrendingUp,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import KbFaqManager from "../components/kb/KbFaqManager";
import {
  getChatSettings,
  saveChatSettings,
  updateChatSettings,
  getAiUsage,
  testChatConnection,
  type ChatSettings,
  type ChatSettingsPayload,
} from '@/lib/medusa-client';
import { useToast, ToastViewport } from '@/components/ui/Toast';
import {
  BusinessHoursEditor,
  WEEK_DAYS,
  type BusinessHours,
  type WeekDayKey,
} from '@/components/chat/BusinessHoursEditor';

/**
 * ATICO-CHAT-P1 — پوستهٔ تب‌های چت و پشتیبانی.
 *
 * سه تب: گفتگوها / تنظیمات / پایگاه دانش. مسیرها از طریق nested routes
 * با react-router همگام‌اند و تب فعال توسط isActive خود NavLink تعیین
 * می‌شود (تب «گفتگوها» با `end` فقط روی مسیر دقیق فعال می‌ماند).
 *
 * وضعیت اتصال:
 *  - گفتگوها: صفحهٔ پیش‌نمایش موجود (poll ۴ ثانیه‌ای — دست‌نخورده).
 *  - تنظیمات: متصل به GET/POST /admin/chat/settings (S4).
 *  - پایگاه دانش: هنوز متصل نشده است (فقط ساختار بخش را نشان می‌دهد).
 *
 * ارتفاع: با کسر ارتفاع Topbar (4rem) و padding واقعی والد
 * (p-4 sm:p-6 lg:p-8 در AdminLayout) محاسبه شده تا کادر پاسخ بریده
 * نشود و محتوای طولانی داخل خود کادر اسکرول شود.
 */
const TABS = [
  { to: '/chat-preview', label: 'گفتگوها', icon: <MessageCircle className="h-4 w-4" />, end: true },
  { to: '/chat-preview/settings', label: 'تنظیمات', icon: <Settings className="h-4 w-4" />, end: true },
  { to: '/chat-preview/kb', label: 'پایگاه دانش', icon: <BookOpen className="h-4 w-4" />, end: true },
  { to: '/chat-preview/ai', label: 'هوش مصنوعی', icon: <Settings className="h-4 w-4" />, end: true },
];

export function ChatLayout() {
  return (
    <div
      dir="rtl"
      className="flex h-[calc(100vh-6rem)] flex-col overflow-hidden sm:h-[calc(100vh-7rem)] lg:h-[calc(100vh-8rem)]"
    >
      <nav
        aria-label="بخش‌های چت و پشتیبانی"
        className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-slate-200 bg-white px-2"
      >
        {TABS.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              cn(
                'relative inline-flex shrink-0 items-center gap-2 whitespace-nowrap px-4 py-3 text-[13px] font-medium transition-colors',
                isActive ? 'text-orange-700' : 'text-slate-500 hover:text-slate-800'
              )
            }
          >
            {({ isActive }) => (
              <>
                {tab.icon}
                {tab.label}
                <span
                  aria-hidden="true"
                  className={cn(
                    'absolute bottom-0 left-0 right-0 h-0.5 origin-center rounded-full bg-orange-600 transition-transform duration-200',
                    isActive ? 'scale-x-100' : 'scale-x-0'
                  )}
                />
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50">
        <Outlet />
      </div>
    </div>
  );
}

/** S4 — پلتفرم‌های مجاز شبکهٔ اجتماعی (همان لیست سمت سرور). */
const SOCIAL_PLATFORMS = [
  'instagram',
  'telegram',
  'whatsapp',
  'eitaa',
  'bale',
  'rubika',
  'website',
] as const;
type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];

const MAX_TEXT = 1000;
const MAX_SOCIAL = 10;

interface SocialLink {
  platform: SocialPlatform;
  url: string;
}

/** وضعیت فرم — فقط هفت کلید مجاز ارسالی. */
interface SettingsForm {
  is_enabled: boolean;
  welcome_message: string;
  offline_message: string;
  timezone: string;
  contact_phone: string;
  business_hours: BusinessHours | null;
  social_links: SocialLink[];
}

type LoadState = 'loading' | 'error' | 'ready';

/** ساعت‌های کاری از سرور: فقط کلیدهای هفته نگه‌داری می‌شوند؛ کلیدهای
 * اضافی (مثل ai_timeout_sec که در تنظیمات AI ذخیره شده) نادیده
 * گرفته می‌شوند تا تبHours همچنان سالم بماند. */
function cleanBusinessHours(value: unknown): BusinessHours | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).filter(([k]) =>
      WEEK_DAYS.some((d) => d.key === k)
    )
  ) as BusinessHours | null;
}

/** پاسخ سرور ⇐ state فرم (is_open_now عمداً نادیده گرفته می‌شود). */
function toForm(s: ChatSettings): SettingsForm {
  return {
    is_enabled: s.is_enabled !== false,
    welcome_message: s.welcome_message ?? '',
    offline_message: s.offline_message ?? '',
    timezone: s.timezone || 'Asia/Tehran',
    contact_phone: s.contact_phone ?? '',
    business_hours: cleanBusinessHours(s.business_hours),
    social_links: Array.isArray(s.social_links)
      ? s.social_links.slice(0, MAX_SOCIAL).map((l) => ({
          platform: (SOCIAL_PLATFORMS as readonly string[]).includes(l.platform)
            ? (l.platform as SocialPlatform)
            : 'website',
          url: l.url,
        }))
      : [],
  };
}

export function ChatSettingsTab() {
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [loadError, setLoadError] = useState('');
  const [form, setForm] = useState<SettingsForm | null>(null);
  const [initialForm, setInitialForm] = useState<SettingsForm | null>(null);

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [dayErrors, setDayErrors] = useState<Record<string, string>>({});
  const { pushToast } = useToast();

  const hasChanges =
    form && initialForm ? JSON.stringify(form) !== JSON.stringify(initialForm) : false

  const load = async () => {
    setLoadState('loading');
    setLoadError('');
    try {
      const s = await getChatSettings();
      setForm(toForm(s));
      setInitialForm(toForm(s));
      setLoadState('ready');
    } catch (e) {
      setLoadError(
        e instanceof Error && e.message
          ? e.message
          : 'دریافت تنظیمات چت ناموفق بود.'
      );
      setLoadState('error');
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const patch = (p: Partial<SettingsForm>) =>
    setForm((prev) => (prev ? { ...prev, ...p } : prev));

  /**
   * اعتبارسنجی سمت کلاینت قبل از ارسال:
   *  - روزِ enabled: to باید بعد از from باشد (بازهٔ شبانه رد می‌شود)
   *  - url: باید با http/https شروع شود
   * اعتبارسنجی نهایی همچنان با سرور است.
   */
  const validateClient = (f: SettingsForm): Record<string, string> => {
    const errs: Record<string, string> = {};
    if (f.business_hours) {
      for (const d of WEEK_DAYS) {
        const slot = f.business_hours[d.key];
        if (!slot || !slot.enabled) continue;
        if (slot.to <= slot.from) {
          errs[d.key] = 'ساعت پایان باید بعد از ساعت شروع باشد (بازهٔ شبانه مجاز نیست).';
        }
      }
    }
    f.social_links.forEach((l, i) => {
      if (!/^https?:\/\//i.test(l.url.trim())) {
        errs[`social_links.${i}.url`] = 'آدرس باید با http:// یا https:// شروع شود.';
      }
    });
    return errs;
  };

  const onSave = async () => {
    if (!form || saving) return;
    setFormError('');
    setSavedMsg('');
    setDayErrors({});

    const clientErrs = validateClient(form);
    if (Object.keys(clientErrs).length > 0) {
      const fe: Record<string, string> = {};
      const de: Record<string, string> = {};
      for (const [k, v] of Object.entries(clientErrs)) {
        if (k.startsWith('social_links.')) fe[k] = v;
        else de[k] = v;
      }
      setFieldErrors(fe);
      setDayErrors(de);
      return;
    }

    // دقیقاً هفت کلید — بدون id/created_at/updated_at/is_open_now.
    const payload: ChatSettingsPayload = {
      is_enabled: form.is_enabled,
      welcome_message: form.welcome_message.trim() || null,
      offline_message: form.offline_message.trim() || null,
      timezone: form.timezone.trim() || 'Asia/Tehran',
      business_hours: form.business_hours as Record<string, unknown> | null,
      contact_phone: form.contact_phone.trim() || null,
      social_links: form.social_links.map((l) => ({
        platform: l.platform,
        url: l.url.trim(),
      })),
    };

    setSaving(true);
    try {
      const saved = await saveChatSettings(payload);
      setForm(toForm(saved));
      setSavedMsg('ذخیره شد');
      setFieldErrors({});
      setDayErrors({});
    } catch (e) {
      const err = e as Error & {
        status?: number;
        errors?: Array<{ path: string; message: string }>;
      };
      if (err.status === 400 && Array.isArray(err.errors) && err.errors.length > 0) {
        const fe: Record<string, string> = {};
        const de: Record<string, string> = {};
        const unknowns: string[] = [];
        for (const issue of err.errors) {
          const path = issue.path || '';
          if (path === '') unknowns.push(issue.message);
          else if (path.startsWith('business_hours.')) de[path.split('.')[1] ?? ''] = issue.message;
          else if (path.startsWith('social_links.')) fe[path] = issue.message;
          else if (['welcome_message', 'offline_message', 'timezone', 'contact_phone'].includes(path))
            fe[path] = issue.message;
          else unknowns.push(issue.message);
        }
        setFieldErrors(fe);
        setDayErrors(de);
        setFormError(unknowns.length > 0 ? unknowns.join(' | ') : '');
        const firstIssue = err.errors[0]
        pushToast(
          firstIssue
            ? `${firstIssue.path}: ${firstIssue.message}`
            : 'خطای اعتبارسنجی تنظیمات',
          'error'
        );
      } else {
        setFormError(err.message || 'ذخیرهٔ تنظیمات ناموفق بود؛ دوباره تلاش کنید.');
      }
    } finally {
      setSaving(false);
    }
  };

  // ── حالت بارگذاری ──────────────────────────────────────────────────
  if (loadState === 'loading') {
    return (
      <div className="mx-auto flex max-w-3xl flex-col items-center gap-3 p-4 text-slate-500 sm:p-6">
        <Loader2 className="h-6 w-6 animate-spin text-orange-600" />
        <p className="text-[13px]">در حال دریافت تنظیمات…</p>
      </div>
    );
  }

  // ── حالت خطا (با دکمهٔ تلاش مجدد؛ بدون لودینگ بی‌پایان) ──────────
  if (loadState === 'error' || !form) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 p-4 sm:p-6">
        <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-700">
            <AlertTriangle className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[13.5px] font-bold text-red-800">
              دریافت تنظیمات چت ناموفق بود
            </p>
            <p className="mt-1 text-[12.5px] leading-relaxed text-red-700">
              {loadError || 'خطای ارتباط با سرور.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2 text-[13px] font-bold text-white transition-colors hover:bg-orange-700"
        >
          <RefreshCw className="h-4 w-4" />
          تلاش مجدد
        </button>
      </div>
    );
  }

  const f = form;

  // ── فرم ────────────────────────────────────────────────────────────
  return (
    <div className="mx-auto max-w-3xl space-y-5 p-4 sm:p-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900">تنظیمات چت و پشتیبانی</h2>
        <p className="mt-1 text-[12.5px] leading-relaxed text-slate-500">
          پیکربندی فعال‌سازی چت، پیام خوش‌آمد، ساعات کاری و مسیرهای ارجاع به کارشناس.
        </p>
      </div>

      {/* خطای کلی ذخیره (path نامشخص) */}
      {formError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-[12.5px] font-medium text-red-700"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{formError}</span>
        </div>
      )}

      {/* فعال/غیرفعال */}
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white shadow-sm p-4">
        <div>
          <p className="text-[13.5px] font-bold text-slate-800">فعال بودن چت</p>
          <p className="mt-0.5 text-[12px] text-slate-500">
            چت پشتیبانی روی سایت نمایش داده شود یا نه.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={f.is_enabled}
          onClick={() => patch({ is_enabled: !f.is_enabled })}
          className={cn(
            'relative h-6 w-11 shrink-0 rounded-full transition-colors',
            f.is_enabled ? 'bg-orange-600' : 'bg-slate-300'
          )}
        >
          <span
            className={cn(
              'absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all',
              f.is_enabled ? 'right-0.5' : 'right-5.5'
            )}
            style={{ right: f.is_enabled ? '2px' : '22px' }}
          />
        </button>
      </div>

      {/* پیام خوش‌آمد / خارج از ساعت */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm p-4 sm:p-5">
        <label className="text-[13.5px] font-bold text-slate-800" htmlFor="chat-welcome">
          پیام خوش‌آمد خودکار
        </label>
        <textarea
          id="chat-welcome"
          value={f.welcome_message}
          onChange={(e) => patch({ welcome_message: e.target.value.slice(0, MAX_TEXT) })}
          rows={3}
          maxLength={MAX_TEXT}
          placeholder="متن پیام خوش‌آمد…"
          className={cn(
            'mt-2 w-full resize-y rounded-xl border bg-white px-3 py-2 text-[13px] leading-relaxed text-slate-800 placeholder:text-slate-400',
            fieldErrors.welcome_message ? 'border-red-300' : 'border-slate-200'
          )}
        />
        <div className="mt-1 flex items-center justify-between gap-2">
          <span className="text-[11.5px] text-red-600">{fieldErrors.welcome_message}</span>
          <span className="shrink-0 text-[11px] text-slate-400" dir="ltr">
            {f.welcome_message.length}/{MAX_TEXT}
          </span>
        </div>
        <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">
          در حباب ویجت در ساعت کاری نمایش داده می‌شود.
        </p>

        <label className="mt-4 block text-[13.5px] font-bold text-slate-800" htmlFor="chat-offline">
          پیام خارج از ساعت کاری
        </label>
        <textarea
          id="chat-offline"
          value={f.offline_message}
          onChange={(e) => patch({ offline_message: e.target.value.slice(0, MAX_TEXT) })}
          rows={3}
          maxLength={MAX_TEXT}
          placeholder="متنی که خارج از ساعات کاری نمایش داده می‌شود…"
          className={cn(
            'mt-2 w-full resize-y rounded-xl border bg-white px-3 py-2 text-[13px] leading-relaxed text-slate-800 placeholder:text-slate-400',
            fieldErrors.offline_message ? 'border-red-300' : 'border-slate-200'
          )}
        />
        <div className="mt-1 flex items-center justify-between gap-2">
          <span className="text-[11.5px] text-red-600">{fieldErrors.offline_message}</span>
          <span className="shrink-0 text-[11px] text-slate-400" dir="ltr">
            {f.offline_message.length}/{MAX_TEXT}
          </span>
        </div>
        <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">
          در حباب ویجت خارج از ساعت کاری نمایش داده می‌شود.
        </p>
      </div>

      {/* منطقهٔ زمانی / شماره تماس */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="text-[13.5px] font-bold text-slate-800" htmlFor="chat-tz">
              منطقهٔ زمانی
            </label>
            <input
              id="chat-tz"
              type="text"
              dir="ltr"
              value={f.timezone}
              onChange={(e) => patch({ timezone: e.target.value })}
              placeholder="Asia/Tehran"
              className={cn(
                'mt-2 w-full rounded-xl border bg-white px-3 py-2 text-[13px] text-slate-800 placeholder:text-slate-400',
                fieldErrors.timezone ? 'border-red-300' : 'border-slate-200'
              )}
            />
            <p className="mt-1 min-h-[16px] text-[11.5px] text-red-600">
              {fieldErrors.timezone}
            </p>
          </div>
          <div>
            <label className="text-[13.5px] font-bold text-slate-800" htmlFor="chat-phone">
              شماره تماس (ارجاع به کارشناس)
            </label>
            <input
              id="chat-phone"
              type="text"
              dir="ltr"
              value={f.contact_phone}
              onChange={(e) => patch({ contact_phone: e.target.value })}
              placeholder="0218888888"
              className={cn(
                'mt-2 w-full rounded-xl border bg-white px-3 py-2 text-[13px] text-slate-800 placeholder:text-slate-400',
                fieldErrors.contact_phone ? 'border-red-300' : 'border-slate-200'
              )}
            />
            <p className="mt-1 min-h-[16px] text-[11.5px] text-red-600">
              {fieldErrors.contact_phone}
            </p>
          </div>
        </div>
      </div>

      {/* شبکه‌های اجتماعی */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h3 className="text-[14px] font-bold text-slate-800">شبکه‌های اجتماعی</h3>
          <button
            type="button"
            onClick={() =>
              patch({
                social_links: [
                  ...f.social_links,
                  { platform: 'instagram' as SocialPlatform, url: '' },
                ],
              })
            }
            disabled={f.social_links.length >= MAX_SOCIAL}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[12.5px] font-medium text-slate-600 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            افزودن لینک
          </button>
        </div>

        {f.social_links.length === 0 ? (
          <p className="rounded-xl bg-slate-50 px-3 py-3 text-[12.5px] text-slate-500">
            موردی ثبت نشده است.
          </p>
        ) : (
          <ul className="space-y-3">
            {f.social_links.map((link, i) => {
              const urlError = fieldErrors[`social_links.${i}.url`];
              return (
                <li
                  key={i}
                  className="grid grid-cols-1 gap-2 sm:grid-cols-[140px_1fr_auto] sm:items-start"
                >
                  <select
                    value={link.platform}
                    aria-label="پلتفرم"
                    onChange={(e) => {
                      const next = [...f.social_links];
                      next[i] = { ...next[i], platform: e.target.value as SocialPlatform };
                      patch({ social_links: next });
                    }}
                    className="rounded-xl border border-slate-200 bg-white px-2 py-2 text-[13px] text-slate-800"
                  >
                    {SOCIAL_PLATFORMS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                  <div>
                    <input
                      type="url"
                      dir="ltr"
                      value={link.url}
                      aria-label={`آدرس ${link.platform}`}
                      placeholder="https://…"
                      onChange={(e) => {
                        const next = [...f.social_links];
                        next[i] = { ...next[i], url: e.target.value };
                        patch({ social_links: next });
                      }}
                      className={cn(
                        'w-full rounded-xl border bg-white px-3 py-2 text-[13px] text-slate-800 placeholder:text-slate-400',
                        urlError ? 'border-red-300' : 'border-slate-200'
                      )}
                    />
                    {urlError && (
                      <p className="mt-1 text-[11.5px] font-medium text-red-600">{urlError}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label={`حذف لینک ${i + 1}`}
                    onClick={() =>
                      patch({ social_links: f.social_links.filter((_, j) => j !== i) })
                    }
                    className="justify-self-start rounded-xl border border-slate-200 p-2 text-slate-400 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 sm:self-center"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-2 text-[11.5px] text-slate-400">
          حداکثر {MAX_SOCIAL} لینک — آدرس باید با http:// یا https:// شروع شود.
        </p>
      </div>

      {/* ساعات کاری */}
      <BusinessHoursEditor
        value={f.business_hours}
        onChange={(next) => patch({ business_hours: next })}
        errorByDay={dayErrors}
        disabled={saving}
      />
    </div>
  );
}






export function ChatKbTab() {
  return <KbFaqManager />;
}

/** Faz ۴ — تب تنظیمات هوش مصنوعی در پنل ادمین. */
export function AiSettingsTab() {
  const { pushToast, toasts } = useToast();
  const [settings, setSettings] = useState<ChatSettings | null>(null);
  const [usage, setUsage] = useState<{
    today: { requests: number; tokens: number; cost_toman: number };
    month: { requests: number; tokens: number; cost_toman: number };
    limit_type: string;
    daily_cap: number;
    monthly_cap: number;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [testState, setTestState] = useState<{ running: boolean; ok: boolean | null; message: string; latency_ms: number; model?: string } | null>(null);
  const [customModel, setCustomModel] = useState("");
  const [selectModel, setSelectModel] = useState("");

  const load = async () => {
    setLoadError("");
    try {
      const s = await getChatSettings();
      setSettings(s);
    } catch (e) {
      setLoadError(
        e instanceof Error && e.message ? e.message : "دریافت تنظیمات ناموفق بود."
      );
    }
    try {
      const u = await getAiUsage();
      setUsage(u);
    } catch {
      setUsage({
        today: { requests: 0, tokens: 0, cost_toman: 0 },
        month: { requests: 0, tokens: 0, cost_toman: 0 },
        limit_type: "toman",
        daily_cap: 0,
        monthly_cap: 0,
      });
    }
  };

  const DEFAULT_MAX_TOKENS = 350;
  const DEFAULT_TEMPERATURE = 0.4;
  const DEFAULT_DELAY = 20;

  useEffect(() => {
    void load();
  }, []);

  /** مقدار پیش‌فرض اگر null یا undefined */
  const defNum = (v: number | null | undefined, d: number): number =>
    typeof v === "number" ? v : d;

  const aiEnabled =
    settings?.ai_enabled === undefined || settings?.ai_enabled === null
      ? true
      : settings.ai_enabled !== false;
  const modelVal = settings?.ai_model ?? "";
  const baseUrlVal = settings?.ai_base_url ?? "";

  const PRESET_MODELS = ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini"];
  const effectiveModel = selectModel || modelVal;
  const isCustomModel = effectiveModel === "__custom__" || (effectiveModel && !PRESET_MODELS.includes(effectiveModel));
  const systemPromptVal = settings?.ai_system_prompt ?? "";
  const maxTokens = defNum(settings?.ai_max_tokens, DEFAULT_MAX_TOKENS);
  const temperature = defNum(settings?.ai_temperature, DEFAULT_TEMPERATURE);
  const delaySec = defNum(settings?.ai_reply_delay_seconds, DEFAULT_DELAY);
  const capType = settings?.ai_cap_type ?? "toman";
  const capDaily = settings?.ai_cap_daily ?? 0;
  const capMonthly = settings?.ai_cap_monthly ?? 0;
  const hasApiKey = settings?.has_api_key ?? false;

  const reqToday = usage?.today?.requests ?? 0;
  const tokToday = usage?.today?.tokens ?? 0;
  const costToday = usage?.today?.cost_toman ?? 0;
  const reqMonth = usage?.month?.requests ?? 0;
  const tokMonth = usage?.month?.tokens ?? 0;
  const costMonth = usage?.month?.cost_toman ?? 0;
  const limitType = usage?.limit_type ?? "toman";
  const dailyCap = usage?.daily_cap ?? 0;
  const monthlyCap = usage?.monthly_cap ?? 0;

  const pctUsed = monthlyCap > 0 ? Math.min(100, Math.round((tokMonth / monthlyCap) * 100)) : 0;

  const thousandSep = (n: number) => n.toLocaleString("fa-IR");

  const hasChanges = () => {
    if (!settings) return false;
    return (
      settings.ai_enabled !== aiEnabled ||
      settings.ai_model !== (isCustomModel && customModel ? customModel : modelVal) ||
      settings.ai_base_url !== baseUrlVal ||
      settings.ai_system_prompt !== systemPromptVal ||
      settings.ai_max_tokens !== maxTokens ||
      settings.ai_temperature !== temperature ||
      settings.ai_cap_type !== capType ||
      settings.ai_cap_daily !== capDaily ||
      settings.ai_cap_monthly !== capMonthly ||
      settings.ai_reply_delay_seconds !== delaySec
    );
  };

  const handleSave = async () => {
    if (!settings) return;
    setSaving(true);
    setTestState(null);
    try {
      // whitelist: فقط فیلدهای قابل‌ویرایش این تب (بدون id/usage/has_api_key/created_at/updated_at)
      const payload: Partial<ChatSettingsPayload> = {
        ai_enabled: aiEnabled,
        ai_model: isCustomModel && customModel ? customModel : modelVal || null,
        ai_base_url: baseUrlVal || null,
        ai_system_prompt: systemPromptVal || null,
        ai_max_tokens: maxTokens,
        ai_temperature: temperature,
        ai_cap_type: capType,
        ai_cap_daily: capDaily,
        ai_cap_monthly: capMonthly,
        ai_reply_delay_seconds: delaySec,
      };
      // لاگ نام و تایپ فیلدهای ارسالی (مقادیر حساس لاگ نمی‌شوند)
      console.log(
        "[chat] handleSave payload keys/types:",
        Object.fromEntries(
          Object.entries(payload).map(([k, v]) => [k, v == null ? "null" : typeof v])
        )
      );
      const saved = await updateChatSettings(payload);
      setSettings(saved);
      pushToast("تنظیمات ذخیره شد", "success");
      try {
        const u = await getAiUsage();
        setUsage(u);
      } catch {}
    } catch (e) {
      const err = e as Error & {
        errors?: Array<{ path: Array<string | number>; message: string }>;
      };
      if (Array.isArray(err.errors) && err.errors.length > 0) {
        pushToast(
          err.errors
            .map((iss) => `${(iss.path ?? []).join(".") || "•"}: ${iss.message}`)
            .join(" ، "),
          "error"
        );
      } else {
        pushToast(
          e instanceof Error && e.message ? e.message : "ذخیرهٔ تنظیمات ناموفق بود.",
          "error"
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTestState({ running: true, ok: null, message: "", latency_ms: 0 });
    try {
      const r = await testChatConnection({
        model: modelVal || undefined,
        baseUrl: baseUrlVal || undefined,
        systemPrompt: systemPromptVal || undefined,
      });
      setTestState({ running: false, ok: r.ok, message: r.message, latency_ms: r.latency_ms, model: r.model });
    } catch (e) {
      setTestState({
        running: false,
        ok: false,
        message: e instanceof Error && e.message ? e.message : "تست اتصال ناموفق بود.",
        latency_ms: 0,
      });
    }
  };

  if (loadError) {
    return (
      <div className="max-w-full p-6 space-y-6 dir-rtl">
        <h2 className="text-lg font-semibold text-slate-800">تنظیمات هوش مصنوعی</h2>
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4">
          <p className="text-sm text-red-700">{loadError}</p>
        </div>
        <ToastViewport toasts={toasts} />
      </div>
    );
  }

  if (!settings) {
    return (
      <div className="max-w-full p-6 space-y-6 dir-rtl">
        <h2 className="text-lg font-semibold text-slate-800">تنظیمات هوش مصنوعی</h2>
        <div className="flex max-w-md flex-col items-center justify-center gap-3 p-4 text-slate-500">
          <Loader2 className="h-6 w-6 animate-spin text-orange-600" />
          <p className="text-[13px]">در حال دریافت تنظیمات…</p>
        </div>
        <ToastViewport toasts={toasts} />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto p-6 dir-rtl">
      <h2 className="text-lg font-semibold text-slate-800 mb-2">تنظیمات هوش مصنوعی</h2>
      <p className="text-sm text-slate-500 mb-6">
        پیکربندی پاسخگوی خودکار AI. کلید API فقط در محیط اجرا (env) نگهداری می‌شود و در پنل نمایش داده نمی‌شود.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

        {/*── کارت ۱: وضعیت ──*/}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-800 mb-3 flex items-center gap-2">
            <div className="h-5 w-5 rounded-full border border-slate-300 flex items-center justify-center text-[10px]">1</div>
            وضعیت
          </h3>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <p className="text-xs text-slate-500 mb-0">پاسخ خودکار AI</p>
              <button
                type="button"
                role="switch"
                aria-checked={aiEnabled}
                onClick={() => setSettings((prev) => prev ? { ...prev, ai_enabled: !aiEnabled } : prev)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 transition-colors focus:outline-none focus:ring-2 ${aiEnabled ? "border-indigo-600 focus:ring-indigo-600/40" : "border-slate-300 focus:ring-slate-300/40"}`}
              >
                <span className={`inline-block h-4 w-4 rounded-full bg-white shadow ring-0 transition-transform ${aiEnabled ? "translate-x-5" : "translate-x-0.5"}`} />
              </button>
              <span className={`text-sm font-medium ${aiEnabled ? "text-indigo-700" : "text-slate-600"}`}>
                {aiEnabled ? "فعال" : "غیرفعال"}
              </span>
            </div>
            <div className="text-right">
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold ${hasApiKey ? "bg-green-100 text-green-700 border border-green-200" : "bg-red-100 text-red-700 border border-red-200"}`}>
                {hasApiKey ? "کلید متصل ✓" : "کلید تنظیم نشده"}
              </span>
            </div>
          </div>
        </div>

        {/*── کارت ۲: مدل و اتصال ──*/}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-800 mb-3 flex items-center gap-2">
            <div className="h-5 w-5 rounded-full border border-slate-300 flex items-center justify-center text-[10px]">2</div>
            مدل و اتصال
          </h3>
        <div className="space-y-4">
          <div>
            <label className="text-sm font-medium text-slate-700 block mb-1">مدل</label>
            <div className="relative">
              <select
                value={effectiveModel}
                onChange={(e) => {
                  const v = e.target.value;
                  setSelectModel(v);
                  if (v === "__custom__") {
                    setCustomModel("");
                    setSettings((prev) => prev ? { ...prev, ai_model: null } : prev);
                  } else {
                    setCustomModel("");
                    setSettings((prev) => prev ? { ...prev, ai_model: v || null } : prev);
                  }
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-800 pr-10"
              >
                {PRESET_MODELS.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
                <option value="__custom__">سفارشی…</option>
              </select>
            </div>
            {isCustomModel && (
              <div className="mt-2">
                <input
                  type="text"
                  placeholder="نام مدل سفارشی (مثلاً gpt-4o-mini)"
                  value={customModel}
                  onChange={(e) => {
                    const v = e.target.value;
                    setCustomModel(v);
                    setSettings((prev) => prev ? { ...prev, ai_model: v || null } : prev);
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-800"
                />
              </div>
            )}
          </div>
          <div>
            <label className="text-sm font-medium text-slate-700 block mb-1">Base URL</label>
            <input
              type="url"
              dir="ltr"
              value={baseUrlVal}
              onChange={(e) => setSettings((prev) => prev ? { ...prev, ai_base_url: e.target.value || null } : prev)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-800"
              placeholder="https://api.avalai.ir/v1"
            />
          </div>
        </div>
        </div>

        {/*── کارت ۳: رفتار ──*/}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-800 mb-3 flex items-center gap-2">
            <div className="h-5 w-5 rounded-full border border-slate-300 flex items-center justify-center text-[10px]">3</div>
            رفتار
          </h3>
          <div className="space-y-4">
          <div>
            <label className="text-sm font-medium text-slate-700 block mb-1 flex justify-between">
              System Prompt
              <span className="text-[11px] text-slate-400 font-normal">{systemPromptVal.length} / 5000</span>
            </label>
            <textarea
              rows={4}
              value={systemPromptVal}
              onChange={(e) => setSettings((prev) => prev ? { ...prev, ai_system_prompt: e.target.value || null } : prev)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-800"
              placeholder="مشاور فروش مؤدب و گرم آتیکو مارکت..."
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-sm font-medium text-slate-700">خلاقیت پاسخ (temperature)</label>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                {temperature.toFixed(1)}
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.1"
              value={temperature}
              onChange={(e) => setSettings((prev) => prev ? { ...prev, ai_temperature: Number(e.target.value) } : prev)}
              className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium text-slate-700 block mb-1">max_tokens (۵۰ تا ۱۰۰۰)</label>
              <input
                type="number"
                min="50"
                max="1000"
                value={maxTokens}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setSettings((prev) => prev ? { ...prev, ai_max_tokens: Number.isNaN(v) || v < 50 ? 50 : v > 1000 ? 1000 : v } : prev);
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-800 dir-ltr"
              />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-700 block mb-1">تاخیر پاسخ (ثانیه)</label>
              <input
                type="number"
                min="0"
                value={delaySec}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setSettings((prev) => prev ? { ...prev, ai_reply_delay_seconds: Number.isNaN(v) ? 0 : v } : prev);
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-800 dir-ltr"
              />
            </div>
          </div>
        </div>
        </div>

        {/*── کارت ۴: بودجه ──*/}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-800 mb-3 flex items-center gap-2">
            <div className="h-5 w-5 rounded-full border border-slate-300 flex items-center justify-center text-[10px]">4</div>
            بودجه
          </h3>
          <div className="space-y-4">
          <label className="text-sm font-medium text-slate-700 block mb-1">نوع سقف</label>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setSettings((prev) => prev ? { ...prev, ai_cap_type: "toman" } : prev)}
              className={`rounded-xl border px-3 py-2 text-[13px] font-medium transition-colors ${capType === "toman" ? "bg-orange-50 border-orange-200 text-orange-700" : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"}`}
            >
              تومان
            </button>
            <button
              type="button"
              onClick={() => setSettings((prev) => prev ? { ...prev, ai_cap_type: "tokens" } : prev)}
              className={`rounded-xl border px-3 py-2 text-[13px] font-medium transition-colors ${capType === "tokens" ? "bg-blue-50 border-blue-200 text-blue-700" : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"}`}
            >
              توکن
            </button>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium text-slate-700 block mb-1">سقف روزانه</label>
              <input
                type="number"
                min="0"
                value={capDaily}
                onChange={(e) => setSettings((prev) => prev ? { ...prev, ai_cap_daily: Number(e.target.value) || 0 } : prev)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-800 dir-ltr"
              />
              <p className="text-[11px] text-slate-400">تومان</p>
            </div>
            <div>
              <label className="text-sm font-medium text-slate-700 block mb-1">سقف ماهانه</label>
              <input
                type="number"
                min="0"
                value={capMonthly}
                onChange={(e) => setSettings((prev) => prev ? { ...prev, ai_cap_monthly: Number(e.target.value) || 0 } : prev)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-800 dir-ltr"
              />
              <p className="text-[11px] text-slate-400">تومان</p>
            </div>
          </div>
        </div>
        </div>

        {/*── گزارش مصرف ──*/}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm md:col-span-2">
          <h3 className="text-sm font-semibold text-slate-800 mb-3 flex items-center gap-2">
            <div className="h-5 w-5 rounded-full border border-slate-300 flex items-center justify-center text-[10px]">5</div>
            گزارش مصرف
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-sm mb-6">
          <div className="bg-slate-50 rounded-xl p-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] text-slate-400">درخواست امروز</p>
                <p className="text-2xl font-bold text-slate-800">{reqToday === 0 ? "۰" : reqToday.toLocaleString("fa-IR")}</p>
              </div>
              <Zap className="h-5 w-5 text-indigo-600" />
            </div>
          </div>
          <div className="bg-slate-50 rounded-xl p-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] text-slate-400">توکن امروز</p>
                <p className="text-2xl font-bold text-slate-800">{tokToday === 0 ? "۰" : tokToday.toLocaleString("fa-IR")}</p>
              </div>
              <Battery className="h-5 w-5 text-indigo-600" />
            </div>
          </div>
          <div className="bg-slate-50 rounded-xl p-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] text-slate-400">توکن این ماه</p>
                <p className="text-2xl font-bold text-slate-800">{tokMonth === 0 ? "۰" : tokMonth.toLocaleString("fa-IR")}</p>
              </div>
              <TrendingUp className="h-5 w-5 text-indigo-600" />
            </div>
          </div>
          <div className="bg-slate-50 rounded-xl p-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] text-slate-400">هزینه تخمینی (تومان)</p>
                <p className="text-2xl font-bold text-slate-800">{costToday === 0 ? "۰" : costToday.toLocaleString("fa-IR")}</p>
              </div>
              <CreditCard className="h-5 w-5 text-indigo-600" />
            </div>
          </div>
          <div className="bg-slate-50 rounded-xl p-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] text-slate-400">حدظرفیت ماهانه</p>
                <p className="text-2xl font-bold text-slate-800">{monthlyCap > 0 ? monthlyCap.toLocaleString("fa-IR") : "بدون سقف"}</p>
              </div>
              <Shield className="h-5 w-5 text-indigo-600" />
            </div>
          </div>
        </div>
        <div className="mt-4">
          <div className="flex justify-between mb-1">
            <span className="text-xs text-slate-500">مصرف از سقف ماهانه</span>
            <span className={`text-xs font-mono font-bold ${pctUsed < 70 ? "text-green-600" : pctUsed < 90 ? "text-yellow-600" : "text-red-600"}`}>
              {pctUsed}%
            </span>
          </div>
          <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-500 ${pctUsed < 70 ? "bg-green-500" : pctUsed < 90 ? "bg-yellow-500" : "bg-red-500"}`}
              style={{ width: `${pctUsed}%` }}
            />
          </div>
          {monthlyCap > 0 ? (
            <p className="text-[11px] text-slate-400 mt-1">{tokMonth.toLocaleString("fa-IR")} از {monthlyCap.toLocaleString("fa-IR")} تومان</p>
          ) : (
            <p className="text-[11px] text-slate-400 mt-1">بدون سقف</p>
          )}
        </div>
        </div>

        {/*── تست اتصال ──*/}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm md:col-span-2">
          <h3 className="text-sm font-semibold text-slate-800 mb-3 flex items-center gap-2">
            <div className="h-5 w-5 rounded-full border border-slate-300 flex items-center justify-center text-[10px]">6</div>
            تست اتصال
          </h3>
        <button
          type="button"
          onClick={handleTest}
          disabled={testState?.running || saving}
          className={`w-full flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors ${
            testState?.running
              ? "border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed"
              : "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
          }`}
        >
          {testState?.running ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <span>تست اتصال به AI</span>
          )}
        </button>
        {testState && !testState.running && (
          <div className={`mt-3 p-2.5 rounded-xl text-xs font-medium flex items-center gap-2 ${
            testState.ok ? "bg-green-50 text-green-700 border border-green-100" : "bg-red-50 text-red-700 border border-red-100"
          }`}>
            {testState.ok ? <span className="h-3 w-3 rounded-full bg-green-600" /> : <span className="h-3 w-3 rounded-full bg-red-600" />}
            <span>{testState.message}</span>
            {testState.latency_ms > 0 && <span className={`ml-auto text-slate-400 font-mono ${testState.latency_ms < 1500 ? "text-green-600" : testState.latency_ms < 3000 ? "text-yellow-600" : "text-red-600"}`}>
              {testState.latency_ms}ms
            </span>}
          </div>
        )}
      </div>

        {/*── دکمهٔ ذخیره چسبنده ──*/}
        <div className="sticky bottom-0 z-20 flex justify-center pt-4 pb-4 backdrop-blur bg-white/90 border-t border-slate-200">
          <div className={cn(
            "inline-flex items-center gap-3 rounded-xl border px-5 py-2.5 text-sm font-medium transition-colors",
            saving || !hasChanges()
              ? "bg-slate-200 text-slate-400 cursor-not-allowed border-slate-200"
              : "bg-indigo-600 text-white hover:bg-indigo-700 border-indigo-600"
          )}>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || !hasChanges()}
              className="flex items-center gap-2 px-3 py-2"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <span>ذخیره تنظیمات</span>
              )}
            </button>
            {!saving && hasChanges() && (
              <span className="text-[11px] font-medium text-indigo-700">تغییرات ذخیره نشده</span>
            )}
          </div>
        </div>
      </div>

      <ToastViewport toasts={toasts} />
    </div>
  );
}
/** سادهٔ ErrorBoundary برای تب هوش مصنوعی: هر خطای رندر ⇒ پیام فارسی,
 * نه صفحه سفید. */
export class AiSettingsErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      const message =
        this.state.error instanceof Error ? this.state.error.message : String(this.state.error);
      return (
        <div dir="rtl" className="flex min-h-[60vh] items-center justify-center bg-slate-50 p-6">
          <div className="w-full max-w-md rounded-2xl border border-orange-200 bg-white p-6 shadow-sm">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50">
              <AlertTriangle className="h-5 w-5 text-orange-500" />
            </div>
            <h2 className="text-base font-extrabold text-slate-900">
              خطا در بارگذاری تنظیمات هوش مصنوعی
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              تب تنظیمات AI با خطا مواجه شد. صفحه را تازه کنید؛ اگر تکرار شد، با پشتیبانی تماس بگیرید.
            </p>
            <pre dir="ltr" className="mt-3 overflow-x-auto rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-orange-600">
              {message}
            </pre>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default ChatLayout;
