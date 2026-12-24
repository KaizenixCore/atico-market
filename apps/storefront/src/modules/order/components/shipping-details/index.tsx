import { convertToLocale } from "@lib/util/money"
import { HttpTypes } from "@medusajs/types"

type ShippingDetailsProps = {
  order: HttpTypes.StoreOrder
}

const isFakeMobileEmail = (email?: string | null) => {
  if (!email) return true
  return email.includes("@mobile.atico.ir")
}

const isRealEmail = (email?: string | null): boolean => {
  if (!email) return false
  if (isFakeMobileEmail(email)) return false
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

const TruckIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0z" />
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1m-6-1a1 1 0 001 1h1" />
  </svg>
)

const ShippingDetails = ({ order }: ShippingDetailsProps) => {
  const showEmail = isRealEmail(order.email)
  const showPostalCode = !!order.shipping_address?.postal_code

  // Shipping method: show only name when free, name+amount when paid
  const shippingMethod = order.shipping_methods?.[0] as { name?: string; total?: number } | undefined
  const shippingName = shippingMethod?.name || "روش ارسال"
  const shippingTotal = order.shipping_total ?? 0

  const shippingLabel = shippingTotal === 0
    ? shippingName
    : `${shippingName} (${convertToLocale({ amount: shippingTotal, currency_code: order.currency_code })})`

  return (
    <div dir="rtl" className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
      {/* Header with icon */}
      <div className="flex items-center gap-3 mb-5">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
          <TruckIcon />
        </div>
        <div>
          <h3 className="text-lg font-bold text-gray-900">اطلاعات ارسال</h3>
          <p className="text-xs text-gray-500">جزئیات تحویل سفارش شما</p>
        </div>
      </div>

      <div className="space-y-4 text-sm">
        {/* Recipient */}
        <div className="flex items-center justify-between gap-4 border-b border-gray-100 pb-3">
          <span className="text-gray-400 shrink-0">گیرنده</span>
          <span className="font-semibold text-gray-900 text-left">
            {order.shipping_address?.first_name} {order.shipping_address?.last_name}
          </span>
        </div>

        {/* Phone */}
        <div className="flex items-center justify-between gap-4 border-b border-gray-100 pb-3">
          <span className="text-gray-400 shrink-0">شماره تماس</span>
          <span className="font-semibold text-gray-900" dir="ltr">
            {order.shipping_address?.phone || "—"}
          </span>
        </div>

        {/* Email - ONLY if real email (not @mobile.atico.ir) */}
        {showEmail && (
          <div className="flex items-center justify-between gap-4 border-b border-gray-100 pb-3">
            <span className="text-gray-400 shrink-0">ایمیل</span>
            <span className="font-semibold text-gray-900 text-left break-all" dir="ltr">
              {order.email}
            </span>
          </div>
        )}

        {/* Address */}
        <div className="flex flex-col gap-1 border-b border-gray-100 pb-3">
          <span className="text-gray-400">آدرس تحویل</span>
          <p className="font-medium text-gray-800 leading-relaxed">
            {[
              order.shipping_address?.province,
              order.shipping_address?.city,
              order.shipping_address?.address_1,
            ].filter(Boolean).join("، ")}
          </p>
        </div>

        {/* Postal Code */}
        {showPostalCode && (
          <div className="flex items-center justify-between gap-4 border-b border-gray-100 pb-3">
            <span className="text-gray-400 shrink-0">کد پستی</span>
            <span className="font-semibold text-gray-900" dir="ltr">
              {order.shipping_address!.postal_code}
            </span>
          </div>
        )}

        {/* Shipping Method — NO "(۰ تومان)" when free */}
        <div className="flex items-center justify-between gap-4">
          <span className="text-gray-400 shrink-0">روش ارسال</span>
          <span className="font-semibold text-gray-900 text-left">
            {shippingLabel}
          </span>
        </div>
      </div>
    </div>
  )
}

export default ShippingDetails