// ─── G50 — تب وضعیت ──────────────────────────────────────────────────────────
import React from 'react';
import { Activity, CheckCircle2, XCircle, Gauge } from 'lucide-react';
import { Card, Toggle, Badge } from './ui';
import type { SmsSettings, SmsStats } from '@/lib/sms/types';

const PROVIDER_LABEL: Record<string, string> = {
  ippanel: 'IPPanel',
  melipayamak: 'ملی‌پیامک',
};

export function StatusTab({
  settings,
  stats,
  onToggle,
  saving,
}: {
  settings: SmsSettings;
  stats: SmsStats | null;
  onToggle: (v: boolean) => void;
  saving: boolean;
}) {
  const enabled = settings.serviceStatus.smsEnabled;

  return (
    <div className="space-y-5">
      {/* سوئیچ اصلی */}
      <Card
        className={enabled ? 'ring-1 ring-emerald-100' : 'ring-1 ring-amber-100'}
        title="سامانه پیامک"
        subtitle="کلید اصلی ارسال همهٔ پیامک‌های سامانه"
        icon={<Activity className="w-5 h-5" />}
        actions={
          <Badge tone={enabled ? 'green' : 'yellow'}>{enabled ? 'فعال' : 'غیرفعال'}</Badge>
        }
      >
        <Toggle
          prominent
          ariaLabel="فعال‌سازی سامانه پیامک"
          label={enabled ? 'سامانه پیامک فعال است' : 'سامانه پیامک غیرفعال است'}
          description="با خاموش‌کردن این کلید، هیچ پیامکی (از جمله رویدادهای سفارش) ارسال نمی‌شود."
          checked={enabled}
          onChange={onToggle}
        />
        {saving && <p className="mt-3 text-xs text-indigo-600">در حال ذخیره…</p>}
      </Card>

      {/* کارت‌های آماری */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <StatCard
          title="وضعیت سرویس"
          icon={<Gauge className="w-5 h-5" />}
          value={enabled ? 'آماده به‌کار' : 'خاموش'}
          tone={enabled ? 'green' : 'yellow'}
          hint={`ارائه‌دهندهٔ اصلی: ${PROVIDER_LABEL[settings.activeProvider] || settings.activeProvider}`}
        />
        <StatCard
          title="ارسال موفق امروز"
          icon={<CheckCircle2 className="w-5 h-5" />}
          value={stats ? String(stats.sentToday) : '—'}
          tone="indigo"
          hint="از ابتدای امروز"
        />
        <StatCard
          title="ناموفق ۲۴ ساعت اخیر"
          icon={<XCircle className="w-5 h-5" />}
          value={stats ? String(stats.failed24h) : '—'}
          tone={stats && stats.failed24h > 0 ? 'red' : 'gray'}
          hint="شامل خطاهای شبکه و provider"
        />
      </div>
    </div>
  );
}

function StatCard({
  title,
  icon,
  value,
  tone,
  hint,
}: {
  title: string;
  icon: React.ReactNode;
  value: string;
  tone: 'green' | 'yellow' | 'red' | 'gray' | 'indigo';
  hint?: string;
}) {
  return (
    <div className="bg-white rounded-2xl card-shadow border border-slate-100 p-5">
      <div className="flex items-center gap-2.5 mb-3">
        <span className="w-9 h-9 rounded-xl bg-slate-50 text-indigo-600 flex items-center justify-center flex-shrink-0">
          {icon}
        </span>
        <p className="text-sm font-medium text-slate-600">{title}</p>
      </div>
      <div className="flex items-center gap-2">
        <span className="text-2xl font-bold text-slate-800">{value}</span>
        {tone !== 'indigo' && <Badge tone={tone}>{tone === 'green' ? 'سالم' : tone === 'red' ? 'هشدار' : tone === 'yellow' ? 'غیرفعال' : 'بی‌سابقه'}</Badge>}
      </div>
      {hint && <p className="mt-2 text-xs text-slate-400">{hint}</p>}
    </div>
  );
}
