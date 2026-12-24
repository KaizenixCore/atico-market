import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatCurrency, formatRelativeTime, toPersianDigits } from '@/lib/format';
import type { MedusaOrder } from '@/types/medusa';

interface RecentOrdersProps {
  orders: MedusaOrder[];
  isLoading?: boolean;
}

const paymentStatusMap: Record<string, { label: string; class: string }> = {
  captured: { label: 'پرداخت شده', class: 'bg-emerald-50 text-emerald-700' },
  awaiting: { label: 'در انتظار', class: 'bg-amber-50 text-amber-700' },
  not_paid: { label: 'پرداخت نشده', class: 'bg-slate-100 text-slate-600' },
  refunded: { label: 'برگشت داده', class: 'bg-rose-50 text-rose-600' },
  partially_refunded: { label: 'بازگشت جزئی', class: 'bg-orange-50 text-orange-600' },
  canceled: { label: 'لغو شده', class: 'bg-red-50 text-red-600' },
};

export function RecentOrders({ orders, isLoading = false }: RecentOrdersProps) {
  return (
    <div className="bg-white rounded-2xl card-shadow overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
        <div>
          <h3 className="text-base font-semibold text-slate-800">آخرین سفارش‌ها</h3>
          <p className="text-xs text-slate-400 mt-0.5">سفارش‌های اخیر فروشگاه</p>
        </div>
        <Link
          to="/orders"
          className="inline-flex items-center gap-1 text-xs text-indigo-600 font-medium hover:text-indigo-700 transition-colors"
        >
          مشاهده همه
          <ArrowLeft className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="divide-y divide-slate-50">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 px-5 py-3.5">
              <div className="w-8 h-8 bg-slate-100 rounded-lg animate-pulse flex-shrink-0" />
              <div className="flex-1 space-y-1.5">
                <div className="h-3.5 bg-slate-100 rounded w-1/3 animate-pulse" />
                <div className="h-3 bg-slate-100 rounded w-1/4 animate-pulse" />
              </div>
              <div className="h-5 bg-slate-100 rounded-full w-20 animate-pulse" />
              <div className="h-4 bg-slate-100 rounded w-16 animate-pulse" />
            </div>
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="py-12 text-center">
          <p className="text-sm text-slate-400">هیچ سفارشی ثبت نشده است</p>
        </div>
      ) : (
        <div className="divide-y divide-slate-50">
          {orders.slice(0, 6).map((order) => {
            const statusInfo = paymentStatusMap[order.payment_status] || {
              label: order.payment_status,
              class: 'bg-slate-100 text-slate-600',
            };
            const customerName =
              order.customer?.first_name && order.customer?.last_name
                ? `${order.customer.first_name} ${order.customer.last_name}`
                : order.email;

            return (
              <div
                key={order.id}
                className="flex items-center gap-3 px-5 py-3.5 hover:bg-slate-50/70 transition-colors group"
              >
                {/* Order ID Avatar */}
                <div className="w-9 h-9 bg-gradient-to-br from-indigo-50 to-violet-50 rounded-xl flex items-center justify-center flex-shrink-0">
                  <span className="text-xs font-bold text-indigo-600">
                    #{toPersianDigits(order.display_id)}
                  </span>
                </div>

                {/* Customer Info */}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-800 truncate">{customerName}</p>
                  <p className="text-xs text-slate-400 mt-0.5">{formatRelativeTime(order.created_at)}</p>
                </div>

                {/* Payment Status */}
                <span className={cn(
                  'text-xs font-medium px-2 py-0.5 rounded-full flex-shrink-0 hidden sm:inline-flex',
                  statusInfo.class
                )}>
                  {statusInfo.label}
                </span>

                {/* Total */}
                <p className="text-sm font-semibold text-slate-800 flex-shrink-0 tabular-nums">
                  {formatCurrency(order.total, order.currency_code)}
                </p>

                {/* Link */}
                <Link
                  to={`/orders/${order.id}`}
                  className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded-lg hover:bg-slate-100 flex-shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                </Link>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
