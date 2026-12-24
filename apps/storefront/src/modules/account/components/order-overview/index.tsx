"use client"

import { toPersianDigits } from "@lib/util/fa-num"
import { formatJalaliDateOnly } from "@lib/date-utils"
import { HttpTypes } from "@medusajs/types"
import LocalizedClientLink from "@modules/common/components/localized-client-link"

const OrderOverview = ({ orders }: { orders: HttpTypes.StoreOrder[] }) => {
  if (orders?.length) {
    return (
      <div className="space-y-4">
        {orders.map((order) => (
          <div
            key={order.id}
            className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm transition-all hover:shadow-md sm:p-6"
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              {/* اطلاعات اصلی */}
              <div className="flex flex-1 flex-col gap-3">
                {/* ردیف بالا: شماره + وضعیت */}
                <div className="flex items-center gap-3">
                  <span className="text-base font-bold text-slate-900">
                    سفارش #{toPersianDigits(order.display_id || "")}
                  </span>
                  <OrderStatusBadge status={((order as any)?.metadata?.display_status) || order.status || ""} />
                </div>

                {/* ردیف پایین: تاریخ + مبلغ */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-500">
                  <span>{formatJalaliDateOnly(order.created_at)}</span>
                  <span className="h-4 w-px bg-slate-200" />
                  <span className="font-bold text-slate-900">
                    {formatPrice(order.total || 0, order.currency_code || "")}
                  </span>
                  {order.items && (
                    <>
                      <span className="h-4 w-px bg-slate-200" />
                      <span>{toPersianDigits(order.items.length)} کالا</span>
                    </>
                  )}
                </div>
              </div>

              {/* دکمه جزئیات */}
              <LocalizedClientLink
                href={`/account/orders/${order.id}`}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-all hover:bg-orange-600 hover:shadow-md"
              >
                مشاهده جزئیات
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="rotate-180">
                  <path d="M9 18L15 12L9 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </LocalizedClientLink>
            </div>
          </div>
        ))}
      </div>
    )
  }

  // حالت خالی - بدون سفارش
  return (
    <div className="flex flex-col items-center py-16 text-center">
      <div className="mb-6 rounded-2xl bg-slate-50 p-8">
        <svg width="64" height="64" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className="text-slate-300">
          <path d="M16 4H18C18.5304 4 19.0391 4.21071 19.4142 4.58579C19.7893 4.96086 20 5.46957 20 6V20C20 20.5304 19.7893 21.0391 19.4142 21.4142C19.0391 21.7893 18.5304 22 18 22H6C5.46957 22 4.96086 21.7893 4.58579 21.4142C4.21071 21.0391 4 20.5304 4 20V6C4 5.46957 4.21071 4.96086 4.58579 4.58579C4.96086 4.21071 5.46957 4 6 4H8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          <path d="M9 2H15C15.5523 2 16 2.44772 16 3V5C16 5.55228 15.5523 6 15 6H9C8.44772 6 8 5.55228 8 5V3C8 2.44772 8.44772 2 9 2Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          <path d="M12 12V16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          <path d="M10 14H14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </div>
      <h2 className="text-xl font-bold text-slate-800">هنوز سفارشی ثبت نکرده‌اید</h2>
      <p className="mt-2 text-sm text-slate-500">
        اولین خرید خود را از فروشگاه آتیکو شروع کنید و از محصولات با کیفیت ما لذت ببرید.
      </p>
      <LocalizedClientLink
        href="/store"
        className="mt-6 inline-flex items-center gap-2 rounded-xl bg-orange-500 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-orange-500/20 transition-all hover:bg-orange-600"
      >
        شروع خرید
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="rotate-180">
          <path d="M5 12H19" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          <path d="M12 5L19 12L12 19" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </LocalizedClientLink>
    </div>
  )
}

// تابع badge وضعیت سفارش
const OrderStatusBadge = ({ status }: { status: string }) => {
  const statusConfig: Record<string, { label: string; classes: string }> = {
    pending:          { label: "در انتظار",            classes: "bg-yellow-100 text-yellow-700" },
    requires_action:  { label: "نیاز به بررسی",        classes: "bg-orange-100 text-orange-700" },
    confirmed:        { label: "تأیید شده",            classes: "bg-blue-100 text-blue-700" },
    processing:       { label: "در حال آماده‌سازی",    classes: "bg-blue-100 text-blue-700" },
    shipped:          { label: "ارسال شده",            classes: "bg-purple-100 text-purple-700" },
    delivered:        { label: "تحویل داده شده",       classes: "bg-green-100 text-green-700" },
    completed:        { label: "تکمیل شده",            classes: "bg-green-100 text-green-700" },
    cancelled:        { label: "لغو شده",              classes: "bg-red-100 text-red-700" },
    canceled:         { label: "لغو شده",              classes: "bg-red-100 text-red-700" },
    returned:         { label: "مرجوع شده",            classes: "bg-gray-100 text-gray-700" },
  }

  const config = statusConfig[status] || {
    label: "نامشخص",
    classes: "bg-gray-100 text-gray-700",
  }

  return (
    <span className={`rounded-lg px-2.5 py-0.5 text-xs font-bold ${config.classes}`}>
      {config.label}
    </span>
  )
}

// تابع فرمت قیمت فارسی
const formatPrice = (amount: number, currencyCode: string): string => {
  const code = currencyCode?.toLowerCase()
  let displayAmount = amount

  if (code === "irr") {
    displayAmount = Math.round(amount / 10)
  }

  const parts = String(displayAmount).split(".")
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, "٬")

  const toPersian = (num: string) =>
    num.replace(/[0-9]/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[parseInt(d)])

  const formatted = parts.length > 1
    ? `${toPersian(parts[0])}.${toPersian(parts[1])}`
    : toPersian(parts[0])

  if (code === "irr" || code === "irt") {
    return `${formatted} تومان`
  }

  return `${formatted} ${currencyCode?.toUpperCase() || ""}`
}

export default OrderOverview