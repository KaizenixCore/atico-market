import React from 'react';
import {
  RefreshCw,
  Settings2,
  PlugZap,
  ShieldCheck,
  ShieldAlert,
  Globe,
} from 'lucide-react';
import { StatusBadge } from './StatusBadge';
import { cn } from '@/lib/utils';
import { formatRelativeTime } from '@/lib/format';
import type { TelegramPublicSettings, TelegramStatus } from '@/lib/telegram-api';

interface ConnectionTabProps {
  status: TelegramStatus | null;
  statusLoading: boolean;
  settings: TelegramPublicSettings | null;
  testing: boolean;
  onTest: () => void;
  onOpenSettings: () => void;
}

export function ConnectionTab({
  status,
  statusLoading,
  settings,
  testing,
  onTest,
  onOpenSettings,
}: ConnectionTabProps) {
  const env = settings?.env;
  const envOk = Boolean(env?.hasToken && env?.hasApiBase && (env?.usingRelay ? env?.hasRelaySecret : true));

  return (
    <div className="space-y-4">
      {/* وضعیت اتصال */}
      <div className="bg-white rounded-2xl card-shadow border border-slate-100 p-5">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 gradient-indigo rounded-xl flex items-center justify-center shadow-sm flex-shrink-0">
              <PlugZap className="w-6 h-6 text-white" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-800">وضعیت اتصال به تلگرام</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                آخرین بررسی: {status?.checkedAt ? formatRelativeTime(status.checkedAt) : '—'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {status && (
              <StatusBadge
                status={status.connected ? 'connected' : status.state}
                pulse={status.connected}
              />
            )}
          </div>
        </div>

        <p className="mt-4 text-sm text-slate-600 leading-relaxed min-h-[1.25rem]">
          {statusLoading ? 'در حال بررسی…' : status?.detail || 'برای بررسی ابتدا «تست اتصال» را بزنید.'}
        </p>

        {env?.apiBase && (
          <div className="mt-3 flex items-center gap-2 text-xs text-slate-500 bg-slate-50 rounded-xl px-3 py-2 w-fit">
            <Globe className="w-3.5 h-3.5 text-slate-400" />
            <span dir="ltr" className="font-mono">{env.apiBase}</span>
            <span className="text-slate-400">({env.usingRelay ? 'رله' : 'مستقیم'})</span>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500">تنظیمات محیطی:</span>
          <EnvChip ok={Boolean(env?.hasToken)} label="توکن بات" />
          <EnvChip ok={Boolean(env?.hasApiBase)} label="API Base" />
          <EnvChip ok={!env?.usingRelay || Boolean(env?.hasRelaySecret)} label="RELAY_SECRET" />
          {!envOk && (
            <span className="text-rose-600 font-medium">
              متغیرهای env لازم کامل نیستند — به لاگ سرور و فایل .env مراجعه کنید.
            </span>
          )}
        </div>

        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onTest}
            disabled={testing}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors disabled:opacity-60"
          >
            <RefreshCw className={cn('w-4 h-4', testing && 'animate-spin')} />
            {testing ? 'در حال تست…' : 'تست اتصال'}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white border border-slate-200 text-sm font-medium text-slate-700 rounded-xl hover:bg-slate-50 transition-colors"
          >
            <Settings2 className="w-4 h-4" />
            تنظیمات ارسال
          </button>
        </div>
      </div>

      {/* خلاصه تنظیمات فعلی */}
      {settings?.config && (
        <div className="bg-white rounded-2xl card-shadow border border-slate-100 p-5">
          <h3 className="text-sm font-bold text-slate-800 mb-3">خلاصهٔ پیکربندی</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
            <SummaryItem label="شناسه کانال" value={<span dir="ltr" className="font-mono text-xs">{settings.config.channel_id || '—'}</span>} />
            <SummaryItem label="ارسال خودکار" value={settings.config.auto_send ? 'فعال' : 'غیرفعال'} ok={settings.config.auto_send} />
            <SummaryItem label="زمان‌بندی" value={settings.config.schedule?.enabled ? `روشن (${(settings.config.schedule.times || []).join('، ')})` : 'خاموش'} ok={Boolean(settings.config.schedule?.enabled)} />
            <SummaryItem label="دسته‌های انتخاب‌شده" value={String((settings.config.categories || []).filter((c) => c.enabled).length)} />
          </div>
        </div>
      )}
    </div>
  );
}

function EnvChip({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold',
        ok ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-600'
      )}
    >
      {ok ? <ShieldCheck className="w-3 h-3" /> : <ShieldAlert className="w-3 h-3" />}
      {label}
    </span>
  );
}

function SummaryItem({ label, value, ok }: { label: string; value: React.ReactNode; ok?: boolean }) {
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-2.5">
      <p className="text-[11px] text-slate-500 mb-0.5">{label}</p>
      <p className={cn('font-medium text-slate-800', ok === undefined ? '' : ok ? 'text-emerald-700' : 'text-slate-500')}>
        {value}
      </p>
    </div>
  );
}

// تنظیمات ارسال از تنظیمات بالا خوانده می‌شود