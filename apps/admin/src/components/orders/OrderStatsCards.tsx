import React from 'react';
import { ShoppingBag, CheckCircle2, Clock, Wallet } from 'lucide-react';
import { cn } from '@/lib/utils';
import { toPersianDigits, formatCurrency } from '@/lib/format';

export interface OrderStats {
  totalOrders: number;
  paidOrders: number;
  awaitingOrders: number;
  confirmedRevenue: number;
  currencyCode: string;
}

interface StatCardProps {
  label: string;
  value: string;
  icon: React.ReactNode;
  accentColor: string;
  bgColor: string;
  iconBgColor: string;
}

function StatCard({ label, value, icon, accentColor, bgColor, iconBgColor }: StatCardProps) {
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-2xl border p-4 sm:p-5 transition-all duration-200 hover:shadow-md',
        bgColor
      )}
    >
      <div className="flex items-start justify-between">
        <div className="space-y-2">
          <p className="text-xs sm:text-sm font-medium text-slate-500">{label}</p>
          <p className={cn('text-xl sm:text-2xl font-bold tracking-tight', accentColor)}>
            {value}
          </p>
        </div>
        <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center shrink-0', iconBgColor)}>
          {icon}
        </div>
      </div>
      {/* Decorative gradient dot */}
      <div className={cn(
        'absolute -bottom-2 -left-2 w-16 h-16 rounded-full opacity-5',
        accentColor.replace('text-', 'bg-')
      )} />
    </div>
  );
}

interface OrderStatsCardsProps {
  stats: OrderStats;
  className?: string;
}

export function OrderStatsCards({ stats, className }: OrderStatsCardsProps) {
  const cards: StatCardProps[] = [
    {
      label: 'کل سفارش‌ها',
      value: toPersianDigits(stats.totalOrders),
      icon: <ShoppingBag className="w-5 h-5 text-indigo-600" />,
      accentColor: 'text-indigo-700',
      bgColor: 'bg-white border-indigo-100',
      iconBgColor: 'bg-indigo-50',
    },
    {
      label: 'پرداخت شده',
      value: toPersianDigits(stats.paidOrders),
      icon: <CheckCircle2 className="w-5 h-5 text-emerald-600" />,
      accentColor: 'text-emerald-700',
      bgColor: 'bg-white border-emerald-100',
      iconBgColor: 'bg-emerald-50',
    },
    {
      label: 'در انتظار',
      value: toPersianDigits(stats.awaitingOrders),
      icon: <Clock className="w-5 h-5 text-amber-600" />,
      accentColor: 'text-amber-700',
      bgColor: 'bg-white border-amber-100',
      iconBgColor: 'bg-amber-50',
    },
    {
      label: 'درآمد تأیید شده',
      value: formatCurrency(stats.confirmedRevenue, stats.currencyCode),
      icon: <Wallet className="w-5 h-5 text-blue-600" />,
      accentColor: 'text-blue-700',
      bgColor: 'bg-white border-blue-100',
      iconBgColor: 'bg-blue-50',
    },
  ];

  return (
    <div className={cn('grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4', className)}>
      {cards.map((card) => (
        <StatCard key={card.label} {...card} />
      ))}
    </div>
  );
}

/**
 * Compute real order stats from an array of orders
 */
export function computeOrderStats(
  orders: Array<{ payment_status: string; total: number; currency_code: string }>
): OrderStats {
  const totalOrders = orders.length;
  const paidOrders = orders.filter(
    (o) => o.payment_status === 'captured' || o.payment_status === 'authorized'
  ).length;
  const awaitingOrders = orders.filter(
    (o) =>
      o.payment_status === 'awaiting' ||
      o.payment_status === 'not_paid' ||
      o.payment_status === 'requires_action'
  ).length;
  const confirmedRevenue = orders
    .filter((o) => o.payment_status === 'captured' || o.payment_status === 'authorized')
    .reduce((sum, o) => sum + o.total, 0);
  const currencyCode = orders.length > 0 ? orders[0].currency_code : 'IRR';

  return {
    totalOrders,
    paidOrders,
    awaitingOrders,
    confirmedRevenue,
    currencyCode,
  };
}