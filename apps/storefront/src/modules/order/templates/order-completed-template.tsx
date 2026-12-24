import { cookies as nextCookies } from "next/headers"

import CartTotals from "@modules/common/components/cart-totals"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import PrintButton from "@modules/order/components/print-button"
import Items from "@modules/order/components/items"
import ShippingDetails from "@modules/order/components/shipping-details"
import PaymentDetails from "@modules/order/components/payment-details"
import { HttpTypes } from "@medusajs/types"
import { toPersianDigits } from "@lib/util/fa-num"
import { formatJalaliDateTime } from "@lib/util/fa-num"
import { convertToLocale } from "@lib/util/money"
import { getPersianPaymentStatus } from "@lib/util/order-payment-status"

type OrderCompletedTemplateProps = {
  order: HttpTypes.StoreOrder
}

const SuccessIcon = () => (
  <svg className="w-14 h-14 md:w-16 md:h-16 text-emerald-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
    <polyline points="22 4 12 14.01 9 11.01" />
  </svg>
)

const CardCls = "bg-white rounded-2xl border border-gray-100 shadow-sm p-6"

export default async function OrderCompletedTemplate({
  order,
}: OrderCompletedTemplateProps) {
  const cookies = await nextCookies()
  const isOnboarding = cookies.get("_medusa_onboarding")?.value === "true"

  return (
    <div className="bg-gradient-to-b from-emerald-50/50 to-white min-h-screen py-4 md:py-8" dir="rtl">
      <div className="max-w-6xl mx-auto px-4">
        {/* Onboarding banner */}
        {isOnboarding && (
          <div className="mb-6 rounded-2xl bg-amber-50 border border-amber-200 p-4 md:p-6 text-center">
            <p className="text-amber-800 font-bold text-lg">سفارش آزمایشی با موفقیت ثبت شد! 🎉</p>
            <p className="text-amber-600 text-sm mt-1">می‌توانید تنظیمات فروشگاه را در پنل ادمین کامل کنید.</p>
          </div>
        )}

        {/* Success Header */}
        <div className={`${CardCls} mb-6`}>
          <div className="flex flex-col items-center text-center mb-5">
            <div className="mb-3">
              <SuccessIcon />
            </div>
            <h1 className="text-xl md:text-2xl font-bold text-gray-900 mb-1">
              سفارش شما با موفقیت ثبت شد!
            </h1>
            <p className="text-gray-500 text-sm">
              از خرید شما از آتیکو مارکت سپاسگزاریم.
            </p>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 border-t border-gray-100 pt-5">
            <div className="text-center">
              <p className="text-xs text-gray-400 mb-1">شماره سفارش</p>
              <p className="text-sm font-bold text-gray-800" data-testid="order-id">
                {toPersianDigits(order.display_id ?? "")}
              </p>
            </div>
            <div className="text-center">
              <p className="text-xs text-gray-400 mb-1">تاریخ ثبت</p>
              <p className="text-sm font-bold text-gray-800" data-testid="order-date">
                {order.created_at ? formatJalaliDateTime(String(order.created_at)) : "—"}
              </p>
            </div>
            <div className="text-center">
              <p className="text-xs text-gray-400 mb-1">وضعیت</p>
              <p className="text-sm font-bold text-emerald-600" data-testid="order-status">
                {(() => {
                  // Use display_status from metadata if available (set by Zarinpal verify)
                  const displayStatus = ((order as any)?.metadata?.display_status) || ""
                  const statusMap: Record<string, string> = {
                    completed: "تکمیل شده",
                    confirmed: "تأیید شده",
                    processing: "در حال پردازش",
                    pending: "در انتظار تأیید",
                    cancelled: "لغو شده",
                    canceled: "لغو شده",
                    fulfilled: "تکمیل شده",
                  }
                  return displayStatus ? (statusMap[displayStatus] || statusMap[order.status] || "در حال بررسی") : (statusMap[order.status] || "در حال بررسی")
                })()}
              </p>
            </div>
            <div className="text-center">
              <p className="text-xs text-gray-400 mb-1">مبلغ کل</p>
              <p className="text-sm font-bold text-gray-800">
                {order.total != null
                  ? convertToLocale({ amount: order.total, currency_code: order.currency_code })
                  : "—"}
              </p>
            </div>
          </div>
        </div>

        {/* Main Grid: 3 equal columns on desktop, 2 on tablet, 1 on mobile */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-start mb-6">
          {/* Order Summary */}
          <div className={CardCls}>
            <h2 className="text-base font-bold text-gray-900 mb-4">خلاصه سفارش</h2>
            <Items order={order} />
            <div className="mt-4 pt-4 border-t border-gray-100">
              <CartTotals
                totals={{
                  subtotal: order.subtotal,
                  shipping_total: order.shipping_total,
                  discount_total: order.discount_total,
                  tax_total: order.tax_total,
                  total: order.total,
                  currency_code: order.currency_code,
                }}
              />
            </div>
          </div>

          {/* Shipping Information */}
          <div className={CardCls}>
            <ShippingDetails order={order} />
          </div>

          {/* Payment Information */}
          <div className={CardCls}>
            <PaymentDetails order={order} />
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap gap-3 justify-center mb-6">
          <LocalizedClientLink
            href="/account/orders"
            className="inline-flex items-center gap-2 rounded-xl bg-gray-900 px-5 py-3 text-sm font-bold text-white transition-all hover:bg-gray-800 shadow-sm"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>
            بازگشت به پنل کاربری
          </LocalizedClientLink>
          <PrintButton />
          <LocalizedClientLink
            href="/store"
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-3 text-sm font-bold text-emerald-700 transition-all hover:bg-emerald-100 shadow-sm"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            ادامه خرید
          </LocalizedClientLink>
        </div>

        {/* Bottom Links */}
        <div className="flex flex-wrap gap-3 justify-center pb-8">
          <LocalizedClientLink
            href="/account/orders"
            className="text-sm text-gray-500 hover:text-gray-700 underline underline-offset-2"
          >
            مشاهده همه سفارش‌ها
          </LocalizedClientLink>
          <span className="text-gray-300">|</span>
          <LocalizedClientLink
            href="/"
            className="text-sm text-gray-500 hover:text-gray-700 underline underline-offset-2"
          >
            بازگشت به فروشگاه
          </LocalizedClientLink>
        </div>
      </div>
    </div>
  )
}