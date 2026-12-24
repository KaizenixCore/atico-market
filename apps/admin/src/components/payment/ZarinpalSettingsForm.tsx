'use client';

import React, { useState, useEffect } from 'react';
import {
  Eye,
  EyeOff,
  Copy,
  CheckCircle2,
  AlertTriangle,
  Wifi,
  WifiOff,
  Loader2,
  Info,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { validateMerchantId } from '@/lib/payment/zarinpal';
import { testZarinpalConnection } from '@/lib/payment/api';
import type { ZarinpalConfig } from '@/lib/payment/types';
import { getAdminBackendUrl } from '@/lib/public-urls';

// ─── Props ──────────────────────────────────────────────────────────────────

interface ZarinpalSettingsFormProps {
  config: ZarinpalConfig;
  enabled: boolean;
  onChange: (config: ZarinpalConfig) => void;
  onSave: () => Promise<{ success: boolean; message: string }>;
  onToggle: (enabled: boolean) => void;
  isSaving?: boolean;
}

// ─── Default Callback URL ────────────────────────────────────────────────────
// PROD-HOTFIX-1/P1 — the callback URL is taken from the SINGLE configured
// backend origin (VITE_MEDUSA_BACKEND_URL → https://api.aticomarket.com in
// production). No hardcoded domain, no wrong-TLD fallback, no missing locale
// prefix, and never from the browser location (the panel origin is a 404 for
// the verify route).
// This is the exact URL the backend sends to the Zarinpal gateway as
// `callback_url` ({getBackendUrl()}/payment/zarinpal/verify), so the admin must
// register this same value in the Zarinpal panel.
const BACKEND_BASE = getAdminBackendUrl()
const DEFAULT_CALLBACK_URL = `${BACKEND_BASE}/payment/zarinpal/verify`

// ─── Component ───────────────────────────────────────────────────────────────

export function ZarinpalSettingsForm({
  config,
  enabled,
  onChange,
  onSave,
  onToggle,
  isSaving = false,
}: ZarinpalSettingsFormProps) {
  // ── Local State ─────────────────────────────────────────────────────────
  const [showMerchantId, setShowMerchantId] = useState(false);
  const [copied, setCopied] = useState(false);
  const [testResult, setTestResult] = useState<{
    status: 'idle' | 'loading' | 'success' | 'error';
    message: string;
  }>({ status: 'idle', message: '' });
  const [saveFeedback, setSaveFeedback] = useState<{
    type: 'success' | 'error' | null;
    message: string;
  }>({ type: null, message: '' });

  // ── Derived Values ──────────────────────────────────────────────────────
  const isSandbox = config.sandbox;
  const merchantIdValid = validateMerchantId(config.merchant_id);

  // ── Handlers ────────────────────────────────────────────────────────────

  const handleChange = (field: keyof ZarinpalConfig, value: any) => {
    onChange({ ...config, [field]: value });
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(DEFAULT_CALLBACK_URL);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
      const textArea = document.createElement('textarea');
      textArea.value = DEFAULT_CALLBACK_URL;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleTestConnection = async () => {
    setTestResult({ status: 'loading', message: 'در حال تست اتصال...' });

    try {
      const result = await testZarinpalConnection({
        merchant_id: config.merchant_id,
        sandbox: config.sandbox,
        currency: config.currency,
      });

      setTestResult({
        status: result.success ? 'success' : 'error',
        message: result.message,
      });
    } catch (error) {
      setTestResult({
        status: 'error',
        message: error instanceof Error ? error.message : 'خطا در تست اتصال',
      });
    }

    // Reset test result after 10 seconds
    setTimeout(() => {
      setTestResult({ status: 'idle', message: '' });
    }, 10000);
  };

  const handleSave = async () => {
    setSaveFeedback({ type: null, message: '' });
    const result = await onSave();
    setSaveFeedback({
      type: result.success ? 'success' : 'error',
      message: result.message,
    });
    if (result.success) {
      setTimeout(() => setSaveFeedback({ type: null, message: '' }), 3000);
    }
  };

  // ── Input classes ───────────────────────────────────────────────────────

  const inputBaseClass =
    'w-full px-3.5 py-2.5 text-sm border rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 transition-all bg-white dark:bg-slate-800 dark:text-slate-200';
  const inputNormalClass = `${inputBaseClass} border-slate-200 dark:border-slate-700`;
  const inputErrorClass = `${inputBaseClass} border-red-300 dark:border-red-500 focus:ring-red-500/20 focus:border-red-400`;
  const labelClass = 'text-sm font-medium text-slate-700 dark:text-slate-300';
  const helperClass = 'text-xs text-slate-400 dark:text-slate-500 mt-1';

  return (
    <div className="space-y-5">
      {/* ═══ Merchant ID ═══ */}
      <div className="space-y-1.5">
        <label className={labelClass}>
          Merchant ID <span className="text-red-500">*</span>
        </label>
        <div className="relative">
          <input
            type={showMerchantId ? 'text' : 'password'}
            value={config.merchant_id}
            onChange={(e) => handleChange('merchant_id', e.target.value)}
            placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
            dir="ltr"
            className={
              config.merchant_id && !merchantIdValid
                ? inputErrorClass
                : inputNormalClass
            }
          />
          <div className="absolute left-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowMerchantId(!showMerchantId)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
              title={showMerchantId ? 'مخفی کردن' : 'نمایش'}
            >
              {showMerchantId ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
        <p className={helperClass}>
          کد ۳۶ کاراکتری از پنل زرین‌پال
        </p>
        {config.merchant_id && !merchantIdValid && (
          <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5" />
            فرمت Merchant ID صحیح نیست (فرمت UUID v4)
          </p>
        )}
        {config.merchant_id && merchantIdValid && (
          <p className="text-xs text-emerald-600 mt-1 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            فرمت Merchant ID معتبر است
          </p>
        )}
      </div>

      {/* ═══ Mode Toggle: Sandbox / Production ═══ */}
      <div className="space-y-1.5">
        <label className={labelClass}>حالت اجرا</label>
        <div className="flex items-center gap-3 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => handleChange('sandbox', true)}
            className={cn(
              'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all',
              isSandbox
                ? 'bg-amber-500 text-white shadow-sm'
                : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
            )}
          >
            <span className="text-base">🧪</span>
            تست - Sandbox
          </button>
          <button
            type="button"
            onClick={() => handleChange('sandbox', false)}
            className={cn(
              'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all',
              !isSandbox
                ? 'bg-emerald-500 text-white shadow-sm'
                : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
            )}
          >
            <span className="text-base">🚀</span>
            واقعی - Production
          </button>
        </div>
      </div>

      {/* ═══ Sandbox Warning ═══ */}
      {isSandbox && (
        <div className="flex items-start gap-3 p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl">
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium text-amber-800 dark:text-amber-300">
              حالت تست فعال است
            </p>
            <p className="text-xs text-amber-700 dark:text-amber-400 mt-0.5">
              در حالت تست هیچ پول واقعی منتقل نمی‌شود. برای فعال‌سازی درگاه واقعی، حالت "واقعی - Production" را انتخاب کنید.
            </p>
          </div>
        </div>
      )}

      {/* ═══ Currency Select ═══ */}
      <div className="space-y-1.5">
        <label className={labelClass}>واحد پولی</label>
        <div className="flex items-center gap-3 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => handleChange('currency', 'IRT')}
            className={cn(
              'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all',
              config.currency === 'IRT'
                ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-200 shadow-sm border border-slate-200 dark:border-slate-600'
                : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
            )}
          >
            تومان IRT
          </button>
          <button
            type="button"
            onClick={() => handleChange('currency', 'IRR')}
            className={cn(
              'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all',
              config.currency === 'IRR'
                ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-200 shadow-sm border border-slate-200 dark:border-slate-600'
                : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
            )}
          >
            ریال IRR
          </button>
        </div>
        <p className={helperClass}>
          {config.currency === 'IRT'
            ? 'مقادیر به تومان محاسبه و به ریال به زرین‌پال ارسال می‌شود'
            : 'مقادیر مستقیماً به ریال به زرین‌پال ارسال می‌شود'}
        </p>
      </div>

      {/* ═══ Auto Verify Toggle ═══ */}
      <div className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-100 dark:border-slate-700">
        <div className="flex-1">
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            اعتبارسنجی خودکار
          </label>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
            تراکنش بعد از پرداخت auto verify می‌شود
          </p>
        </div>
        <button
          type="button"
          onClick={() => handleChange('auto_verify', !config.auto_verify)}
          className={cn(
            'relative w-11 h-6 rounded-full transition-colors duration-200 flex-shrink-0',
            config.auto_verify
              ? 'bg-indigo-600'
              : 'bg-slate-300 dark:bg-slate-600'
          )}
        >
          <span
            className={cn(
              'absolute top-0.5 w-5 h-5 bg-white rounded-full shadow-sm transition-transform duration-200',
              config.auto_verify ? 'translate-x-[22px]' : 'translate-x-0.5'
            )}
          />
        </button>
      </div>

      {/* ═══ Description Template ═══ */}
      <div className="space-y-1.5">
        <label className={labelClass}>قالب توضیحات</label>
        <input
          type="text"
          value={config.description_template}
          onChange={(e) => handleChange('description_template', e.target.value)}
          placeholder="پرداخت سفارش #{order_id}"
          className={inputNormalClass}
        />
        <p className={helperClass}>
          از {'{order_id}'} برای شماره سفارش استفاده کنید
        </p>
      </div>

      {/* ═══ Callback URL (Read Only) ═══ */}
      <div className="space-y-1.5">
        <label className={labelClass}>Callback URL</label>
        <div className="flex items-center gap-2">
          <div className="flex-1 flex items-center bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5">
            <span
              className="text-sm text-slate-600 dark:text-slate-400 font-mono flex-1 truncate"
              dir="ltr"
            >
              {DEFAULT_CALLBACK_URL}
            </span>
            <button
              type="button"
              onClick={handleCopyUrl}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors mr-2"
              title="کپی"
            >
              {copied ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
        <p className={helperClass}>
          آدرس واقعی بازگشتی درگاه (همان مقدار callback_url که سرور به زرین‌پال ارسال می‌کند) — باید همین آدرس در پنل زرین‌پال ثبت شود.
        </p>
      </div>

      {/* ═══ Divider ═══ */}
      <div className="border-t border-slate-100 dark:border-slate-700" />

      {/* ═══ Action Buttons ═══ */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
        {/* Test Connection Button */}
        <button
          type="button"
          onClick={handleTestConnection}
          disabled={testResult.status === 'loading' || !merchantIdValid || !config.merchant_id}
          className={cn(
            'inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-xl transition-all',
            testResult.status === 'loading'
              ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
              : testResult.status === 'success'
              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
              : testResult.status === 'error'
              ? 'bg-red-50 text-red-700 border border-red-200'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 hover:border-slate-300',
            !config.merchant_id || !merchantIdValid
              ? 'opacity-50 cursor-not-allowed'
              : ''
          )}
        >
          {testResult.status === 'loading' ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : testResult.status === 'success' ? (
            <Wifi className="w-4 h-4" />
          ) : testResult.status === 'error' ? (
            <WifiOff className="w-4 h-4" />
          ) : (
            <Wifi className="w-4 h-4" />
          )}
          {testResult.status === 'loading'
            ? 'در حال تست...'
            : testResult.status === 'success'
            ? 'اتصال برقرار'
            : testResult.status === 'error'
            ? 'خطا در اتصال'
            : 'تست اتصال به زرین‌پال'}
        </button>

        {/* Save Button */}
        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving || !config.merchant_id || !merchantIdValid}
          className={cn(
            'inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-xl transition-all',
            isSaving
              ? 'bg-indigo-400 text-white cursor-not-allowed'
              : 'bg-indigo-600 text-white hover:bg-indigo-700',
            (!config.merchant_id || !merchantIdValid) && !isSaving
              ? 'opacity-50 cursor-not-allowed'
              : ''
          )}
        >
          {isSaving ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              در حال ذخیره...
            </>
          ) : (
            'ذخیره تنظیمات زرین‌پال'
          )}
        </button>
      </div>

      {/* ═══ Test Result Message ═══ */}
      {testResult.status !== 'idle' && testResult.message && (
        <div
          className={cn(
            'flex items-start gap-2 p-3 rounded-xl text-sm',
            testResult.status === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : testResult.status === 'error'
              ? 'bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-300'
              : ''
          )}
        >
          {testResult.status === 'success' ? (
            <CheckCircle2 className="w-4 h-4 mt-0.5 flex-shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
          )}
          <span>{testResult.message}</span>
        </div>
      )}

      {/* ═══ Save Feedback ═══ */}
      {saveFeedback.type && (
        <div
          className={cn(
            'flex items-center gap-2 p-3 rounded-xl text-sm',
            saveFeedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-300'
          )}
        >
          {saveFeedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          )}
          <span>{saveFeedback.message}</span>
        </div>
      )}

      {/* ═══ Info Box ═══ */}
      <div className="flex items-start gap-3 p-4 bg-sky-50 dark:bg-sky-900/20 border border-sky-100 dark:border-sky-800 rounded-xl">
        <Info className="w-5 h-5 text-sky-600 dark:text-sky-400 flex-shrink-0 mt-0.5" />
        <div className="space-y-1.5">
          <p className="text-sm font-medium text-sky-800 dark:text-sky-300">
            نکات امنیتی مهم
          </p>
          <ul className="text-xs text-sky-700 dark:text-sky-400 space-y-1 list-disc list-inside">
            <li>Verify حتماً سمت Backend (Server-Side) انجام می‌شود</li>
            <li>Merchant ID هیچوقت به Frontend ارسال نمی‌شود</li>
            <li>مبلغ از دیتابیس خونده می‌شود، نه از query string</li>
            <li>Authority یکبار مصرفه - بعد از verify ذخیره می‌شود</li>
            <li>HTTPS برای callback_url الزامی است</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

// ─── Default Props ───────────────────────────────────────────────────────────

export const defaultZarinpalConfig: ZarinpalConfig = {
  merchant_id: '',
  sandbox: true,
  currency: 'IRT',
  auto_verify: true,
  description_template: 'پرداخت سفارش #{order_id} در آتیکو مارکت',
};