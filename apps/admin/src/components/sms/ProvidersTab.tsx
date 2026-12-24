// ─── G50 — تب ارائه‌دهنده‌ها (IPPanel اصلی + ملی‌پیامک پشتیبان) ────────────────
import React, { useState } from 'react';
import { RefreshCw, CheckCircle2, AlertCircle, Server, ShieldCheck } from 'lucide-react';
import { Card, Badge, Button, FormInput } from './ui';
import { checkSmsProvider } from '@/lib/medusa-client';
import type { SmsSettings, SmsEnvSummary, SmsProviderCheckResult, ToastType } from '@/lib/sms/types';

export function ProvidersTab({
  settings,
  env,
  onPatchProvider,
  onSetActiveProvider,
  notify,
}: {
  settings: SmsSettings;
  env: SmsEnvSummary | null;
  onPatchProvider: (providerId: string, patch: Record<string, any>) => void;
  onSetActiveProvider: (providerId: string) => void;
  notify: (message: string, type: ToastType) => void;
}) {
  const [checking, setChecking] = useState<'ippanel' | 'melipayamak' | null>(null);
  const [results, setResults] = useState<Record<string, SmsProviderCheckResult | null>>({});

  const ippanel = (settings.providers.ippanel || {}) as any;
  const melipayamak = (settings.providers.melipayamak || {}) as any;
  const mpEnv = env?.melipayamak;
  const mpHasPassword = melipayamak.password === '***';
  const mpPanelComplete = Boolean(melipayamak.username && mpHasPassword && melipayamak.from);
  const mpConfigured = mpPanelComplete || Boolean(mpEnv?.configured);

  const runCheck = async (provider: 'ippanel' | 'melipayamak') => {
    setChecking(provider);
    try {
      const result = await checkSmsProvider(provider);
      setResults((prev) => ({ ...prev, [provider]: result }));
      notify(result.message, result.success ? 'success' : 'error');
    } finally {
      setChecking(null);
    }
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
      {/* ── IPPanel (اصلی) ── */}
      <Card
        title="IPPanel"
        subtitle="ارسال با پترن — ارائه‌دهندهٔ اصلی"
        icon={<Server className="w-5 h-5" />}
        actions={<ActiveBadge active={settings.activeProvider === 'ippanel'} label="اصلی" />}
      >
        <div className="space-y-4">
          <FormInput
            label="کلید API"
            type="password"
            dir="ltr"
            mono
            ariaLabel="کلید API آی‌پی‌پنل"
            value={ippanel.apiKey && ippanel.apiKey !== '***' ? ippanel.apiKey : ''}
            onChange={(v) => onPatchProvider('ippanel', { apiKey: v })}
            placeholder="کلید فعلی ذخیره شده است"
            hint={
              ippanel.apiKey === '***'
                ? 'کلید ذخیره شده است. برای تغییر، مقدار جدید وارد کنید.'
                : 'کلید API را از پنل IPPanel وارد کنید.'
            }
          />
          <FormInput
            label="شماره فرستنده"
            dir="ltr"
            mono
            ariaLabel="شماره فرستنده آی‌پی‌پنل"
            value={ippanel.senderNumber || ''}
            onChange={(v) => onPatchProvider('ippanel', { senderNumber: v })}
            placeholder="+983000505"
          />
          <FormInput
            label="Base URL"
            dir="ltr"
            mono
            ariaLabel="آدرس سرور آی‌پی‌پنل"
            value={ippanel.baseUrl || 'https://edge.ippanel.com/v1'}
            onChange={(v) => onPatchProvider('ippanel', { baseUrl: v })}
          />

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button
              variant="outline"
              ariaLabel="تست اتصال آی‌پی‌پنل"
              loading={checking === 'ippanel'}
              onClick={() => runCheck('ippanel')}
            >
              <RefreshCw className="w-4 h-4" /> تست اتصال
            </Button>
            <CheckInline result={results.ippanel} />
            {settings.activeProvider !== 'ippanel' && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onSetActiveProvider('ippanel')}
                ariaLabel="تنظیم آی‌پی‌پنل به‌عنوان ارائه‌دهندهٔ اصلی"
              >
                تنظیم به‌عنوان اصلی
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* ── ملی‌پیامک (پشتیبان) ── */}
      <Card
        title="ملی‌پیامک"
        subtitle="ارسال متن رندرشده روی خط خدماتی — پشتیبان"
        icon={<ShieldCheck className="w-5 h-5" />}
        actions={<ActiveBadge active={settings.activeProvider === 'melipayamak'} label="پشتیبان" />}
      >
        <div className="space-y-4">
          <FormInput
            label="نام کاربری (username)"
            dir="ltr"
            mono
            ariaLabel="نام کاربری ملی‌پیامک"
            value={typeof melipayamak.username === 'string' ? melipayamak.username : ''}
            onChange={(v) => onPatchProvider('melipayamak', { username: v })}
            placeholder={mpEnv?.hasUsername ? 'از env استفاده می‌شود' : 'نام کاربری پنل ملی‌پیامک'}
            hint={mpEnv?.hasUsername && !melipayamak.username ? 'در حال حاضر از env خوانده می‌شود. مقدار جدید جایگزین می‌شود.' : 'خالی گذاشتن = تغییر ندادن'}
          />
          <FormInput
            label="رمز عبور (password)"
            type="password"
            dir="ltr"
            mono
            ariaLabel="رمز عبور ملی‌پیامک"
            value={!mpHasPassword && typeof melipayamak.password === 'string' && melipayamak.password !== '***' ? melipayamak.password : ''}
            onChange={(v) => onPatchProvider('melipayamak', { password: v })}
            placeholder={mpHasPassword || mpEnv?.hasPassword ? 'رمز فعلی ذخیره شده است' : 'رمز عبور پنل ملی‌پیامک'}
            hint="رمز هرگز از سرور خوانده نمی‌شود؛ خالی = تغییر ندادن"
          />
          <FormInput
            label="شماره خط (from)"
            dir="ltr"
            mono
            ariaLabel="شماره خط ملی‌پیامک"
            value={typeof melipayamak.from === 'string' ? melipayamak.from : ''}
            onChange={(v) => onPatchProvider('melipayamak', { from: v })}
            placeholder={mpEnv?.from || 'مثال: 5000XXXX'}
            hint="فقط ارقام/شماره خط؛ خالی = تغییر ندادن"
          />

          <div className="rounded-xl bg-slate-50 px-3.5 py-3 text-xs text-slate-600 leading-relaxed">
            <span dir="ltr" className="font-mono">https://rest.payamak-panel.com</span>
            <p className="mt-1.5">
              اولویت: مقادیر ذخیره‌شده در پنل ← سپس env سرور ({'MELIPAYAMAK_USERNAME/FROM'})
              {' '}← «تنظیم نشده».
              {!mpConfigured && <span className="text-amber-700 font-medium"> در حال حاضر اعتبارنامهٔ کاملی وجود ندارد.</span>}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button
              variant="outline"
              ariaLabel="تست اتصال ملی‌پیامک"
              loading={checking === 'melipayamak'}
              onClick={() => runCheck('melipayamak')}
            >
              <RefreshCw className="w-4 h-4" /> تست اتصال
            </Button>
            <CheckInline result={results.melipayamak} />
            {settings.activeProvider !== 'melipayamak' && (
              <span title={mpConfigured ? undefined : 'برای فعال‌سازی به‌عنوان اصلی، ابتدا اعتبارنامهٔ کامل (نام کاربری + رمز + شماره خط) را ذخیره کنید.'}>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={!mpConfigured}
                  onClick={() => onSetActiveProvider('melipayamak')}
                  ariaLabel="تنظیم ملی‌پیامک به‌عنوان ارائه‌دهندهٔ اصلی"
                >
                  تنظیم به‌عنوان اصلی
                </Button>
              </span>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}

function ActiveBadge({ active, label }: { active: boolean; label: string }) {
  return <Badge tone={active ? 'green' : 'gray'}>{active ? `${label} · فعال` : label}</Badge>;
}

function CheckInline({ result }: { result: SmsProviderCheckResult | null | undefined }) {
  if (!result) return null;
  return (
    <span
      role="status"
      className={
        result.success
          ? 'inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700'
          : 'inline-flex items-center gap-1.5 text-xs font-bold text-rose-600'
      }
    >
      {result.success ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
      {result.success
        ? result.credit !== undefined
          ? `متصل — اعتبار: ${Number(result.credit).toLocaleString('en-US')}`
          : 'متصل'
        : result.message}
    </span>
  );
}
