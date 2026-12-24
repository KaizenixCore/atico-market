'use client';

import React, { useState, useRef } from 'react';
import {
  ChevronDown,
  ChevronUp,
  CreditCard,
  CheckCircle2,
  XCircle,
  Clock,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';
import { cn } from '@/lib/utils';

// ─── Types ──────────────────────────────────────────────────────────────────

export type ProviderStatus = 'active' | 'inactive' | 'coming_soon';
export type ProviderMode = 'sandbox' | 'live' | 'free' | 'none';

export interface ProviderCardProps {
  /** نام درگاه (مثلاً "زرین‌پال") */
  name: string;
  /** توضیح کوتاه */
  description?: string;
  /** آیکون (اختیاری - پیش‌فرض CreditCard) */
  icon?: React.ReactNode;
  /** وضعیت فعلی */
  status: ProviderStatus;
  /** حالت اجرا */
  mode: ProviderMode;
  /** فعال/غیرفعال */
  enabled: boolean;
  /** آیا expand شده */
  expanded?: boolean;
  /** کلید ریکت */
  providerKey: string;
  /** رویدادهای والد */
  onToggle: (enabled: boolean) => void;
  onExpand: () => void;
  /** محتوای فرم تنظیمات که داخل expand نمایش داده می‌شود */
  children?: React.ReactNode;
  /** ایندکس برای stagger animation */
  index?: number;
}

// ─── Helper: برچسب و رنگ وضعیت ──────────────────────────────────────────────

const statusConfig: Record<
  ProviderStatus,
  { label: string; dotClass: string; bgClass: string }
> = {
  active: {
    label: 'فعال',
    dotClass: 'bg-emerald-500',
    bgClass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',
  },
  inactive: {
    label: 'غیرفعال',
    dotClass: 'bg-slate-400',
    bgClass: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
  },
  coming_soon: {
    label: 'به زودی',
    dotClass: 'bg-amber-400',
    bgClass: 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  },
};

const modeConfig: Record<
  ProviderMode,
  { label: string; icon: string; class: string }
> = {
  sandbox: {
    label: 'تست',
    icon: '🟡',
    class: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  },
  live: {
    label: 'واقعی',
    icon: '🟢',
    class: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',
  },
  free: {
    label: 'رایگان',
    icon: '🔵',
    class: 'bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-400',
  },
  none: {
    label: '—',
    icon: '⚫',
    class: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-500',
  },
};

// ─── Component ───────────────────────────────────────────────────────────────

export function ProviderCard({
  name,
  description,
  icon,
  status,
  mode,
  enabled,
  expanded = false,
  providerKey,
  onToggle,
  onExpand,
  children,
  index = 0,
}: ProviderCardProps) {
  const contentRef = useRef<HTMLDivElement>(null);

  const sConfig = statusConfig[status];
  const mConfig = modeConfig[mode];
  const isInteractive = status !== 'coming_soon';

  // ── Handle toggle ──────────────────────────────────────────────────────
  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isInteractive) {
      onToggle(!enabled);
    }
  };

  // ── Animation delay ────────────────────────────────────────────────────
  const delay = `${index * 50}ms`;

  return (
    <div
      className={cn(
        'bg-white dark:bg-slate-900 rounded-2xl card-shadow overflow-hidden transition-all duration-300',
        expanded ? 'ring-2 ring-indigo-500/20 card-shadow-hover' : 'hover:card-shadow-hover'
      )}
      style={{ animationDelay: delay }}
    >
      {/* ═══ Header (always visible) ═══ */}
      <div
        className={cn(
          'flex items-center gap-3 p-4 cursor-pointer select-none transition-colors',
          isInteractive ? 'hover:bg-slate-50 dark:hover:bg-slate-800/50' : ''
        )}
        onClick={isInteractive ? onExpand : undefined}
      >
        {/* Icon */}
        <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-900/30 flex items-center justify-center text-indigo-600 dark:text-indigo-400 flex-shrink-0">
          {icon || <CreditCard className="w-5 h-5" />}
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {name}
            </h4>
            {/* Status Badge */}
            <span
              className={cn(
                'inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full',
                sConfig.bgClass
              )}
            >
              <span
                className={cn('w-1.5 h-1.5 rounded-full', sConfig.dotClass)}
              />
              {sConfig.label}
            </span>
            {/* Mode Badge */}
            {mode !== 'none' && (
              <span
                className={cn(
                  'inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full',
                  mConfig.class
                )}
              >
                {mConfig.icon} {mConfig.label}
              </span>
            )}
          </div>
          {description && (
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5 truncate">
              {description}
            </p>
          )}
        </div>

        {/* Expand Indicator */}
        {isInteractive && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onExpand();
            }}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
          >
            {expanded ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>
        )}

        {/* Toggle Switch */}
        {isInteractive ? (
          <button
            type="button"
            onClick={handleToggle}
            className={cn(
              'transition-all duration-200',
              enabled
                ? 'text-indigo-600 dark:text-indigo-400'
                : 'text-slate-300 dark:text-slate-600'
            )}
          >
            {enabled ? (
              <ToggleRight className="w-7 h-7" />
            ) : (
              <ToggleLeft className="w-7 h-7" />
            )}
          </button>
        ) : (
          <div className="text-slate-300 dark:text-slate-600">
            <Clock className="w-5 h-5" />
          </div>
        )}
      </div>

      {/* ═══ Expanded Content ═══ */}
      <div
        ref={contentRef}
        className={cn(
          'transition-all duration-300 ease-in-out overflow-hidden',
          expanded ? 'max-h-[2000px] opacity-100' : 'max-h-0 opacity-0'
        )}
      >
        {expanded && (
          <div className="px-4 pb-4 pt-0 border-t border-slate-100 dark:border-slate-800">
            {/* Enabled/Disabled indicator inside */}
            {!enabled && (
              <div className="flex items-center gap-2 p-3 mb-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-100 dark:border-slate-700">
                <XCircle className="w-4 h-4 text-slate-400" />
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  این درگاه فعال نیست. برای تغییر تنظیمات، ابتدا آن را فعال کنید.
                </span>
              </div>
            )}
            {enabled && (
              <div className="flex items-center gap-2 p-3 mb-4 bg-emerald-50 dark:bg-emerald-900/20 rounded-xl border border-emerald-100 dark:border-emerald-800">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span className="text-xs text-emerald-700 dark:text-emerald-300">
                  این درگاه فعال است و در تسویه از آن استفاده می‌شود.
                </span>
              </div>
            )}

            {/* Form content passed from parent */}
            {children}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Skeleton Loader ────────────────────────────────────────────────────────

export function ProviderCardSkeleton() {
  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl card-shadow p-4 animate-pulse">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-slate-200 dark:bg-slate-700" />
        <div className="flex-1 space-y-2">
          <div className="h-4 bg-slate-200 dark:bg-slate-700 rounded w-24" />
          <div className="h-3 bg-slate-100 dark:bg-slate-800 rounded w-40" />
        </div>
        <div className="w-7 h-7 bg-slate-200 dark:bg-slate-700 rounded" />
      </div>
    </div>
  );
}