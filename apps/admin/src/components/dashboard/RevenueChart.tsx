import React, { useMemo, useState } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
} from 'recharts';
import { cn } from '@/lib/utils';
import { formatCompactNumber, toPersianDigits } from '@/lib/format';
import type { RevenueDataPoint } from '@/types/medusa';

interface RevenueChartProps {
  data: RevenueDataPoint[];
  isLoading?: boolean;
}

type ChartType = 'area' | 'bar';
type DataKey = 'revenue' | 'orders';

type TooltipPayloadItem = {
  value: number;
  name: string;
  color: string;
};

const CustomTooltip = ({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string;
}) => {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  return (
    <div className="bg-white rounded-xl shadow-lg border border-slate-100 p-3 text-right">
      <p className="text-xs font-semibold text-slate-700 mb-2">{label}</p>

      {payload.map((entry) => (
        <div key={entry.name} className="flex items-center gap-2 text-xs">
          <div
            className="w-2 h-2 rounded-full flex-shrink-0"
            style={{ backgroundColor: entry.color }}
          />

          <span className="text-slate-500">
            {entry.name === 'revenue' ? 'درآمد' : 'سفارش'}:
          </span>

          <span className="font-semibold text-slate-800">
            {entry.name === 'revenue'
              ? `${formatCompactNumber(Number(entry.value || 0))} تومان`
              : `${toPersianDigits(Number(entry.value || 0))} سفارش`}
          </span>
        </div>
      ))}
    </div>
  );
};

export function RevenueChart({ data, isLoading = false }: RevenueChartProps) {
  const [chartType, setChartType] = useState<ChartType>('area');
  const [activeKey, setActiveKey] = useState<DataKey>('revenue');

  const safeData = useMemo(() => {
    if (!Array.isArray(data)) {
      return [];
    }

    return data.map((item) => ({
      ...item,
      revenue: Number(item.revenue || 0),
      orders: Number(item.orders || 0),
    }));
  }, [data]);

  const lineColor = activeKey === 'revenue' ? '#6366f1' : '#10b981';
  const gradientId = activeKey === 'revenue' ? 'colorRevenue' : 'colorOrders';

  const renderYAxisTick = (value: number) => {
    if (activeKey === 'revenue') {
      return formatCompactNumber(Number(value || 0));
    }

    return toPersianDigits(Number(value || 0));
  };

  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl p-6 card-shadow">
        <div className="flex items-center justify-between mb-6">
          <div className="h-5 bg-slate-100 rounded w-32 animate-pulse" />
          <div className="h-8 bg-slate-100 rounded-lg w-32 animate-pulse" />
        </div>

        <div className="h-64 bg-slate-50 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (safeData.length === 0) {
    return (
      <div className="bg-white rounded-2xl p-5 sm:p-6 card-shadow">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <div>
            <h3 className="text-base font-semibold text-slate-800">
              نمودار فروش
            </h3>

            <p className="text-xs text-slate-400 mt-0.5">
              عملکرد فروش سال جاری
            </p>
          </div>
        </div>

        <div className="h-64 flex items-center justify-center rounded-xl bg-slate-50 border border-dashed border-slate-200">
          <div className="text-center">
            <p className="text-sm font-medium text-slate-600">
              هنوز داده‌ای برای نمودار وجود ندارد
            </p>

            <p className="text-xs text-slate-400 mt-1">
              بعد از ثبت سفارش‌ها، نمودار فروش اینجا نمایش داده می‌شود.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl p-5 sm:p-6 card-shadow">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div>
          <h3 className="text-base font-semibold text-slate-800">
            نمودار فروش
          </h3>

          <p className="text-xs text-slate-400 mt-0.5">
            عملکرد فروش سال جاری
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Chart type toggle */}
          <div className="flex bg-slate-100 rounded-lg p-0.5">
            {(['area', 'bar'] as ChartType[]).map((type) => (
              <button
                type="button"
                key={type}
                onClick={() => setChartType(type)}
                className={cn(
                  'px-3 py-1.5 text-xs font-medium rounded-md transition-all',
                  chartType === type
                    ? 'bg-white text-slate-800 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700'
                )}
              >
                {type === 'area' ? 'ناحیه‌ای' : 'میله‌ای'}
              </button>
            ))}
          </div>

          {/* Data key toggle */}
          <div className="flex bg-slate-100 rounded-lg p-0.5">
            {(['revenue', 'orders'] as DataKey[]).map((key) => (
              <button
                type="button"
                key={key}
                onClick={() => setActiveKey(key)}
                className={cn(
                  'px-3 py-1.5 text-xs font-medium rounded-md transition-all',
                  activeKey === key
                    ? 'bg-white text-slate-800 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700'
                )}
              >
                {key === 'revenue' ? 'درآمد' : 'سفارش'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Chart */}
      <div className="h-64" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          {chartType === 'area' ? (
            <AreaChart
              data={safeData}
              margin={{ top: 5, right: 10, left: 10, bottom: 0 }}
            >
              <defs>
                <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6366f1" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                </linearGradient>

                <linearGradient id="colorOrders" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                </linearGradient>
              </defs>

              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />

              <XAxis
                dataKey="month"
                tick={{ fontSize: 11, fill: '#94a3b8', fontFamily: 'Vazirmatn' }}
                axisLine={false}
                tickLine={false}
                minTickGap={10}
              />

              <YAxis
                tick={{ fontSize: 10, fill: '#94a3b8', fontFamily: 'Vazirmatn' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(value) => renderYAxisTick(Number(value || 0))}
              />

              <Tooltip content={<CustomTooltip />} />

              <Area
                type="monotone"
                dataKey={activeKey}
                stroke={lineColor}
                strokeWidth={2.5}
                fill={`url(#${gradientId})`}
                dot={false}
                activeDot={{ r: 4, strokeWidth: 0 }}
                isAnimationActive
              />
            </AreaChart>
          ) : (
            <BarChart
              data={safeData}
              margin={{ top: 5, right: 10, left: 10, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />

              <XAxis
                dataKey="month"
                tick={{ fontSize: 11, fill: '#94a3b8', fontFamily: 'Vazirmatn' }}
                axisLine={false}
                tickLine={false}
                minTickGap={10}
              />

              <YAxis
                tick={{ fontSize: 10, fill: '#94a3b8', fontFamily: 'Vazirmatn' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(value) => renderYAxisTick(Number(value || 0))}
              />

              <Tooltip content={<CustomTooltip />} />

              <Bar
                dataKey={activeKey}
                fill={lineColor}
                radius={[4, 4, 0, 0]}
                maxBarSize={40}
                isAnimationActive
              />
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}
