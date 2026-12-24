import React, { useEffect, useState } from 'react';
import {
  BarChart2,
  TrendingUp,
  DollarSign,
  ShoppingCart,
  Users,
  ArrowUpRight,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
  BarChart,
  Bar,
} from 'recharts';
import { PageHeader } from '@/components/shared/PageHeader';
import { getRevenueChartData } from '@/lib/medusa-client';
import { formatCompactNumber, toPersianDigits } from '@/lib/format';
import type { RevenueDataPoint } from '@/types/medusa';

const COLORS = ['#6366f1', '#10b981', '#f59e0b', '#f43f5e', '#8b5cf6'];

const categoryData = [
  { name: 'پوشاک', value: 35 },
  { name: 'کفش', value: 25 },
  { name: 'الکترونیک', value: 20 },
  { name: 'اکسسوری', value: 12 },
  { name: 'سایر', value: 8 },
];

const weeklyData = [
  { day: 'شنبه', orders: 12, revenue: 8_500_000 },
  { day: 'یکشنبه', orders: 18, revenue: 13_200_000 },
  { day: 'دوشنبه', orders: 15, revenue: 9_800_000 },
  { day: 'سه‌شنبه', orders: 22, revenue: 16_400_000 },
  { day: 'چهارشنبه', orders: 19, revenue: 14_100_000 },
  { day: 'پنجشنبه', orders: 28, revenue: 21_600_000 },
  { day: 'جمعه', orders: 31, revenue: 24_800_000 },
];

const CustomTooltip = ({ active, payload, label }: { active?: boolean; payload?: { value: number; name: string }[]; label?: string }) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-white rounded-xl shadow-lg border border-slate-100 p-3 text-right">
        <p className="text-xs font-semibold text-slate-700 mb-1">{label}</p>
        {payload.map((entry, i) => (
          <p key={i} className="text-xs text-slate-600">
            {entry.name === 'revenue' ? `${formatCompactNumber(entry.value)} تومان` : `${toPersianDigits(entry.value)} سفارش`}
          </p>
        ))}
      </div>
    );
  }
  return null;
};

export function ReportsPage() {
  const [chartData, setChartData] = useState<RevenueDataPoint[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getRevenueChartData().then((data) => {
      setChartData(data);
      setLoading(false);
    });
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader title="گزارش‌ها" subtitle="تحلیل عملکرد و آمار فروشگاه" />

      {/* KPI Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          { title: 'درآمد این ماه', value: '۲۸.۴ میلیون', change: '+۱۲.۵٪', icon: <DollarSign className="w-5 h-5" />, color: 'from-indigo-500 to-violet-600' },
          { title: 'سفارش‌های هفته', value: '۱۴۵', change: '+۸.۳٪', icon: <ShoppingCart className="w-5 h-5" />, color: 'from-emerald-500 to-teal-600' },
          { title: 'مشتریان جدید', value: '۸۷', change: '+۱۵.۲٪', icon: <Users className="w-5 h-5" />, color: 'from-amber-500 to-orange-600' },
          { title: 'نرخ تبدیل', value: '۳.۸٪', change: '+۰.۵٪', icon: <TrendingUp className="w-5 h-5" />, color: 'from-rose-500 to-pink-600' },
        ].map((kpi) => (
          <div key={kpi.title} className="bg-white rounded-2xl p-5 card-shadow">
            <div className="flex items-start justify-between mb-3">
              <p className="text-sm text-slate-500">{kpi.title}</p>
              <div className={`w-9 h-9 bg-gradient-to-br ${kpi.color} rounded-xl flex items-center justify-center text-white shadow-sm`}>
                {kpi.icon}
              </div>
            </div>
            <p className="text-xl font-bold text-slate-900">{kpi.value}</p>
            <div className="flex items-center gap-1 mt-1">
              <ArrowUpRight className="w-3 h-3 text-emerald-500" />
              <span className="text-xs text-emerald-600 font-medium">{kpi.change}</span>
              <span className="text-xs text-slate-400">نسبت به قبل</span>
            </div>
          </div>
        ))}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Monthly Revenue Chart */}
        <div className="xl:col-span-2 bg-white rounded-2xl p-5 card-shadow">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="text-base font-semibold text-slate-800">درآمد ماهانه</h3>
              <p className="text-xs text-slate-400 mt-0.5">نمودار درآمد سال جاری</p>
            </div>
            <BarChart2 className="w-5 h-5 text-slate-400" />
          </div>
          <div className="h-56" dir="ltr">
            {loading ? (
              <div className="h-full bg-slate-50 rounded-xl animate-pulse" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="colorRev" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.15} />
                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="month" tick={{ fontSize: 10, fill: '#94a3b8', fontFamily: 'Vazirmatn' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: '#94a3b8', fontFamily: 'Vazirmatn' }} axisLine={false} tickLine={false} tickFormatter={(v) => formatCompactNumber(v)} />
                  <Tooltip content={<CustomTooltip />} />
                  <Area type="monotone" dataKey="revenue" stroke="#6366f1" strokeWidth={2.5} fill="url(#colorRev)" dot={false} activeDot={{ r: 4 }} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Category Pie Chart */}
        <div className="bg-white rounded-2xl p-5 card-shadow">
          <div className="mb-5">
            <h3 className="text-base font-semibold text-slate-800">فروش بر اساس دسته</h3>
            <p className="text-xs text-slate-400 mt-0.5">سهم هر دسته‌بندی</p>
          </div>
          <div className="h-44" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={categoryData}
                  cx="50%"
                  cy="50%"
                  innerRadius={48}
                  outerRadius={72}
                  paddingAngle={3}
                  dataKey="value"
                >
                  {categoryData.map((_, index) => (
                    <Cell key={index} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(value) => [`${value}٪`, '']} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-1.5 mt-2">
            {categoryData.map((item, i) => (
              <div key={item.name} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                  <span className="text-xs text-slate-600">{item.name}</span>
                </div>
                <span className="text-xs font-semibold text-slate-800">{toPersianDigits(item.value)}٪</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Weekly Chart */}
      <div className="bg-white rounded-2xl p-5 card-shadow">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h3 className="text-base font-semibold text-slate-800">سفارش‌های هفتگی</h3>
            <p className="text-xs text-slate-400 mt-0.5">تعداد سفارش روزانه هفته جاری</p>
          </div>
        </div>
        <div className="h-52" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={weeklyData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#94a3b8', fontFamily: 'Vazirmatn' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 10, fill: '#94a3b8', fontFamily: 'Vazirmatn' }} axisLine={false} tickLine={false} />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="orders" fill="#6366f1" radius={[4, 4, 0, 0]} maxBarSize={40} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
