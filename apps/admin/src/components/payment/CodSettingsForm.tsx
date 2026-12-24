'use client';

import React, { useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Info,
  DollarSign,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { CodConfig } from '@/lib/payment/types';

// ─── Props ──────────────────────────────────────────────────────────────────

interface CodSettingsFormProps {
  config: CodConfig;
  enabled: boolean;
  onChange: (config: CodConfig) => void;
  onSave: () => Promise<{ success: boolean; message: string }>;
  onToggle: (enabled: boolean) => void;
  isSaving?: boolean;
}

// ─── Component ───────────────────────────────────────────────────────────────

export function CodSettingsForm({
  config,
  enabled,
  onChange,
  onSave,
  onToggle,
  isSaving = false,
}: CodSettingsFormProps) {
  // ── Local State ─────────────────────────────────────────────────────────
  const [saveFeedback, setSaveFeedback] = useState<{
    type: 'success' | 'error' | null;
    message: string;
  }>({ type: null, message: '' });

  // ── Handlers ────────────────────────────────────────────────────────────

  const handleChange = (field: keyof CodConfig, value: string) => {
    onChange({ ...config, [field]: value });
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
  const labelClass = 'text-sm font-medium text-slate-700 dark:text-slate-300';
  const helperClass = 'text-xs text-slate-400 dark:text-slate-500 mt-1';

  return (
    <div className="space-y-5">
      {/* ═══ Title ═══ */}
      <div className="space-y-1.5">
        <label className={labelClass}>عنوان نمایشی</label>
        <input
          type="text"
          value={config.title}
          onChange={(e) => handleChange('title', e.target.value)}
          placeholder="پرداخت در محل"
          className={inputNormalClass}
        />
        <p className={helperClass}>
          این عنوان در صفحه تسویه به مشتری نمایش داده می‌شود
        </p>
      </div>

      {/* ═══ Description ═══ */}
      <div className="space-y-1.5">
        <label className={labelClass}>توضیحات</label>
        <textarea
          value={config.description}
          onChange={(e) => handleChange('description', e.target.value)}
          placeholder="مبلغ هنگام تحویل دریافت می‌شود"
          rows={3}
          className={`${inputNormalClass} resize-none`}
        />
        <p className={helperClass}>
          توضیح کوتاهی که در کنار این روش پرداخت نمایش داده می‌شود
        </p>
      </div>

      {/* ═══ Info Box ═══ */}
      <div className="flex items-start gap-3 p-4 bg-sky-50 dark:bg-sky-900/20 border border-sky-100 dark:border-sky-800 rounded-xl">
        <Info className="w-5 h-5 text-sky-600 dark:text-sky-400 flex-shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-medium text-sky-800 dark:text-sky-300 mb-1">
            درباره پرداخت در محل
          </p>
          <p className="text-xs text-sky-700 dark:text-sky-400 leading-relaxed">
            در این روش، مشتری مبلغ سفارش را هنگام تحویل کالا به مأمور پست یا پیک پرداخت می‌کند.
            این روش برای اطمینان مشتری‌ها از کیفیت کالا قبل از پرداخت مناسب است.
          </p>
        </div>
      </div>

      {/* ═══ Divider ═══ */}
      <div className="border-t border-slate-100 dark:border-slate-700" />

      {/* ═══ Save Button ═══ */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving}
          className={cn(
            'inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-xl transition-all',
            isSaving
              ? 'bg-indigo-400 text-white cursor-not-allowed'
              : 'bg-indigo-600 text-white hover:bg-indigo-700'
          )}
        >
          {isSaving ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              در حال ذخیره...
            </>
          ) : (
            'ذخیره تنظیمات'
          )}
        </button>
      </div>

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
    </div>
  );
}

// ─── Default Config ──────────────────────────────────────────────────────────

export const defaultCodConfig: CodConfig = {
  title: 'پرداخت در محل',
  description: 'مبلغ هنگام تحویل دریافت می‌شود',
};