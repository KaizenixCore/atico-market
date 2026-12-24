// ─── G50 — کامپوننت‌های پایهٔ پنل پیامک (هم‌پالت با بقیهٔ پنل) ─────────────────
import React from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Toast, ToastType } from '@/lib/sms/types';

// ─── Card ───────────────────────────────────────────────────────────────────
export function Card({
  title,
  icon,
  children,
  className,
  actions,
  subtitle,
}: {
  title?: string;
  subtitle?: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className={cn('bg-white rounded-2xl card-shadow overflow-hidden border border-slate-100', className)}>
      {title && (
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5 min-w-0">
            {icon && <span className="text-indigo-600 flex-shrink-0">{icon}</span>}
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-slate-800 truncate">{title}</h3>
              {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
            </div>
          </div>
          {actions && <div className="flex-shrink-0">{actions}</div>}
        </div>
      )}
      <div className="p-5">{children}</div>
    </div>
  );
}

// ─── Badge ──────────────────────────────────────────────────────────────────
export type BadgeTone = 'green' | 'yellow' | 'red' | 'gray' | 'indigo' | 'amber' | 'cyan';

const BADGE_TONES: Record<BadgeTone, string> = {
  green: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
  yellow: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200',
  red: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200',
  gray: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200',
  indigo: 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200',
  amber: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200',
  cyan: 'bg-cyan-50 text-cyan-700 ring-1 ring-cyan-200',
};

export function Badge({ tone = 'gray', children }: { tone?: BadgeTone; children: React.ReactNode }) {
  return (
    <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold', BADGE_TONES[tone])}>
      {children}
    </span>
  );
}

// ─── Toggle ─────────────────────────────────────────────────────────────────
export function Toggle({
  label,
  description,
  checked,
  onChange,
  disabled,
  prominent,
  ariaLabel,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  prominent?: boolean;
  ariaLabel?: string;
}) {
  return (
    <div
      className={cn(
        'flex items-start gap-3 p-3 rounded-xl transition-colors',
        prominent ? 'bg-indigo-50/50 border border-indigo-100' : '',
        disabled && !prominent ? 'opacity-50' : ''
      )}
    >
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={ariaLabel || label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative w-10 h-6 flex-shrink-0 rounded-full transition-all duration-200 motion-reduce:transition-none',
          checked ? 'bg-emerald-500' : 'bg-slate-200',
          disabled && 'cursor-not-allowed',
          prominent && checked ? 'ring-2 ring-emerald-200' : ''
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow-sm transition-transform duration-200 motion-reduce:transition-none',
            checked && 'translate-x-4'
          )}
        />
      </button>
      <div className="flex-1 min-w-0">
        <p className={cn('text-sm font-medium', disabled ? 'text-slate-400' : 'text-slate-800')}>{label}</p>
        {description && (
          <p className={cn('text-xs mt-0.5 leading-relaxed', disabled ? 'text-slate-300' : 'text-slate-500')}>
            {description}
          </p>
        )}
      </div>
    </div>
  );
}

// ─── Inputs ─────────────────────────────────────────────────────────────────
export function FormInput({
  label,
  value,
  onChange,
  placeholder,
  dir,
  type = 'text',
  disabled,
  hint,
  error,
  mono,
  ariaLabel,
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  dir?: 'ltr' | 'rtl' | 'auto';
  type?: string;
  disabled?: boolean;
  hint?: string;
  error?: string;
  mono?: boolean;
  ariaLabel?: string;
}) {
  return (
    <div className="space-y-1.5">
      {label && <label className="block text-sm font-medium text-slate-700">{label}</label>}
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        dir={dir}
        disabled={disabled}
        aria-label={ariaLabel || label}
        className={cn(
          'w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 transition-all',
          'placeholder:text-slate-400',
          mono && 'font-mono',
          disabled && 'bg-slate-50 text-slate-400 cursor-not-allowed',
          error && 'border-rose-300 focus:ring-rose-500/20'
        )}
      />
      {hint && !error && <p className="text-xs text-slate-400">{hint}</p>}
      {error && <p className="text-xs text-rose-500">{error}</p>}
    </div>
  );
}

export function FormNumberInput({
  label,
  value,
  onChange,
  min,
  max,
  disabled,
  hint,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  disabled?: boolean;
  hint?: string;
}) {
  return (
    <div className="space-y-1.5">
      <label className="block text-sm font-medium text-slate-700">{label}</label>
      <input
        type="number"
        value={value}
        aria-label={label}
        onChange={(e) => {
          const v = parseInt(e.target.value, 10);
          if (!Number.isNaN(v)) {
            if (min !== undefined && v < min) return;
            if (max !== undefined && v > max) return;
            onChange(v);
          }
        }}
        min={min}
        max={max}
        disabled={disabled}
        className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 transition-all disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed"
      />
      {hint && <p className="text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

// ─── Button ─────────────────────────────────────────────────────────────────
export function Button({
  children,
  onClick,
  disabled,
  loading,
  loadingText,
  variant = 'primary',
  className,
  ariaLabel,
  size = 'md',
}: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  loading?: boolean;
  loadingText?: string;
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost';
  className?: string;
  ariaLabel?: string;
  size?: 'sm' | 'md';
}) {
  const base =
    'inline-flex items-center justify-center gap-1.5 font-medium rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed';
  const sizes = { sm: 'px-3 py-1.5 text-xs', md: 'px-4 py-2.5 text-sm' };
  const variants = {
    primary: 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm',
    secondary: 'bg-slate-100 text-slate-700 hover:bg-slate-200',
    outline: 'border border-slate-200 text-slate-700 hover:bg-slate-50',
    ghost: 'text-indigo-600 hover:bg-indigo-50',
  };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      aria-label={ariaLabel}
      className={cn(base, sizes[size], variants[variant], className)}
    >
      {children}
    </button>
  );
}

// ─── Toast ──────────────────────────────────────────────────────────────────
export function ToastContainer({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: number) => void }) {
  if (toasts.length === 0) return null;
  const toneOf = (type: ToastType) =>
    type === 'success'
      ? 'bg-emerald-600 text-white'
      : type === 'error'
        ? 'bg-rose-600 text-white'
        : type === 'warning'
          ? 'bg-amber-500 text-white'
          : 'bg-indigo-600 text-white';

  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] flex flex-col gap-2 max-w-sm w-full px-4">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className={cn(
            'flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium backdrop-blur-sm rtl motion-reduce:animate-none',
            toneOf(toast.type)
          )}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
          ) : toast.type === 'info' ? (
            <Info className="w-5 h-5 flex-shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
          )}
          <span className="flex-1">{toast.message}</span>
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            className="flex-shrink-0 rounded-lg p-1 hover:bg-white/20 transition-colors"
            aria-label="بستن پیام"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
}

// ─── Skeleton / Empty ───────────────────────────────────────────────────────
export function SkeletonCards({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="bg-white rounded-2xl p-5 card-shadow border border-slate-100">
          <div className="h-5 w-36 bg-slate-100 rounded animate-pulse motion-reduce:animate-none mb-4" />
          <div className="space-y-3">
            <div className="h-10 bg-slate-100 rounded-lg animate-pulse motion-reduce:animate-none" />
            <div className="h-10 bg-slate-100 rounded-lg animate-pulse motion-reduce:animate-none" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-10 px-4">
      {icon && <div className="text-slate-300 mb-3">{icon}</div>}
      <p className="text-sm font-semibold text-slate-700">{title}</p>
      {description && <p className="text-xs text-slate-500 mt-1 leading-relaxed max-w-sm">{description}</p>}
    </div>
  );
}

// ─── نگاشت برچسب/رنگ وضعیت‌ها ────────────────────────────────────────────────
export const LOG_STATUS_META: Record<string, { label: string; tone: BadgeTone }> = {
  sent: { label: 'ارسال شده', tone: 'green' },
  failed: { label: 'ناموفق', tone: 'red' },
  skipped: { label: 'رد شده', tone: 'amber' },
  queued: { label: 'در صف', tone: 'indigo' },
};

export const CATEGORY_TOGGLE_LABEL: Record<string, string> = {
  loginSmsEnabled: 'ورود',
  orderSmsEnabled: 'ثبت سفارش و خوش‌آمدگویی',
  orderStatusSmsEnabled: 'وضعیت سفارش',
  shipmentSmsEnabled: 'ارسال مرسوله',
};



