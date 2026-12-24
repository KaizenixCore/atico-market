import { convertToLocale } from "@lib/util/money"
import { paymentInfoMap } from "@lib/constants"
import { formatJalaliDateTime } from "@lib/util/fa-num"
import { getPersianPaymentStatus } from "@lib/util/order-payment-status"
import { HttpTypes } from "@medusajs/types"

type PaymentDetailsProps = {
  order: HttpTypes.StoreOrder
}

const PAYMENT_STATUS_MAP: Record<string, { label: string; colorClass: string }> = {
  captured:            { label: "پرداخت موفق",     colorClass: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200" },
  authorized:          { label: "تأیید شده",       colorClass: "bg-blue-50 text-blue-700 ring-1 ring-blue-200" },
  pending:             { label: "در انتظار پرداخت", colorClass: "bg-amber-50 text-amber-700 ring-1 ring-amber-200" },
  awaiting:            { label: "در انتظار پرداخت", colorClass: "bg-amber-50 text-amber-700 ring-1 ring-amber-200" },
  requires_more:       { label: "نیازمند تکمیل",   colorClass: "bg-amber-50 text-amber-700 ring-1 ring-amber-200" },
  requires_action:     { label: "نیاز به تأیید",   colorClass: "bg-amber-50 text-amber-700 ring-1 ring-amber-200" },
  not_paid:            { label: "پرداخت نشده",     colorClass: "bg-red-50 text-red-700 ring-1 ring-red-200" },
  failed:              { label: "ناموفق",          colorClass: "bg-red-50 text-red-700 ring-1 ring-red-200" },
  partially_refunded:  { label: "بازگشت جزئی",     colorClass: "bg-orange-50 text-orange-700 ring-1 ring-orange-200" },
  partially_paid:      { label: "پرداخت ناقص",     colorClass: "bg-orange-50 text-orange-700 ring-1 ring-orange-200" },
  refunded:            { label: "برگشت داده شده", colorClass: "bg-red-50 text-red-700 ring-1 ring-red-200" },
  canceled:            { label: "لغو شده",         colorClass: "bg-gray-50 text-gray-700 ring-1 ring-gray-200" },
}

const getStatusInfo = (status?: string | null) => {
  if (!status) return { label: "در انتظار پرداخت", colorClass: "bg-amber-50 text-amber-700 ring-1 ring-amber-200" }
  const mapped = PAYMENT_STATUS_MAP[status]
  if (mapped) return mapped
  // Fallback: use getPersianPaymentStatus for any status not in the map (e.g. "completed")
  return { label: getPersianPaymentStatus(status), colorClass: "bg-gray-50 text-gray-700 ring-1 ring-gray-200" }
}

const PaymentCardIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
  </svg>
)

const PaymentDetails = ({ order }: PaymentDetailsProps) => {
  // Read payment from real order data ONLY — NO fallback to hardcoded values
  const payment = order.payment_collections
    ?.flatMap((pc: any) => pc.payments || [])
    ?.[0]

  const paymentCollection = order.payment_collections?.[0]

  // Payment method title: MUST come from real provider_id only
  // When no payment exists: show neutral message, NOT "پرداخت در محل"
  const paymentMethodTitle = payment?.provider_id
    ? (paymentInfoMap[payment.provider_id]?.title || payment.provider_id)
    : null

  const paymentStatus = paymentCollection?.status || null
  const statusInfo = getStatusInfo(paymentStatus)

  const paymentDate = payment?.created_at || order.created_at

  return (
    <div dir="rtl" className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
      {/* Header with icon */}
      <div className="flex items-center gap-3 mb-5">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
          <PaymentCardIcon />
        </div>
        <div>
          <h3 className="text-lg font-bold text-gray-900">اطلاعات پرداخت</h3>
          <p className="text-xs text-gray-500">جزئیات پرداخت سفارش شما</p>
        </div>
      </div>

      {payment ? (
        <div className="space-y-4 text-sm">
          {/* Payment Method */}
          <div className="flex items-center justify-between gap-4 border-b border-gray-100 pb-3 last:border-b-0 last:pb-0">
            <span className="text-gray-400 shrink-0">روش پرداخت</span>
            <span className="font-semibold text-gray-900 text-left" data-testid="payment-method">
              {paymentMethodTitle}
            </span>
          </div>

          {/* Amount */}
          <div className="flex items-center justify-between gap-4 border-b border-gray-100 pb-3">
            <span className="text-gray-400 shrink-0">مبلغ پرداخت</span>
            <span className="font-semibold text-gray-900 text-left" data-testid="payment-amount">
              {convertToLocale({
                amount: payment.amount,
                currency_code: order.currency_code,
              })}
            </span>
          </div>

          {/* Status with colored badge */}
          <div className="flex items-center justify-between gap-4 border-b border-gray-100 pb-3">
            <span className="text-gray-400 shrink-0">وضعیت پرداخت</span>
            <span
              className={`rounded-full px-3 py-1 text-xs font-bold ${statusInfo.colorClass}`}
              data-testid="payment-status"
            >
              {statusInfo.label}
            </span>
          </div>

          {/* Payment Date */}
          {paymentDate && (
            <div className="flex items-center justify-between gap-4">
              <span className="text-gray-400 shrink-0">تاریخ پرداخت</span>
              <span className="font-semibold text-gray-900 text-left" data-testid="payment-date">
                {formatJalaliDateTime(String(paymentDate))}
              </span>
            </div>
          )}
        </div>
      ) : (
        <p className="text-sm text-gray-500 py-4 text-center">
          در انتظار ثبت اطلاعات پرداخت
        </p>
      )}

      {/* NO hardcoded COD message — removed entirely as requested */}
    </div>
  )
}

export default PaymentDetails