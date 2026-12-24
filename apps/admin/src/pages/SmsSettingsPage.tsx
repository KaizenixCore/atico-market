// ─── G50 — صفحهٔ تنظیمات پیامک (بازطراحی: ۵ تب + sticky save bar) ─────────────
import React, { useCallback, useEffect, useState } from 'react';
import { LayoutDashboard, Server, ListChecks, Shield, FileText, Save, Phone, RotateCcw } from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { cn } from '@/lib/utils';
import { getSmsSettingsFull, saveSmsSettings, sendSmsEvent } from '@/lib/medusa-client';
import type { SmsEventDef, SmsSettings, SmsSettingsBundle, Toast, ToastType } from '@/lib/sms/types';
import { StatusTab } from '@/components/sms/StatusTab';
import { ProvidersTab } from '@/components/sms/ProvidersTab';
import { EventsTab } from '@/components/sms/EventsTab';
import { OtpTab } from '@/components/sms/OtpTab';
import { LogsTab } from '@/components/sms/LogsTab';
import { Button, SkeletonCards, ToastContainer } from '@/components/sms/ui';

type TabId = 'status' | 'providers' | 'events' | 'otp' | 'logs';

const TABS: { id: TabId; label: string; icon: React.ReactNode }[] = [
  { id: 'status', label: 'وضعیت', icon: <LayoutDashboard className="w-4 h-4" /> },
  { id: 'providers', label: 'ارائه‌دهنده‌ها', icon: <Server className="w-4 h-4" /> },
  { id: 'events', label: 'رویدادها و پترن‌ها', icon: <ListChecks className="w-4 h-4" /> },
  { id: 'otp', label: 'OTP', icon: <Shield className="w-4 h-4" /> },
  { id: 'logs', label: 'لاگ و تست', icon: <FileText className="w-4 h-4" /> },
];

const TEST_PHONE_KEY = 'g50-sms-test-phone';

export function SmsSettingsPage() {
  const [bundle, setBundle] = useState<SmsSettingsBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<TabId>('status');
  const [testingKey, setTestingKey] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [testPhone, setTestPhoneState] = useState<string>(() => {
    try {
      return localStorage.getItem(TEST_PHONE_KEY) || '';
    } catch {
      return '';
    }
  });

  const notify = useCallback((message: string, type: ToastType) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-4), { message, type, id }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 5000);
  }, []);
  const dismissToast = (id: number) => setToasts((prev) => prev.filter((t) => t.id !== id));

  const setTestPhone = (v: string) => {
    setTestPhoneState(v);
    try {
      localStorage.setItem(TEST_PHONE_KEY, v);
    } catch {
      /* ذخیرهٔ محلی ممکن نشد — بی‌اثر */
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setBundle(await getSmsSettingsFull());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const markDirty = () => setDirty(true);

  const patchSettings = (patch: (s: SmsSettings) => SmsSettings) => {
    if (!bundle) return;
    setBundle((prev) => ({ ...prev!, settings: patch(prev!.settings) }));
    markDirty();
  };

  const patchEvents = (key: string, eventPatch: Partial<SmsEventDef>) => {
    patchSettings((s) => ({
      ...s,
      events: {
        ...(s.events || {}),
        [key]: { ...((s.events || {})[key] || {}), ...eventPatch, event_key: key },
      },
    }));
  };

  const patchOtp = (otpPatch: Partial<SmsSettings['otp']>) => {
    patchSettings((s) => ({ ...s, otp: { ...s.otp, ...otpPatch } }));
  };

  const patchProvider = (providerId: string, providerPatch: Record<string, any>) => {
    patchSettings((s) => ({
      ...s,
      activeProvider: s.activeProvider || providerId,
      providers: {
        ...s.providers,
        [providerId]: { ...(s.providers[providerId] || {}), ...providerPatch },
      },
    }));
  };

  const setActiveProvider = (providerId: string) => {
    patchSettings((s) => ({ ...s, activeProvider: providerId }));
  };

  const toggleMaster = (v: boolean) => {
    patchSettings((s) => ({ ...s, serviceStatus: { ...s.serviceStatus, smsEnabled: v } }));
  };

  const sortedEvents = (events: Record<string, SmsEventDef> | undefined): SmsEventDef[] => {
    const list = Object.values(events || {});
    list.sort((a, b) => (a.sort_order || 99) - (b.sort_order || 99));
    return list;
  };

  const handleSave = useCallback(async () => {
    if (!bundle) return;
    setSaving(true);
    try {
      const s = bundle.settings;
      const ippanel = s.providers.ippanel || {};
      const melipayamak = s.providers.melipayamak || {};
      const payload: Record<string, any> = {
        activeProvider: s.activeProvider,
        serviceStatus: s.serviceStatus,
        otp: s.otp,
        events: s.events || {},
        providers: {
          ippanel: {
            senderNumber: ippanel.senderNumber,
            baseUrl: ippanel.baseUrl,
            apiKey:
              typeof ippanel.apiKey === 'string' && ippanel.apiKey !== '***' && ippanel.apiKey.trim()
                ? ippanel.apiKey.trim()
                : '__UNCHANGED__',
          },
          melipayamak: {
            username: typeof melipayamak.username === 'string' ? melipayamak.username : '',
            from: typeof melipayamak.from === 'string' ? melipayamak.from : '',
            password:
              typeof melipayamak.password === 'string' &&
              melipayamak.password !== '***' &&
              melipayamak.password.trim()
                ? melipayamak.password.trim()
                : '__UNCHANGED__',
          },
        },
      };
      const result = await saveSmsSettings(payload);
      if (!result.success) {
        notify(result.message || 'خطا در ذخیره تنظیمات', 'error');
        return;
      }
      const fresh = await getSmsSettingsFull();
      setBundle(fresh);
      setDirty(false);
      notify(result.message || 'تنظیمات با موفقیت ذخیره شد.', 'success');
    } catch (err: any) {
      notify(err?.message || 'خطا در ذخیره تنظیمات', 'error');
    } finally {
      setSaving(false);
    }
  }, [bundle, notify]);

  const handleTestEvent = useCallback(
    async (eventKey: string) => {
      const phone = testPhone.trim();
      if (!phone) {
        notify('برای تست رویداد، ابتدا شمارهٔ تست را بالای این تب وارد کنید.', 'warning');
        return;
      }
      setTestingKey(eventKey);
      try {
        const result = await sendSmsEvent({ phone, event_key: eventKey });
        notify(result.message, result.success ? 'success' : result.status === 'skipped' ? 'warning' : 'error');
      } catch (err: any) {
        notify(err?.message || 'خطا در ارسال پیامک تست', 'error');
      } finally {
        setTestingKey(null);
      }
    },
    [testPhone, notify]
  );

  if (loading || !bundle) {
    return (
      <div className="space-y-6">
        <PageHeader title="تنظیمات پیامک" subtitle="مدیریت سرویس پیامک، رویدادها، OTP و گزارش‌ها" />
        <SkeletonCards count={4} />
      </div>
    );
  }

  const settings = bundle.settings;
  const events = sortedEvents(settings.events);

  return (
    <div className={cn('space-y-6', dirty && 'pb-24')}>
      <PageHeader title="تنظیمات پیامک" subtitle="مدیریت سرویس پیامک، رویدادها، OTP و گزارش‌ها" />

      {/* تب‌ها */}
      <div role="tablist" className="flex flex-wrap items-center gap-2 bg-white rounded-2xl p-2 card-shadow border border-slate-100">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            aria-label={t.label}
            onClick={() => setTab(t.id)}
            className={cn(
              'inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all',
              tab === t.id ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'
            )}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'status' && (
        <StatusTab settings={settings} stats={bundle.stats} onToggle={toggleMaster} saving={saving} />
      )}

      {tab === 'providers' && (
        <ProvidersTab
          settings={settings}
          env={bundle.env}
          onPatchProvider={patchProvider}
          onSetActiveProvider={setActiveProvider}
          notify={notify}
        />
      )}

      {tab === 'events' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl card-shadow border border-slate-100 p-4 flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 text-sm font-medium text-slate-700">
              <Phone className="w-4 h-4 text-indigo-600" />
              شمارهٔ تست رویدادها:
            </span>
            <input
              type="text"
              dir="ltr"
              value={testPhone}
              aria-label="شمارهٔ موبایل تست رویدادها"
              onChange={(e) => setTestPhone(e.target.value)}
              placeholder="09123456789"
              className="w-40 px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 transition-all"
            />
            {testPhone ? (
              <Button variant="ghost" size="sm" ariaLabel="پاکسازی شمارهٔ تست" onClick={() => setTestPhone('')}>
                پاکسازی
              </Button>
            ) : null}
            <span className="text-xs text-slate-400">
              با این شماره، دکمهٔ «تست» هر ردیف یک پیامک واقعی می‌فرستد.
            </span>
          </div>

          <EventsTab
            events={events}
            onPatchEvent={patchEvents}
            onTestEvent={handleTestEvent}
            testingKey={testingKey}
            providerId={settings.activeProvider}
            notify={notify}
          />
        </div>
      )}

      {tab === 'otp' && (
        <OtpTab settings={settings} onPatchOtp={patchOtp} disabled={!settings.serviceStatus.smsEnabled} />
      )}

      {tab === 'logs' && (
        <LogsTab events={events} initialPhone={testPhone} notify={notify} />
      )}

      {/* Sticky save bar — فقط در حالت dirty */}
      {dirty && (
        <div className="fixed bottom-0 inset-x-0 z-50 bg-white border-t border-slate-200 shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 mx-auto max-w-7xl">
            <p className="text-sm font-medium text-indigo-700 inline-flex items-center gap-2">
              <RotateCcw className="w-4 h-4" />
              تنظیمات تغییر کرده است — ذخیره کنید.
            </p>
            <div className="flex gap-3">
              <Button variant="secondary" ariaLabel="انصراف از تغییرات" onClick={() => load()}>
                انصراف
              </Button>
              <Button ariaLabel="ذخیره تنظیمات پیامک" loading={saving} onClick={handleSave}>
                <Save className="w-4 h-4" /> ذخیره تغییرات
              </Button>
            </div>
          </div>
        </div>
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
