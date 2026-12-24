import React from 'react';
import { cn } from '@/lib/utils';

/**
 * Badge وضعیت — برای اتصال، صف ارسال و لاگ‌ها
 * رنگ: فعال/سفارش موفق=سبز، غیرفعال/خطا=قرمز، در صف/در حال=کهربایی، خنثی=خاکستری
 */
const STATUS_STYLES: Record<string, string> = {
  connected: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  disconnected: 'bg-rose-50 text-rose-700 ring-rose-200',
  configured: 'bg-amber-50 text-amber-700 ring-amber-200',
  pending: 'bg-amber-50 text-amber-700 ring-amber-200',
  sent: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  failed: 'bg-rose-50 text-rose-700 ring-rose-200',
  error: 'bg-rose-50 text-rose-700 ring-rose-200',
  success: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  info: 'bg-sky-50 text-sky-700 ring-sky-200',
  skipped: 'bg-slate-100 text-slate-600 ring-slate-200',
};

const STATUS_LABELS: Record<string, string> = {
  connected: 'متصل',
  disconnected: 'قطع',
  configured: 'نیازمند تنظیم',
  pending: 'در صف',
  sent: 'ارسال شده',
  failed: 'خطا',
  error: 'خطا',
  success: 'موفق',
  info: 'اطلاع',
  skipped: 'رد شده',
};

export function StatusBadge({
  status,
  label,
  pulse,
  className,
}: {
  status: string;
  label?: string;
  pulse?: boolean;
  className?: string;
}) {
  const style = STATUS_STYLES[status] || STATUS_STYLES.info;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ring-1 ring-inset whitespace-nowrap',
        style,
        className
      )}
    >
      {pulse && (
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-current opacity-60" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-current" />
        </span>
      )}
      {label || STATUS_LABELS[status] || status}
    </span>
  );
}