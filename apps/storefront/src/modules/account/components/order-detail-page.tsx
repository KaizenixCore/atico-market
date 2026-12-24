"use client"

import { toPersianDigits, formatPersianNumber } from "@lib/util/fa-num"
import { formatJalaliDateTime, formatJalaliDateOnly } from "@lib/date-utils"
import { HttpTypes } from "@medusajs/types"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import { ProductLink } from "@modules/account/components/product-link"
import { getOrderPaymentDisplayStatus } from "@lib/util/order-payment-status"

type OrderDetailPageProps = {
  order: HttpTypes.StoreOrder
}

const STATUS_CONFIG: Record<string, { label: string; dotColor: string; bg: string }> = {
  pending:          { label: "در انتظار",           dotColor: "bg-yellow-500", bg: "bg-yellow-100" },
  requires_action:  { label: "نیاز به بررسی",        dotColor: "bg-orange-500", bg: "bg-orange-100" },
  confirmed:        { label: "تأیید شده",           dotColor: "bg-blue-500",   bg: "bg-blue-100" },
  processing:       { label: "در حال آماده‌سازی",    dotColor: "bg-purple-500", bg: "bg-purple-100" },
  shipped:          { label: "ارسال شده",           dotColor: "bg-cyan-500",   bg: "bg-cyan-100" },
  delivered:        { label: "تحویل داده شده",      dotColor: "bg-green-500",  bg: "bg-green-100" },
  completed:        { label: "تکمیل شده",           dotColor: "bg-green-500",  bg: "bg-green-100" },
  cancelled:        { label: "لغو شده",             dotColor: "bg-red-500",    bg: "bg-red-100" },
  canceled:         { label: "لغو شده",             dotColor: "bg-red-500",    bg: "bg-red-100" },
  returned:         { label: "مرجوع شده",           dotColor: "bg-gray-500",   bg: "bg-gray-100" },
}

const TIMELINE_STEPS = [
  { key: "pending", label: "ثبت سفارش", icon: "clipboard" },
  { key: "confirmed", label: "تأیید شده", icon: "check" },
  { key: "processing", label: "آماده‌سازی", icon: "settings" },
  { key: "shipped", label: "ارسال شده", icon: "truck" },
  { key: "delivered", label: "تحویل داده شده", icon: "home" },
]

const ORDER_STATUS_ORDER: Record<string, number> = {
  pending: 0, requires_action: 0.5, confirmed: 1, processing: 2,
  shipped: 3, delivered: 4, completed: 4, cancelled: -1, canceled: -1, returned: -1,
}

function getStepIcon(icon: string, className: string) {
  switch (icon) {
    case "clipboard":
      return (<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><path d="M16 4H18C18.5304 4 19.0391 4.21071 19.4142 4.58579C19.7893 4.96086 20 5.46957 20 6V20C20 20.5304 19.7893 21.0391 19.4142 21.4142C19.0391 21.7893 18.5304 22 18 22H6C5.46957 22 4.96086 21.7893 4.58579 21.4142C4.21071 21.0391 4 20.5304 4 20V6C4 5.46957 4.21071 4.96086 4.58579 4.58579C4.96086 4.21071 5.46957 4 6 4H8" /><path d="M15 2H9C8.44772 2 8 2.44772 8 3V5C8 5.55228 8.44772 6 9 6H15C15.5523 6 16 5.55228 16 5V3C16 2.44772 15.5523 2 15 2Z" /></svg>)
    case "check":
      return (<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" /></svg>)
    case "settings":
      return (<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg>)
    case "truck":
      return (<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><rect x="1" y="3" width="15" height="13" /><polygon points="16 8 20 8 23 11 23 16 16 16 16 8" /><circle cx="5.5" cy="18.5" r="2.5" /><circle cx="18.5" cy="18.5" r="2.5" /></svg>)
    case "home":
      return (<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><polyline points="9 22 9 12 15 12 15 22" /></svg>)
    default: return null
  }
}

function OrderTimeline({ status }: { status: string }) {
  const currentStep = ORDER_STATUS_ORDER[status] ?? -1
  const isCancelled = status === "cancelled" || status === "canceled" || status === "returned"
  if (isCancelled) {
    const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.cancelled
    return (
      <div className="rounded-xl bg-red-50 p-5 text-center">
        <div className={`mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full ${cfg.bg}`}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-red-500"><circle cx="12" cy="12" r="10" /><line x1="15" y1="9" x2="9" y2="15" /><line x1="9" y1="9" x2="15" y2="15" /></svg>
        </div>
        <p className="text-lg font-bold text-red-700">{cfg.label}</p>
        <p className="text-sm text-red-600">این سفارش لغو شده و ادامه نمی‌یابد.</p>
      </div>
    )
  }
  return (
    <div className="rounded-xl bg-white p-5 shadow-sm border border-gray-100" dir="rtl">
      <h3 className="mb-4 text-center text-sm font-bold text-slate-900">وضعیت سفارش</h3>
      <div className="flex items-start justify-between gap-0" style={{ direction: "rtl" }}>
        {TIMELINE_STEPS.map((step, idx) => {
          const stepIdx = ORDER_STATUS_ORDER[step.key] ?? 0
          const isPast = currentStep > stepIdx
          const isCurrent = currentStep === stepIdx
          let dotClass = "bg-gray-300"; let iconClass = "text-gray-400"; let labelClass = "text-gray-400"; let lineClass = "bg-gray-200"
          if (isPast) { dotClass = "bg-green-500"; iconClass = "text-white"; labelClass = "text-green-700"; lineClass = "bg-green-400" }
          else if (isCurrent) { dotClass = "bg-orange-500 ring-4 ring-orange-200"; iconClass = "text-white"; labelClass = "text-orange-700 font-bold"; lineClass = "bg-orange-300" }
          return (
            <div key={step.key} className="flex flex-col items-center relative flex-1 min-w-0">
              {idx > 0 && <div className={`absolute top-4 left-1/2 h-0.5 w-full -translate-y-1/2 ${lineClass}`} style={{ zIndex: 0 }} />}
              <div className={`relative z-10 flex h-9 w-9 items-center justify-center rounded-full transition-all ${dotClass}`}>
                {isPast ? <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3"><polyline points="20 6 9 17 4 12" /></svg> : getStepIcon(step.icon, iconClass)}
              </div>
              <span className={`mt-1.5 text-xs leading-tight text-center ${labelClass}`}>{step.label}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function formatPrice(amount: number, currencyCode: string): string {
  const code = currencyCode?.toLowerCase()
  let displayAmount = amount
  if (code === "irr") displayAmount = Math.round(amount / 10)
  const formatted = formatPersianNumber(displayAmount)
  if (code === "irr" || code === "irt") return `${formatted} تومان`
  return `${formatted} ${currencyCode?.toUpperCase() || ""}`
}

function getStatusBadge(status: string) {
  const cfg = STATUS_CONFIG[status]
  return (
    <span className={`rounded-lg px-2.5 py-1 text-xs font-bold ${cfg ? `${cfg.bg} ${cfg.dotColor.replace("bg-", "text-")}` : 'bg-gray-100 text-gray-700'}`}>
      {cfg?.label || "نامشخص"}
    </span>
  )
}

function getPaymentBadgeFromOrder(order: any) {
  const status = getOrderPaymentDisplayStatus(order)
  return (
    <span className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold ${status.bg} ${status.color}`}>
      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="1" y="4" width="22" height="16" rx="2" ry="2" /><line x1="1" y1="10" x2="23" y2="10" /></svg>
      {status.label}
    </span>
  )
}

export default function OrderDetailPage({ order }: OrderDetailPageProps) {
  const items = order.items || []
  const shippingAddress = order.shipping_address
  const subtotal = order.subtotal || 0
  const shippingTotal = order.shipping_total || 0
  const discountTotal = order.discount_total || 0
  const total = order.total || 0
  const displayId = order.display_id || order.id?.slice(-8) || ""
  const displayStatus = ((order as any)?.metadata?.display_status) || ""
  const orderCurrency = order.currency_code || "IRR"

  return (
    <div className="max-w-5xl mx-auto" dir="rtl">
      <LocalizedClientLink href="/account/orders"
        className="inline-flex items-center gap-1 text-sm font-bold text-orange-600 hover:text-orange-700 mb-4 transition-colors">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="rotate-180"><path d="M19 12H5" /><path d="M12 19L5 12L12 5" /></svg>
        بازگشت
      </LocalizedClientLink>

      <OrderTimeline status={displayStatus} />

      <div className="flex flex-wrap items-center justify-between gap-2 mt-4 mb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">سفارش #{toPersianDigits(displayId)}</h1>
          <p className="text-sm text-slate-500 mt-0.5">{formatJalaliDateTime(order.created_at)}</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          {getStatusBadge(displayStatus)}
          {getPaymentBadgeFromOrder(order)}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-4">
        <div className="space-y-4">
          <div className="rounded-xl bg-white p-5 shadow-sm border border-gray-100">
            <h2 className="text-sm font-bold text-slate-900 mb-3">محصولات ({toPersianDigits(items.length)})</h2>
            <div className="divide-y divide-gray-50">
              {items.map((item: any) => {
                const thumbnail = item.thumbnail || item.product?.thumbnail
                const title = item.title || item.product?.title || "نامشخص"
                const qty = item.quantity || 0
                const unitPrice = item.unit_price || 0
                const rowTotal = item.total || (unitPrice * qty)
                return (
                  <ProductLink product={item} key={item.id}>
                    <div className="flex gap-3 py-3 first:pt-0 last:pb-0">
                      <div className="w-14 h-14 shrink-0 rounded-lg bg-slate-100 overflow-hidden">
                        {thumbnail ? <img src={thumbnail} alt={title} className="w-full h-full object-cover" loading="lazy" /> :
                          <div className="flex h-full w-full items-center justify-center text-slate-300">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="3" y="3" width="18" height="18" rx="2" ry="2" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" /></svg>
                          </div>}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate group-hover:text-orange-500 transition-colors">{title}</p>
                        {item.variant?.title && <p className="text-xs text-slate-500">{item.variant.title}</p>}
                        <div className="flex items-center justify-between mt-1">
                          <span className="text-xs text-slate-500">{toPersianDigits(qty)} × {formatPrice(unitPrice, order.currency_code || "")}</span>
                          <span className="text-sm font-bold text-slate-900">{formatPrice(rowTotal, orderCurrency)}</span>
                        </div>
                      </div>
                    </div>
                  </ProductLink>
                )
              })}
            </div>
          </div>

          <div className="rounded-xl bg-white p-5 shadow-sm border border-gray-100">
            <h2 className="text-sm font-bold text-slate-900 mb-3">صورتحساب</h2>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between"><span className="text-slate-600">جمع محصولات</span><span className="font-bold text-slate-900">{formatPrice(subtotal, order.currency_code || "")}</span></div>
              <div className="flex justify-between"><span className="text-slate-600">هزینه ارسال</span><span className="font-bold text-slate-900">{formatPrice(shippingTotal, order.currency_code || "")}</span></div>
              {discountTotal > 0 && <div className="flex justify-between"><span className="text-slate-600">تخفیف</span><span className="font-bold text-green-600">-{formatPrice(discountTotal, order.currency_code || "")}</span></div>}
              <div className="border-t border-gray-100 pt-2 mt-2">
                <div className="flex justify-between"><span className="text-base font-bold text-slate-900">مبلغ قابل پرداخت</span><span className="text-lg font-black text-orange-600">{formatPrice(total, order.currency_code || "")}</span></div>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-4 lg:sticky lg:top-4 lg:self-start">
          <div className="rounded-xl bg-white p-5 shadow-sm border border-gray-100">
            <h2 className="text-sm font-bold text-slate-900 mb-3">اطلاعات ارسال</h2>
            {shippingAddress ? (
              <div className="space-y-3 text-sm">
                <div className="flex items-start gap-2">
                  <MapPinIcon />
                  <div>
                    <p className="font-bold text-slate-900">آدرس تحویل</p>
                    <p className="text-slate-600 mt-0.5 leading-relaxed">
                      {shippingAddress.address_1}{shippingAddress.address_2 ? `، ${shippingAddress.address_2}` : ""}
                      {shippingAddress.city ? `، ${shippingAddress.city}` : ""}
                      {shippingAddress.province ? `، ${shippingAddress.province}` : ""}
                      {shippingAddress.postal_code ? ` - ${toPersianDigits(shippingAddress.postal_code)}` : ""}
                    </p>
                    {shippingAddress.first_name && <p className="text-slate-500 mt-1">گیرنده: {shippingAddress.first_name} {shippingAddress.last_name || ""}</p>}
                    {shippingAddress.phone && <p className="text-slate-500">تلفن: {shippingAddress.phone}</p>}
                  </div>
                </div>
                <div className="flex items-start gap-2 pt-2 border-t border-gray-50">
                  <TruckIcon />
                  <div>
                    <p className="font-bold text-slate-900">روش ارسال</p>
                    <p className="text-slate-600">{order.shipping_methods?.[0]?.name || "استاندارد"}</p>
                  </div>
                </div>
                <div className="flex items-start gap-2 pt-2 border-t border-gray-50">
                  <MailIcon />
                  <div>
                    <p className="font-bold text-slate-900">اطلاعات تماس</p>
                    <p className="text-slate-600" dir="ltr">{order.email}</p>
                    {order.shipping_address?.phone && <p className="text-slate-500" dir="ltr">{order.shipping_address.phone}</p>}
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-400">آدرسی ثبت نشده</p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function MapPinIcon() { return (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="mt-0.5 shrink-0 text-slate-400"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" /></svg>) }
function TruckIcon() { return (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="mt-0.5 shrink-0 text-slate-400"><rect x="1" y="3" width="15" height="13" /><polygon points="16 8 20 8 23 11 23 16 16 16 16 8" /><circle cx="5.5" cy="18.5" r="2.5" /><circle cx="18.5" cy="18.5" r="2.5" /></svg>) }
function MailIcon() { return (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="mt-0.5 shrink-0 text-slate-400"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" /><polyline points="22,6 12,13 2,6" /></svg>) }