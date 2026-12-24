import { toPersianDigits, formatPersianNumber } from "@lib/util/fa-num"
import { formatJalaliDateOnly } from "@lib/date-utils"
import { convertToLocale } from "@lib/util/money"
import { HttpTypes } from "@medusajs/types"
import LocalizedClientLink from "@modules/common/components/localized-client-link"

type OverviewProps = {
  customer: HttpTypes.StoreCustomer | null
  orders: HttpTypes.StoreOrder[] | null
}

const Overview = ({ customer, orders }: OverviewProps) => {
  const firstName = customer?.first_name || ""
  const addressCount = customer?.addresses?.length || 0
  // سفارش‌های تحویل شده برای آمار — از metadata.display_status استفاده می‌کند
  const deliveredOrders = orders?.filter((o) => ((o as any)?.metadata?.display_status) === "delivered" || ((o as any)?.metadata?.display_status) === "completed").length || 0
  const totalOrders = orders?.length || 0

  // محاسبه درصد تکمیل پروفایل
  const getProfileCompletion = (c: HttpTypes.StoreCustomer | null) => {
    if (!c) return 0
    let count = 0
    if (c.email) count++
    if (c.first_name && c.last_name) count++
    if (c.phone) count++
    if (c.addresses?.find((a) => a.is_default_billing)) count++
    return Math.round((count / 4) * 100)
  }

  const profileCompletion = getProfileCompletion(customer)

  const statsCards = [
    {
      label: "سفارش‌ها",
      value: toPersianDigits(totalOrders),
      icon: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M16 4H18C18.5304 4 19.0391 4.21071 19.4142 4.58579C19.7893 4.96086 20 5.46957 20 6V20C20 20.5304 19.7893 21.0391 19.4142 21.4142C19.0391 21.7893 18.5304 22 18 22H6C5.46957 22 4.96086 21.7893 4.58579 21.4142C4.21071 21.0391 4 20.5304 4 20V6C4 5.46957 4.21071 4.96086 4.58579 4.58579C4.96086 4.21071 5.46957 4 6 4H8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          <path d="M15 2H9C8.44772 2 8 2.44772 8 3V5C8 5.55228 8.44772 6 9 6H15C15.5523 6 16 5.55228 16 5V3C16 2.44772 15.5523 2 15 2Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      ),
      bgColor: "bg-blue-50",
      iconColor: "text-blue-600",
    },
    {
      label: "آدرس‌ها",
      value: toPersianDigits(addressCount),
      icon: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M12 2C8.13 2 5 5.13 5 9C5 14.25 12 22 12 22C12 22 19 14.25 19 9C19 5.13 15.87 2 12 2ZM12 11.5C10.62 11.5 9.5 10.38 9.5 9C9.5 7.62 10.62 6.5 12 6.5C13.38 6.5 14.5 7.62 14.5 9C14.5 10.38 13.38 11.5 12 11.5Z" fill="currentColor" />
        </svg>
      ),
      bgColor: "bg-amber-50",
      iconColor: "text-amber-600",
    },
    {
      label: "تکمیل پروفایل",
      value: `${toPersianDigits(profileCompletion)}%`,
      icon: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M22 11.08V12C21.9988 14.1564 21.3005 16.2547 20.0093 17.9818C18.7182 19.709 16.9033 20.9725 14.8354 21.5839C12.7674 22.1953 10.5573 22.1219 8.53447 21.3746C6.51168 20.6273 4.78465 19.2461 3.61096 17.4371C2.43727 15.628 1.87979 13.4881 2.02168 11.3363C2.16356 9.18455 2.99721 7.13631 4.39828 5.49706C5.79935 3.85781 7.69279 2.71537 9.79619 2.24013C11.8996 1.7649 14.1003 1.98232 16.07 2.85999" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          <path d="M22 4L12 14.01L9 11.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      ),
      bgColor: "bg-green-50",
      iconColor: "text-green-600",
    },
  ]

  const recentOrders = orders?.slice(0, 3) || []

  const quickLinks = [
    {
      label: "سفارش‌های من",
      href: "/account/orders",
      icon: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M9 5H7C6.46957 5 5.96086 5.21071 5.58579 5.58579C5.21071 5.96086 5 6.46957 5 7V19C5 19.5304 5.21071 20.0391 5.58579 20.4142C5.96086 20.7893 6.46957 21 7 21H17C17.5304 21 18.0391 20.7893 18.4142 20.4142C18.7893 20.0391 19 19.5304 19 19V7C19 6.46957 18.7893 5.96086 18.4142 5.58579C18.0391 5.21071 17.5304 5 17 5H15" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          <path d="M9 5C9 4.46957 9.21071 3.96086 9.58579 3.58579C9.96086 3.21071 10.4696 3 11 3H13C13.5304 3 14.0391 3.21071 14.4142 3.58579C14.7893 3.96086 15 4.46957 15 5C15 5.53043 14.7893 6.03914 14.4142 6.41421C14.0391 6.78929 13.5304 7 13 7H11C10.4696 7 9.96086 6.78929 9.58579 6.41421C9.21071 6.03914 9 5.53043 9 5Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      ),
      color: "from-blue-500 to-blue-600",
    },
    {
      label: "آدرس‌های من",
      href: "/account/addresses",
      icon: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M12 2C8.13 2 5 5.13 5 9C5 14.25 12 22 12 22C12 22 19 14.25 19 9C19 5.13 15.87 2 12 2Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          <path d="M12 11.5C13.3807 11.5 14.5 10.3807 14.5 9C14.5 7.61929 13.3807 6.5 12 6.5C10.6193 6.5 9.5 7.61929 9.5 9C9.5 10.3807 10.6193 11.5 12 11.5Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      ),
      color: "from-amber-500 to-orange-600",
    },
    {
      label: "اطلاعات حساب",
      href: "/account/profile",
      icon: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M20 21V19C20 17.9391 19.5786 16.9217 18.8284 16.1716C18.0783 15.4214 17.0609 15 16 15H8C6.93913 15 5.92172 15.4214 5.17157 16.1716C4.42143 16.9217 4 17.9391 4 19V21" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          <path d="M12 11C14.2091 11 16 9.20914 16 7C16 4.79086 14.2091 3 12 3C9.79086 3 8 4.79086 8 7C8 9.20914 9.79086 11 12 11Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      ),
      color: "from-purple-500 to-purple-600",
    },
  ]

  return (
    <div data-testid="overview-page-wrapper" className="space-y-6">
      {/* ===== کارت خوش‌آمدگویی ===== */}
      <div className="rounded-2xl bg-gradient-to-br from-orange-500 to-rose-600 p-6 text-white shadow-lg shadow-orange-500/20 sm:p-8">
        <h1 className="text-xl font-black sm:text-2xl">
          سلام {firstName || "کاربر عزیز"}! 👋
        </h1>
        <p className="mt-2 text-sm text-white/80 sm:text-base">
          خوش آمدید به آتیکو مارکت. از اینجا می‌توانید حساب خود را مدیریت کنید.
        </p>
      </div>

      {/* ===== کارت‌های آماری ===== */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {statsCards.map((stat, idx) => (
          <div
            key={idx}
            className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm transition-all hover:shadow-md"
          >
            <div className="flex items-center justify-between">
              <div className={`rounded-xl ${stat.bgColor} p-3 ${stat.iconColor}`}>
                {stat.icon}
              </div>
              <span className="text-2xl font-black text-slate-900">{stat.value}</span>
            </div>
            <p className="mt-3 text-sm font-medium text-slate-600">{stat.label}</p>
            {/* progress bar برای تکمیل پروفایل */}
            {idx === 2 && (
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-gradient-to-l from-orange-500 to-rose-500 transition-all duration-500"
                  style={{ width: `${profileCompletion}%` }}
                />
              </div>
            )}
          </div>
        ))}
      </div>

      {/* ===== آخرین سفارش‌ها ===== */}
      <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">آخرین سفارش‌ها</h2>
          {recentOrders.length > 0 && (
            <LocalizedClientLink
              href="/account/orders"
              className="text-sm font-bold text-orange-600 hover:text-orange-700"
            >
              مشاهده همه
            </LocalizedClientLink>
          )}
        </div>

        {recentOrders.length > 0 ? (
          <div className="space-y-3">
            {recentOrders.map((order) => (
              <div
                key={order.id}
                className="flex flex-col gap-3 rounded-xl border border-gray-100 bg-gray-50/50 p-4 transition-all hover:border-orange-200 hover:bg-orange-50/50 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:gap-6">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">
                      سفارش #{toPersianDigits(order.display_id || "")}
                    </span>
                    <OrderStatusBadge status={((order as any)?.metadata?.display_status) || ""} />
                  </div>
                  <div className="text-xs text-slate-500">
                    {formatJalaliDateOnly(order.created_at)}
                  </div>
                  <div className="text-sm font-bold text-slate-900">
                    {formatPrice(order.total || 0, order.currency_code || "")}
                  </div>
                </div>
                <LocalizedClientLink
                  href={`/account/orders/${order.id}`}
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-orange-500 px-4 py-2 text-xs font-bold text-white transition-all hover:bg-orange-600"
                >
                  مشاهده جزئیات
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="rotate-180">
                    <path d="M9 18L15 12L9 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                </LocalizedClientLink>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center py-10 text-center">
            <div className="mb-4 rounded-2xl bg-slate-50 p-6">
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className="text-slate-300">
                <path d="M16 4H18C18.5304 4 19.0391 4.21071 19.4142 4.58579C19.7893 4.96086 20 5.46957 20 6V20C20 20.5304 19.7893 21.0391 19.4142 21.4142C19.0391 21.7893 18.5304 22 18 22H6C5.46957 22 4.96086 21.7893 4.58579 21.4142C4.21071 21.0391 4 20.5304 4 20V6C4 5.46957 4.21071 4.96086 4.58579 4.58579C4.96086 4.21071 5.46957 4 6 4H8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M9 2H15C15.5523 2 16 2.44772 16 3V5C16 5.55228 15.5523 6 15 6H9C8.44772 6 8 5.55228 8 5V3C8 2.44772 8.44772 2 9 2Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>
            <p className="text-base font-bold text-slate-700">هنوز سفارشی ثبت نشده</p>
            <p className="mt-1 text-sm text-slate-500">
              اولین خرید خود را از فروشگاه آتیکو تجربه کنید.
            </p>
            <LocalizedClientLink
              href="/store"
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-orange-500 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-orange-500/20 transition-all hover:bg-orange-600"
            >
              شروع خرید
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="rotate-180">
                <path d="M5 12H19" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M12 5L19 12L12 19" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </LocalizedClientLink>
          </div>
        )}
      </div>

      {/* ===== دسترسی سریع ===== */}
      <div>
        <h2 className="mb-4 text-base font-bold text-slate-900">دسترسی سریع</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {quickLinks.map((link, idx) => (
            <LocalizedClientLink
              key={idx}
              href={link.href}
              className="group flex items-center gap-4 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm transition-all hover:shadow-md"
            >
              <div className={`rounded-xl bg-gradient-to-br ${link.color} p-3 text-white shadow-sm`}>
                {link.icon}
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900 group-hover:text-orange-600">
                  {link.label}
                </p>
                <p className="text-xs text-slate-500">مدیریت و مشاهده</p>
              </div>
            </LocalizedClientLink>
          ))}
        </div>
      </div>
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

  // تبدیل ریال به تومان
  if (code === "irr") {
    displayAmount = Math.round(amount / 10)
  }

  // فرمت با جداکننده هزارگان فارسی
  const parts = String(displayAmount).split(".")
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, "٬")

  // تبدیل اعداد به فارسی
  const toPersian = (num: string) =>
    num.replace(/[0-9]/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[parseInt(d)])

  const formatted = parts.length > 1 ? `${toPersian(parts[0])}.${toPersian(parts[1])}` : toPersian(parts[0])

  if (code === "irr" || code === "irt") {
    return `${formatted} تومان`
  }

  return `${formatted} ${currencyCode?.toUpperCase() || ""}`
}

export default Overview