import React from 'react';
import { cn } from '@/lib/utils';

/**
 * گرید ریسپانسیو کارت‌های ماژول:
 * موبایل = ۱ ستون / تبلت = ۲ ستون / دسکتاپ = ۳ ستون
 */
export function ModuleGrid({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4',
        className
      )}
    >
      {children}
    </div>
  );
}