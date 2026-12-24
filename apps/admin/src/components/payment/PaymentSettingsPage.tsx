'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  CreditCard,
  Home,
  Building,
  Save,
  CheckCircle2,
  AlertCircle,
  Info,
  RefreshCw,
  Loader2,
  Banknote,
  Zap,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { PageHeader } from '@/components/shared/PageHeader';
import { ProviderCard, ProviderCardSkeleton } from './ProviderCard';
import { ZarinpalSettingsForm, defaultZarinpalConfig } from './ZarinpalSettingsForm';
import { CodSettingsForm, defaultCodConfig } from './CodSettingsForm';
import {
  getPaymentSettings,
  savePaymentSettings,
  getDefaultPaymentSettings,
} from '@/lib/payment/api';
import { validateMerchantId } from '@/lib/payment/zarinpal';
import type {
  PaymentSettings,
  ZarinpalConfig,
  CodConfig,
} from '@/lib/payment/types';

// ─── Constants ──────────────────────────────────────────────────────────────

const STORAGE_KEY = 'payment_settings';

// ─── Component ───────────────────────────────────────────────────────────────

export function PaymentSettingsPage() {
  // ── State ──────────────────────────────────────────────────────────────
  const [settings, setSettings] = useState<PaymentSettings>(getDefaultPaymentSettings());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [expandedProvider, setExpandedProvider] = useState<string | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<{
    type: 'success' | 'error' | null;
    message: string;
  }>({ type: null, message: '' });

  // ── Derived ────────────────────────────────────────────────────────────
  const activeCount = [
    settings.zarinpal.enabled,
    settings.cod.enabled,
    settings.bank_mellat.enabled,
  ].filter(Boolean).length;

  const zarinpalMode = (settings.zarinpal.config as ZarinpalConfig).sandbox
    ? 'sandbox'
    : 'live';
  const zarinpalStatus = settings.zarinpal.enabled ? 'active' : 'inactive';
  const codStatus = settings.cod.enabled ? 'active' : 'inactive';

  // ── Load Settings ──────────────────────────────────────────────────────
  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const remote = await getPaymentSettings();
      if (remote) {
        setSettings(remote);
      }
    } catch (err) {
      console.error('[PaymentSettings] Failed to load:', err);
      // Fall back to defaults
      setSettings(getDefaultPaymentSettings());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  // ── Handlers ───────────────────────────────────────────────────────────

  const handleZarinpalChange = (config: ZarinpalConfig) => {
    setSettings((prev) => ({
      ...prev,
      zarinpal: {
        ...prev.zarinpal,
        config,
      },
    }));
  };

  const handleZarinpalToggle = (enabled: boolean) => {
    setSettings((prev) => ({
      ...prev,
      zarinpal: {
        ...prev.zarinpal,
        enabled,
      },
    }));
    // Auto-expand when enabled
    if (enabled) {
      setExpandedProvider('zarinpal');
    }
  };

  const handleCodChange = (config: CodConfig) => {
    setSettings((prev) => ({
      ...prev,
      cod: {
        ...prev.cod,
        config,
      },
    }));
  };

  const handleCodToggle = (enabled: boolean) => {
    setSettings((prev) => ({
      ...prev,
      cod: {
        ...prev.cod,
        enabled,
      },
    }));
    if (enabled) {
      setExpandedProvider('cod');
    }
  };

  const handleSaveAll = async () => {
    setSaving(true);
    setSaveFeedback({ type: null, message: '' });

    try {
      const result = await savePaymentSettings(settings);
      setSaveFeedback({
        type: result.success ? 'success' : 'error',
        message: result.message,
      });
    } catch (err) {
      setSaveFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'خطا در ذخیره تنظیمات',
      });
    } finally {
      setSaving(false);
      if (saveFeedback.type === 'success') {
        setTimeout(() => setSaveFeedback({ type: null, message: '' }), 3000);
      }
    }
  };

  const handleZarinpalSave = async () => {
    setSaveFeedback({ type: null, message: '' });
    try {
      const result = await savePaymentSettings(settings);
      return result;
    } catch (err) {
      return {
        success: false,
        message: err instanceof Error ? err.message : 'خطا در ذخیره',
      };
    }
  };

  const handleCodSave = async () => {
    return handleZarinpalSave();
  };

  const toggleExpand = (provider: string) => {
    setExpandedProvider((prev) => (prev === provider ? null : provider));
  };

  // ── Stats Bar ──────────────────────────────────────────────────────────

  const stats = [
    {
      label: 'درگاه‌های فعال',
      value: activeCount,
      icon: <Zap className="w-4 h-4" />,
      color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-900/30 dark:text-emerald-400',
    },
    {
      label: 'حالت',
      value: zarinpalMode === 'sandbox' ? 'تست' : 'واقعی',
      icon: <RefreshCw className="w-4 h-4" />,
      color: zarinpalMode === 'sandbox'
        ? 'text-amber-600 bg-amber-50 dark:bg-amber-900/30 dark:text-amber-400'
        : 'text-emerald-600 bg-emerald-50 dark:bg-emerald-900/30 dark:text-emerald-400',
    },
    {
      label: 'واحد پول',
      value: (settings.zarinpal.config as ZarinpalConfig).currency === 'IRT' ? 'تومان' : 'ریال',
      icon: <Banknote className="w-4 h-4" />,
      color: 'text-indigo-600 bg-indigo-50 dark:bg-indigo-900/30 dark:text-indigo-400',
    },
  ];

  // ── Loading State ──────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="تنظیمات پرداخت" subtitle="مدیریت درگاه‌های پرداخت آتیکو مارکت" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-20 bg-slate-100 dark:bg-slate-800 rounded-2xl animate-pulse" />
          ))}
        </div>
        <div className="space-y-3">
          <ProviderCardSkeleton />
          <ProviderCardSkeleton />
          <ProviderCardSkeleton />
        </div>
      </div>
    );
  }

  const zarinpalConfig = settings.zarinpal.config as ZarinpalConfig;
  const codConfig = settings.cod.config as CodConfig;

  return (
    <div className="space-y-6">
      {/* ═══ Header ═══ */}
      <PageHeader
        title="تنظیمات پرداخت"
        subtitle="مدیریت درگاه‌های پرداخت آتیکو مارکت"
      >
        <div className="flex items-center gap-2">
          <span className="text-xs bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 px-2.5 py-1 rounded-full font-medium">
            {activeCount} درگاه فعال
          </span>
        </div>
      </PageHeader>

      {/* ═══ Stats Bar ═══ */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className="bg-white dark:bg-slate-900 rounded-2xl p-4 card-shadow"
          >
            <div className="flex items-center gap-3">
              <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center', stat.color)}>
                {stat.icon}
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{stat.label}</p>
                <p className="text-lg font-bold text-slate-800 dark:text-slate-200">
                  {stat.value}
                </p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* ═══ Provider Cards ═══ */}

      {/* ── Zarinpal ── */}
      <ProviderCard
        name="زرین‌پال"
        description="درگاه پرداخت اینترنتی زرین‌پال"
        icon={<CreditCard className="w-5 h-5" />}
        status={zarinpalStatus}
        mode={zarinpalMode}
        enabled={settings.zarinpal.enabled}
        expanded={expandedProvider === 'zarinpal'}
        providerKey="zarinpal"
        onToggle={handleZarinpalToggle}
        onExpand={() => toggleExpand('zarinpal')}
        index={0}
      >
        <ZarinpalSettingsForm
          config={zarinpalConfig}
          enabled={settings.zarinpal.enabled}
          onChange={handleZarinpalChange}
          onSave={handleZarinpalSave}
          onToggle={handleZarinpalToggle}
          isSaving={saving}
        />
      </ProviderCard>

      {/* ── COD ── */}
      <ProviderCard
        name="پرداخت در محل"
        description="دریافت وجه هنگام تحویل کالا"
        icon={<Home className="w-5 h-5" />}
        status={codStatus}
        mode="free"
        enabled={settings.cod.enabled}
        expanded={expandedProvider === 'cod'}
        providerKey="cod"
        onToggle={handleCodToggle}
        onExpand={() => toggleExpand('cod')}
        index={1}
      >
        <CodSettingsForm
          config={codConfig}
          enabled={settings.cod.enabled}
          onChange={handleCodChange}
          onSave={handleCodSave}
          onToggle={handleCodToggle}
          isSaving={saving}
        />
      </ProviderCard>

      {/* ── Bank Mellat ── */}
      <ProviderCard
        name="درگاه ملت"
        description="پرداخت با درگاه بانک ملت"
        icon={<Building className="w-5 h-5" />}
        status="coming_soon"
        mode="none"
        enabled={false}
        expanded={false}
        providerKey="bank_mellat"
        onToggle={() => {}}
        onExpand={() => {}}
        index={2}
      >
        <div className="py-4 text-center text-sm text-slate-400">
          به زودی...
        </div>
      </ProviderCard>

      {/* ═══ Save All Button ═══ */}
      <div className="flex items-center justify-between p-4 bg-white dark:bg-slate-900 rounded-2xl card-shadow">
        <div className="flex items-center gap-2">
          <Info className="w-4 h-4 text-slate-400" />
          <span className="text-xs text-slate-500 dark:text-slate-400">
            برای اعمال تغییرات، دکمه ذخیره را بزنید
          </span>
        </div>
        <div className="flex items-center gap-3">
          {saveFeedback.type && (
            <span
              className={cn(
                'flex items-center gap-1.5 text-sm',
                saveFeedback.type === 'success'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-red-700 dark:text-red-400'
              )}
            >
              {saveFeedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : (
                <AlertCircle className="w-4 h-4" />
              )}
              {saveFeedback.message}
            </span>
          )}
          <button
            type="button"
            onClick={handleSaveAll}
            disabled={saving}
            className={cn(
              'inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-xl transition-all',
              saving
                ? 'bg-indigo-400 text-white cursor-not-allowed'
                : 'bg-indigo-600 text-white hover:bg-indigo-700'
            )}
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                در حال ذخیره...
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                ذخیره تنظیمات
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}