import React, { useCallback, useEffect, useState } from 'react';
import {
  KeyRound,
  Save,
  Eye,
  EyeOff,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { telegramApi, type TelegramCredentials } from '@/lib/telegram-api';

interface Props {
  notify: (message: string, type?: 'success' | 'error') => void;
}

function Field({
  label,
  dir = 'ltr',
  mono = false,
  maskable = false,
  value,
  placeholder,
  hint,
  onChange,
}: {
  label: string;
  dir?: 'ltr' | 'rtl';
  mono?: boolean;
  maskable?: boolean;
  value: string;
  placeholder?: string;
  hint?: string;
  onChange: (v: string) => void;
}) {
  const [hidden, setHidden] = useState(Boolean(maskable));
  return (
    <div className="space-y-1.5">
      <label className="block text-sm font-medium text-slate-700">{label}</label>
      <div className="relative">
        <input
          dir={dir}
          type={hidden ? 'password' : 'text'}
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          className={cn(
            'w-full pl-9 px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-400 transition-shadow',
            mono && 'font-mono text-xs'
          )}
        />
        {maskable && (
          <button
            type="button"
            onClick={() => setHidden((h) => !h)}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            tabIndex={-1}
          >
            {hidden ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
          </button>
        )}
      </div>
      {hint && <p className="text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

export function CredentialsTab({ notify }: Props) {
  const [settings, setSettings] = useState<TelegramCredentials | null>(null);
  const [botToken, setBotToken] = useState('');
  const [relaySecret, setRelaySecret] = useState('');
  const [apiBase, setApiBase] = useState('');
  const [channelId, setChannelId] = useState('');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{
    kind: 'ok' | 'err';
    message: string;
    diagnostic?: string | null;
  } | null>(null);

  const load = useCallback(async () => {
    try {
      const s = await telegramApi.getCredentials();
      setSettings(s);
      setApiBase(s.apiBase || '');
      setChannelId(s.channelId || '');
    } catch (err: any) {
      notify(err?.message || 'خطا در دریافت اعتبارنامه', 'error');
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async () => {
    setSaving(true);
    setResult(null);
    try {
      await telegramApi.saveCredentials({
        botToken: botToken || undefined,
        relaySecret: relaySecret || undefined,
        apiBase: apiBase || undefined,
        channelId: channelId || undefined,
      });
      notify('اعتبارنامه‌ها ذخیره شدند');
      setBotToken('');
      setRelaySecret('');
      await load();
    } catch (err: any) {
      notify(err?.message || 'خطا در ذخیره اعتبارات', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setResult(null);
    try {
      const r = await telegramApi.testConnectionDetailed();
      setResult({ kind: r.ok ? 'ok' : 'err', message: r.message, diagnostic: r.diagnostic });
    } catch (err: any) {
      setResult({ kind: 'err', message: err?.message || 'خطا در تست اتصال' });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl card-shadow border border-slate-100 p-5">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 gradient-indigo rounded-xl flex items-center justify-center shadow-sm flex-shrink-0">
              <KeyRound className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-800">اعتبارنامه‌های ربات</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                منبع:{' '}
                <span className={cn('font-bold', settings?.source === 'db' ? 'text-indigo-600' : 'text-amber-600')}>
                  {settings?.source === 'db' ? 'پایگاه داده (AES-256-GCM)' : 'فایل محیطی (.env)'}
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-600 hover:bg-slate-50 transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            بروزرسانی
          </button>
        </div>

        {settings && (
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl bg-slate-50 px-3 py-2.5">
              <p className="text-[10px] text-slate-400 mb-0.5">توکن ربات (ماسک)</p>
              <p dir="ltr" className="font-mono font-semibold text-slate-700 truncate">
                {settings.botTokenMasked || '—'}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 px-3 py-2.5">
              <p className="text-[10px] text-slate-400 mb-0.5">Fingerprint رله</p>
              <p dir="ltr" className="font-mono font-semibold text-slate-700">
                {settings.relaySecretFingerprint || '—'}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 px-3 py-2.5">
              <p className="text-[10px] text-slate-400 mb-0.5">آدرس رله (host)</p>
              <p dir="ltr" className="font-mono font-semibold text-slate-700 truncate">
                {settings.apiBaseHost || '—'}
              </p>
            </div>
          </div>
        )}

        <div className="mt-4 space-y-4">
          <Field
            label="توکن ربات (BotFather)"
            maskable
            value={botToken}
            placeholder={settings?.botTokenMasked ? 'توکن جدید (یا خالی = بدون تغییر)' : '123456:ABC...'}
            onChange={setBotToken}
          />
          <Field
            label="آدرس رله (API Base)"
            mono
            value={apiBase}
            placeholder="https://atico-tg-relay.aticomarket.workers.dev"
            onChange={setApiBase}
          />
          <Field
            label="RELAY_SECRET"
            maskable
            value={relaySecret}
            placeholder={settings?.relaySecretFingerprint ? 'سرکت جدید (یا خالی = بدون تغییر)' : 'حداقل ۳۲ کاراکتر'}
            onChange={setRelaySecret}
            hint={
              settings?.relaySecretFingerprint
                ? `fingerprint فعلی: ${settings.relaySecretFingerprint}`
                : undefined
            }
          />
          <Field
            label="شناسهٔ کانال (ID عددی یا @username)"
            dir="ltr"
            value={channelId}
            placeholder="-1002296920201"
            onChange={setChannelId}
          />

          {result && (
            <div
              className={cn(
                'rounded-xl px-4 py-3 text-sm font-medium',
                result.kind === 'ok'
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-rose-50 text-rose-700'
              )}
            >
              <div className="flex items-start gap-2">
                {result.kind === 'ok' ? (
                  <CheckCircle2 className="w-5 h-5 flex-shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <p>{result.message}</p>
                  {result.diagnostic && (
                    <pre dir="ltr" className="mt-1 text-[11px] font-mono opacity-80 whitespace-pre-wrap break-all">
                      {result.diagnostic}
                    </pre>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              {saving ? 'در حال ذخیره…' : 'ذخیره اعتبارنامه'}
            </button>
            <button
              type="button"
              onClick={handleTest}
              disabled={testing}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white border border-slate-200 text-sm font-medium text-slate-700 rounded-xl hover:bg-slate-50 transition-colors"
            >
              <RefreshCw className={cn('w-4 h-4', testing && 'animate-spin')} />
              {testing ? 'در حال تست…' : 'تست اتصال'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}