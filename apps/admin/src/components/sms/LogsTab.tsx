// ─── G50 — تب لاگ و تست ──────────────────────────────────────────────────────
import React, { useCallback, useEffect, useState } from 'react';
import { Send, RefreshCw, ClipboardList, Phone, Filter, Inbox } from 'lucide-react';
import { Card, Badge, Button, FormInput, EmptyState, LOG_STATUS_META } from './ui';
import { getSmsLogs, sendSmsEvent } from '@/lib/medusa-client';
import { formatPersianDateTime } from '@/lib/format';
import type { SmsEventDef, SmsLogItem, SmsLogStatus, ToastType } from '@/lib/sms/types';

const FILTERS: { value: string; label: string }[] = [
  { value: '', label: 'همه' },
  { value: 'sent', label: 'ارسال شده' },
  { value: 'failed', label: 'ناموفق' },
  { value: 'skipped', label: 'رد شده' },
  { value: 'queued', label: 'در صف' },
];

export function LogsTab({
  events,
  notify,
  initialPhone,
}: {
  events: SmsEventDef[];
  notify: (message: string, type: ToastType) => void;
  initialPhone?: string;
}) {
  const [logs, setLogs] = useState<SmsLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');
  const [phone, setPhone] = useState(initialPhone || '');
  const [eventKey, setEventKey] = useState('');
  const [trackingCode, setTrackingCode] = useState('');
  const [sending, setSending] = useState(false);

  const loadLogs = useCallback(
    async (status = filter) => {
      setLoading(true);
      try {
        const result = await getSmsLogs(status || undefined, 50);
        setLogs(result.logs);
        if (!result.success && result.message) notify(result.message, 'error');
      } finally {
        setLoading(false);
      }
    },
    [filter, notify]
  );

  useEffect(() => {
    loadLogs(filter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  useEffect(() => {
    if (!eventKey && events.length > 0) setEventKey(events[0].event_key);
  }, [events, eventKey]);

  const selectedEvent = events.find((e) => e.event_key === eventKey);
  const needsTracking = (selectedEvent?.params || []).includes('tracking_code');

  const handleSend = async () => {
    if (!phone.trim()) {
      notify('لطفاً شمارهٔ موبایل را وارد کنید.', 'warning');
      return;
    }
    setSending(true);
    try {
      const result = await sendSmsEvent({
        phone: phone.trim(),
        event_key: eventKey,
        tracking_code: needsTracking ? trackingCode : undefined,
      });
      notify(result.message, result.success ? 'success' : result.status === 'skipped' ? 'warning' : 'error');
      await loadLogs(filter);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-5">
      <Card title="ارسال تست" subtitle="یک رویداد را برای یک شماره ارسال کنید" icon={<Send className="w-5 h-5" />}>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <FormInput
            label="شمارهٔ موبایل"
            value={phone}
            onChange={setPhone}
            placeholder="09123456789"
            dir="ltr"
            mono
            ariaLabel="شمارهٔ موبایل تست"
          />
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">رویداد</label>
            <select
              value={eventKey}
              onChange={(e) => setEventKey(e.target.value)}
              aria-label="انتخاب رویداد برای ارسال تست"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 transition-all bg-white"
            >
              {events.map((e) => (
                <option key={e.event_key} value={e.event_key}>
                  {e.title_fa}
                </option>
              ))}
            </select>
          </div>
          {needsTracking ? (
            <FormInput
              label="کد رهگیری"
              value={trackingCode}
              onChange={setTrackingCode}
              placeholder="فقط ارقام — مثال: 12345"
              dir="ltr"
              mono
              ariaLabel="کد رهگیری مرسوله"
              hint="فقط ارقام نگه داشته می‌شود؛ خالی باشد پیامک ارسال نمی‌شود."
            />
          ) : (
            <div className="hidden md:block" />
          )}
        </div>

        <div className="mt-4">
          <Button
            ariaLabel="ارسال پیامک تست"
            loading={sending}
            loadingText="در حال ارسال…"
            onClick={handleSend}
          >
            <Send className="w-4 h-4" /> ارسال پیامک تست
          </Button>
        </div>
      </Card>

      <Card
        title="آخرین ارسال‌ها"
        subtitle="حداکثر ۵۰ رکورد اخیر sms_log"
        icon={<ClipboardList className="w-5 h-5" />}
        actions={
          <Button
            variant="outline"
            size="sm"
            ariaLabel="به‌روزرسانی لاگ‌ها"
            loading={loading}
            onClick={() => loadLogs(filter)}
          >
            <RefreshCw className="w-3.5 h-3.5" /> به‌روزرسانی
          </Button>
        }
      >
        {/* فیلتر وضعیت */}
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Filter className="w-4 h-4 text-slate-400" />
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              aria-label={`فیلتر بر اساس ${f.label}`}
              onClick={() => setFilter(f.value)}
              className={
                filter === f.value
                  ? 'inline-flex items-center px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium'
                  : 'inline-flex items-center px-3 py-1.5 rounded-lg bg-slate-50 text-slate-600 text-xs font-medium'
              }
            >
              {f.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-24 bg-slate-100 rounded-xl animate-pulse motion-reduce:animate-none" />
            ))}
          </div>
        ) : logs.length === 0 ? (
          <EmptyState
            icon={<Inbox className="w-8 h-8" />}
            title="لاگی یافت نشد"
            description="هنوز پیامکی برای این فیلتر ارسال نشده است. از فرم «ارسال تست» شروع کنید."
          />
        ) : (
          <>
            {/* موبایل — کارت استک‌شده */}
            <div className="md:hidden space-y-3">
              {logs.map((log) => (
                <div key={log.id} className="rounded-xl border border-slate-100 bg-white p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800">{eventTitle(events, log.event_key)}</p>
                      <p className="text-[11px] text-slate-400">
                        <span dir="ltr">{log.to}</span>
                        {log.provider ? ` · ${providerLabel(log.provider)}` : ''}
                      </p>
                    </div>
                    <Badge tone={LOG_STATUS_META[log.status]?.tone || 'gray'}>
                      {LOG_STATUS_META[log.status]?.label || log.status}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap gap-2 text-[11px] text-slate-500">
                    {log.order_id && (
                      <span className="rounded bg-slate-50 px-1.5 py-0.5" dir="ltr">
                        سفارش: {String(log.order_id).slice(0, 18)}
                      </span>
                    )}
                    <span className="rounded bg-slate-50 px-1.5 py-0.5">
                      {log.created_at ? formatPersianDateTime(log.created_at) : '—'}
                    </span>
                    {log.error_message && <span className="text-rose-600">{log.error_message}</span>}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </Card>
    </div>
  );
}

function eventTitle(events: SmsEventDef[], key: string): string {
  const found = events.find((e) => e.event_key === key);
  return found ? found.title_fa : key;
}

function providerLabel(provider: string): string {
  return provider === 'melipayamak' ? 'ملی‌پیامک' : provider === 'ippanel' ? 'IPPanel' : provider;
}

function LogDetail({ log }: { log: SmsLogItem }) {
  const bits: string[] = [];
  if (log.provider_message_id) bits.push(`شناسه: ${log.provider_message_id}`);
  if (log.error_code) bits.push(`کد خطا: ${log.error_code}`);
  if (log.error_message) bits.push(log.error_message);
  if (log.params) {
    const ps = Object.entries(log.params)
      .map(([k, v]) => `${k}=${v}`)
      .join('، ');
    bits.push(`پارامترها: ${ps}`);
  }
  return bits.length === 0 ? (
    <span className="text-slate-300 text-xs">—</span>
  ) : (
    <span className="text-[11px] text-slate-500 max-w-[12rem] block truncate" title={bits.join(' | ')}>
      {bits.join(' | ')}
    </span>
  );
}
