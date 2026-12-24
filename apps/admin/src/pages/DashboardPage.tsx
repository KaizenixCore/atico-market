import React, { useEffect, useState } from 'react';
import {
  ShoppingCart,
  Users,
  Package,
  DollarSign,
  ArrowUpRight,
  AlertTriangle,
  Trophy,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { StatCard } from '@/components/dashboard/StatCard';
import { RevenueChart } from '@/components/dashboard/RevenueChart';
import { RecentOrders } from '@/components/dashboard/RecentOrders';
import { CardSkeleton } from '@/components/shared/LoadingState';
import {
  getDashboardStats,
  getRevenueChartData,
  getOrdersPlaceholder,
  getProducts,
} from '@/lib/medusa-client';
import { formatCompactNumber, formatCurrency, toPersianDigits } from '@/lib/format';
import type { DashboardStats, RevenueDataPoint, MedusaOrder, MedusaProduct } from '@/types/medusa';

export function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [chartData, setChartData] = useState<RevenueDataPoint[]>([]);
  const [orders, setOrders] = useState<MedusaOrder[]>([]);
  const [products, setProducts] = useState<MedusaProduct[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
      try {
        const [statsData, chart, ordersData, productsData] = await Promise.all([
          getDashboardStats(),
          getRevenueChartData(),
          getOrdersPlaceholder(),
          getProducts({ limit: 10 }),
        ]);
        setStats(statsData);
        setChartData(chart);
        setOrders(ordersData.orders);
        setProducts(productsData.data);
      } catch (err) {
        console.error('Dashboard fetch error:', err);
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, []);

  // Low stock products
  const lowStockProducts = products.filter((p) => {
    const total = p.variants?.reduce((s, v) => s + (v.inventory_quantity || 0), 0) || 0;
    return total <= 5;
  });

  // Top products (by price as placeholder)
  const topProducts = [...products]
    .sort((a, b) => {
      const aPrice = a.variants?.[0]?.prices?.[0]?.amount || 0;
      const bPrice = b.variants?.[0]?.prices?.[0]?.amount || 0;
      return bPrice - aPrice;
    })
    .slice(0, 4);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">داشبورد</h1>
          <p className="text-sm text-slate-500 mt-1">خلاصه‌ای از عملکرد فروشگاه آتیکو مارکت</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 bg-emerald-50 text-emerald-700 px-3 py-1.5 rounded-lg text-sm font-medium border border-emerald-100">
            <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
            فروشگاه آنلاین است
          </div>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)
        ) : stats ? (
          <>
            <StatCard
              title="درآمد کل"
              value={`${formatCompactNumber(stats.totalRevenue)} تومان`}
              change={stats.revenueChange}
              icon={<DollarSign className="w-5 h-5" />}
              iconBg="gradient-indigo"
            />
            <StatCard
              title="کل سفارش‌ها"
              value={toPersianDigits(stats.totalOrders)}
              change={stats.ordersChange}
              icon={<ShoppingCart className="w-5 h-5" />}
              iconBg="gradient-emerald"
            />
            <StatCard
              title="مشتریان"
              value={toPersianDigits(stats.totalCustomers)}
              change={stats.customersChange}
              icon={<Users className="w-5 h-5" />}
              iconBg="gradient-violet"
            />
            <StatCard
              title="محصولات"
              value={toPersianDigits(stats.totalProducts)}
              change={stats.productsChange}
              icon={<Package className="w-5 h-5" />}
              iconBg="gradient-amber"
            />
          </>
        ) : null}
      </div>

      {/* Charts & Recent Orders Row */}
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        {/* Revenue Chart - larger */}
        <div className="xl:col-span-3">
          <RevenueChart data={chartData} isLoading={loading} />
        </div>

        {/* Quick Stats Sidebar */}
        <div className="xl:col-span-2 space-y-4">
          {/* Orders by status */}
          <div className="bg-white rounded-2xl p-5 card-shadow">
            <h3 className="text-sm font-semibold text-slate-800 mb-4">وضعیت سفارش‌ها</h3>
            <div className="space-y-3">
              {[
                { label: 'پرداخت شده', count: 8, color: 'bg-emerald-500', pct: 66 },
                { label: 'در انتظار', count: 3, color: 'bg-amber-500', pct: 25 },
                { label: 'پرداخت نشده', count: 1, color: 'bg-slate-400', pct: 9 },
              ].map((item) => (
                <div key={item.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600">{item.label}</span>
                    <span className="font-medium text-slate-800">{toPersianDigits(item.count)}</span>
                  </div>
                  <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${item.color} rounded-full transition-all duration-700`}
                      style={{ width: `${item.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Low Stock Alert */}
          {lowStockProducts.length > 0 && (
            <div className="bg-amber-50 border border-amber-100 rounded-2xl p-5">
              <div className="flex items-center gap-2 mb-3">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <h3 className="text-sm font-semibold text-amber-800">
                  موجودی کم ({toPersianDigits(lowStockProducts.length)} محصول)
                </h3>
              </div>
              <div className="space-y-2">
                {lowStockProducts.slice(0, 3).map((p) => {
                  const stock = p.variants?.reduce((s, v) => s + (v.inventory_quantity || 0), 0) || 0;
                  return (
                    <div key={p.id} className="flex items-center justify-between">
                      <p className="text-xs text-amber-800 truncate max-w-40">{p.title}</p>
                      <span className="text-xs font-semibold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                        {stock === 0 ? 'ناموجود' : `${toPersianDigits(stock)} عدد`}
                      </span>
                    </div>
                  );
                })}
              </div>
              <Link
                to="/products"
                className="mt-3 flex items-center gap-1 text-xs text-amber-700 font-medium hover:text-amber-800 transition-colors"
              >
                مشاهده همه
                <ArrowUpRight className="w-3 h-3" />
              </Link>
            </div>
          )}

          {/* Top Products */}
          <div className="bg-white rounded-2xl p-5 card-shadow">
            <div className="flex items-center gap-2 mb-4">
              <Trophy className="w-4 h-4 text-amber-500" />
              <h3 className="text-sm font-semibold text-slate-800">پرفروش‌ترین‌ها</h3>
            </div>
            {loading ? (
              <div className="space-y-3">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <div className="w-8 h-8 bg-slate-100 rounded-lg animate-pulse" />
                    <div className="flex-1 space-y-1">
                      <div className="h-3 bg-slate-100 rounded w-3/4 animate-pulse" />
                      <div className="h-2.5 bg-slate-100 rounded w-1/2 animate-pulse" />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-3">
                {topProducts.map((product, idx) => {
                  const price = product.variants?.[0]?.prices?.[0];
                  return (
                    <div key={product.id} className="flex items-center gap-3">
                      <span className="w-5 text-xs font-bold text-slate-400 text-center">
                        {toPersianDigits(idx + 1)}
                      </span>
                      <div className="w-8 h-8 rounded-lg overflow-hidden bg-slate-100 flex-shrink-0">
                        {product.thumbnail ? (
                          <img src={product.thumbnail} alt={product.title} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <Package className="w-4 h-4 text-slate-400" />
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-slate-700 truncate">{product.title}</p>
                        {price && (
                          <p className="text-xs text-slate-400">
                            {formatCurrency(price.amount, price.currency_code)}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Recent Orders */}
      <RecentOrders orders={orders} isLoading={loading} />
    </div>
  );
}
