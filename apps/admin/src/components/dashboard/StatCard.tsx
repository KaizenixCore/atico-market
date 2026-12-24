import React from 'react';
import { TrendingUp, TrendingDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { toPersianDigits } from '@/lib/format';

interface StatCardProps {
  title: string;
  value: string;
  change: number;
  icon: React.ReactNode;
  iconBg: string;
  trend?: 'up' | 'down' | 'neutral';
  subtitle?: string;
  className?: string;
}

export function StatCard({
  title,
  value,
  change,
  icon,
  iconBg,
  trend = 'up',
  subtitle,
  className,
}: StatCardProps) {
  const isPositive = change >= 0;

  return (
    <div
      className={cn(
        'bg-white rounded-2xl p-5 card-shadow hover:card-shadow-hover transition-all duration-200 group cursor-default',
        className
      )}
    >
      <div className="flex items-start justify-between mb-4">
        <div className="flex-1 min-w-0">
          <p className="text-sm text-slate-500 font-medium">{title}</p>
          <h3 className="text-2xl font-bold text-slate-900 mt-1 tracking-tight truncate">{value}</h3>
        </div>
        <div
          className={cn(
            'w-11 h-11 rounded-xl flex items-center justify-center text-white flex-shrink-0 shadow-sm group-hover:scale-110 transition-transform duration-200 mr-3',
            iconBg
          )}
        >
          {icon}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <div
          className={cn(
            'flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full',
            isPositive
              ? 'bg-emerald-50 text-emerald-700'
              : 'bg-rose-50 text-rose-600'
          )}
        >
          {isPositive ? (
            <TrendingUp className="w-3 h-3" />
          ) : (
            <TrendingDown className="w-3 h-3" />
          )}
          {toPersianDigits(Math.abs(change))}٪
        </div>
        <span className="text-xs text-slate-400">نسبت به ماه گذشته</span>
      </div>

      {subtitle && (
        <p className="text-xs text-slate-400 mt-2">{subtitle}</p>
      )}
    </div>
  );
}
