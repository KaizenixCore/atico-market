// ─── G50 — تب رویدادها و پترن‌ها (قلب کار) ────────────────────────────────────
import React, { useState } from 'react';
import { RefreshCw, Send, ClipboardList, ChevronDown, ChevronUp, Copy, ListChecks, AlertCircle } from 'lucide-react';
import { Card, Button, Toggle, EmptyState } from './ui';
import { fetchPatterns } from '@/lib/medusa-client';
import type { SmsEventDef, ToastType } from '@/lib/sms/types';

interface FetchedPattern {
  code: string;
  message: string;
  statusFa?: string;
  /** G51 — ممکن است رشته، آبجکت {name,type,len} یا هر شکل دیگری باشد؛ همیشه با varLabel رندر شود */
  variables?: unknown[];
}

/** G51 — Guard: هر شکل داده‌ای را به رشتهٔ قابل‌رندر تبدیل می‌کند (جلوگیری از React error #31) */
function varLabel(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    for (const key of ['name', 'key', 'variable', 'title', 'code']) {
      const candidate = obj[key];
      if (typeof candidate === 'string' && candidate.trim() !== '') return candidate.trim();
    }
    try {
      return JSON.stringify(value);
    } catch {
      return '';
    }
  }
  return '';
}

export function EventsTab({
  events,
  onPatchEvent,
  onTestEvent,
  testingKey,
  providerId,
  notify,
}: {
  events: SmsEventDef[];
  onPatchEvent: (key: string, patch: Partial<SmsEventDef>) => void;
  onTestEvent: (key: string) => void;
  testingKey: string | null;
  providerId: string;
  notify: (message: string, type: ToastType) => void;
}) {
  const [fetching, setFetching] = useState(false);
  const [patterns, setPatterns] = useState<FetchedPattern[] | null>(null);
  const [showList, setShowList] = useState(false);

  const handleFetch = async () => {
    setFetching(true);
    try {
      const result = await fetchPatterns();
      if (result.success && result.patterns) {
        setPatterns(result.patterns);
        setShowList(true);
        notify(`${result.patterns.length} پترن فعال از IPPanel دریافت شد.`, 'success');
      } else {
        notify(result.message || 'خطا در دریافت پترن‌ها', 'error');
      }
    } finally {
      setFetching(false);
    }
  };

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      notify('کد پترن کپی شد. برای اعمال، در ردیف رویداد جای‌گذاری کنید.', 'info');
    } catch {
      notify('کپی خودکار ممکن نشد؛ کد را دستی انتخاب کنید.', 'warning');
    }
  };

  return (
    <div className="space-y-5">
      <Card
        title="رویدادهای پیامک"
        subtitle="کد پترن هر رویداد را تنظیم، فعال/غیرفعال و تست کنید"
        icon={<ClipboardList className="w-5 h-5" />}
        actions={
          <Button
            variant="outline"
            size="sm"
            ariaLabel="دریافت پترن‌ها از آی‌پی‌پنل"
            loading={fetching}
            onClick={handleFetch}
            disabled={providerId !== 'ippanel'}
          >
            <RefreshCw className="w-3.5 h-3.5" /> دریافت پترن‌ها از IPPanel
          </Button>
        }
      >
        {providerId !== 'ippanel' && (
          <div className="mb-4 flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-100 px-3.5 py-2.5 text-xs text-amber-800">
            <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
            دریافت فهرست پترن‌ها فقط وقتی IPPanel ارائه‌دهندهٔ فعال است ممکن است.
          </div>
        )}

        {/* فهرست پترن‌های دریافتی — نمایش و انتخاب دستی (بدون overwrite خودکار) */}
        {showList && patterns && (
          <div className="mb-4 rounded-xl border border-slate-100 bg-slate-50/60">
            <button
              type="button"
              onClick={() => setShowList((v) => !v)}
              aria-label="نمایش یا بستن فهرست پترن‌های دریافتی"
              className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm font-medium text-slate-700"
            >
              <span className="inline-flex items-center gap-2">
                <ListChecks className="w-4 h-4 text-indigo-600" />
                پترن‌های دریافت‌شده ({patterns.length})
              </span>
              {showList ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            <div className="px-3.5 pb-3.5 space-y-2 max-h-72 overflow-y-auto">
              {patterns.length === 0 ? (
                <EmptyState title="پترنی یافت نشد" description="در پنل IPPanel پترن فعالی ثبت نشده است." />
              ) : (
                patterns.map((p) => (
                  <div
                    key={p.code}
                    className="flex items-start justify-between gap-3 rounded-lg bg-white border border-slate-100 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-xs text-slate-800" dir="ltr">
                        {p.code}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{p.message}</p>
                      {Array.isArray(p.variables) && p.variables.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {p.variables.map((v, index) => {
                            const label = varLabel(v);
                            if (!label) return null;
                            return (
                              <span
                                key={`${label}-${index}`}
                                className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-mono text-slate-600"
                                dir="ltr"
                              >
                                {label}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    <Button variant="ghost" size="sm" ariaLabel={`کپی کد پترن ${p.code}`} onClick={() => copyCode(p.code)}>
                      <Copy className="w-3.5 h-3.5" /> کپی
                    </Button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* دسکتاپ: جدول */}
        <div className="hidden md:block">
          <div className="overflow-hidden rounded-xl border border-slate-100">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="text-right font-medium px-3 py-2.5">عنوان رویداد</th>
                  <th className="text-right font-medium px-3 py-2.5 w-56">کد پترن</th>
                  <th className="text-right font-medium px-3 py-2.5">متغیرها</th>
                  <th className="text-center font-medium px-3 py-2.5 w-20">فعال</th>
                  <th className="text-center font-medium px-3 py-2.5 w-24">تست</th>
                </tr>
              </thead>
              <tbody>
                {events.map((event) => (
                  <tr key={event.event_key} className="border-t border-slate-100 align-top">
                    <td className="px-3 py-3">
                      <p className="font-medium text-slate-800">{event.title_fa}</p>
                      <p className="font-mono text-[11px] text-slate-400" dir="ltr">
                        {event.event_key}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <PatternInput event={event} onPatchEvent={onPatchEvent} />
                    </td>
                    <td className="px-3 py-3">
                      <ParamChips params={event.params} />
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex justify-center">
                        <ToggleSwitch event={event} onPatchEvent={onPatchEvent} />
                      </div>
                    </td>
                    <td className="px-3 py-3 text-center">
                      <Button
                        variant="outline"
                        size="sm"
                        ariaLabel={`تست ارسال رویداد ${event.title_fa}`}
                        loading={testingKey === event.event_key}
                        onClick={() => onTestEvent(event.event_key)}
                      >
                        <Send className="w-3.5 h-3.5" /> تست
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* موبایل: کارت استک‌شده (بدون اسکرول افقی) */}
        <div className="md:hidden space-y-3">
          {events.map((event) => (
            <EventCard
              key={event.event_key}
              event={event}
              onPatchEvent={onPatchEvent}
              onTestEvent={onTestEvent}
              testing={testingKey === event.event_key}
            />
          ))}
        </div>
      </Card>
    </div>
  );
}

function ParamChips({ params }: { params: string[] }) {
  if (!params || params.length === 0) return <span className="text-xs text-slate-400">—</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {params.map((p) => (
        <span
          key={p}
          dir="ltr"
          className="px-2 py-0.5 rounded-full bg-slate-100 text-[11px] font-mono text-slate-600"
        >
          {p}
        </span>
      ))}
    </div>
  );
}

function PatternInput({
  event,
  onPatchEvent,
}: {
  event: SmsEventDef;
  onPatchEvent: (key: string, patch: Partial<SmsEventDef>) => void;
}) {
  return (
    <input
      type="text"
      dir="ltr"
      value={event.ippanel_pattern_code || ''}
      aria-label={`کد پترن رویداد ${event.title_fa}`}
      onChange={(e) => onPatchEvent(event.event_key, { ippanel_pattern_code: e.target.value })}
      placeholder="pattern code"
      className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 transition-all placeholder:text-slate-300"
    />
  );
}

function ToggleSwitch({
  event,
  onPatchEvent,
}: {
  event: SmsEventDef;
  onPatchEvent: (key: string, patch: Partial<SmsEventDef>) => void;
}) {
  return (
    <Toggle
      ariaLabel={`فعال‌سازی رویداد ${event.title_fa}`}
      label=""
      checked={event.enabled}
      onChange={(v) => onPatchEvent(event.event_key, { enabled: v })}
    />
  );
}

function EventCard({
  event,
  onPatchEvent,
  onTestEvent,
  testing,
}: {
  event: SmsEventDef;
  onPatchEvent: (key: string, patch: Partial<SmsEventDef>) => void;
  onTestEvent: (key: string) => void;
  testing: boolean;
}) {
  return (
    <div className="rounded-xl border border-slate-100 bg-white p-3.5 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium text-slate-800 text-sm">{event.title_fa}</p>
          <p className="font-mono text-[11px] text-slate-400" dir="ltr">
            {event.event_key}
          </p>
        </div>
        <ToggleSwitch event={event} onPatchEvent={onPatchEvent} />
      </div>

      <div>
        <p className="text-[11px] text-slate-500 mb-1">کد پترن</p>
        <PatternInput event={event} onPatchEvent={onPatchEvent} />
      </div>

      <div>
        <p className="text-[11px] text-slate-500 mb-1">متغیرها</p>
        <ParamChips params={event.params} />
      </div>

      <Button
        variant="outline"
        size="sm"
        className="w-full"
        ariaLabel={`تست ارسال رویداد ${event.title_fa}`}
        loading={testing}
        onClick={() => onTestEvent(event.event_key)}
      >
        <Send className="w-3.5 h-3.5" /> ارسال تست
      </Button>
    </div>
  );
}

