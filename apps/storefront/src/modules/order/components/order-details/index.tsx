import { HttpTypes } from "@medusajs/types"
import { Text } from "@modules/common/components/ui"
import { formatJalaliDateTime, toPersianDigits } from "@lib/util/fa-num"
import { getOrderPaymentDisplayStatus } from "@lib/util/order-payment-status"

type OrderDetailsProps = {
  order: HttpTypes.StoreOrder
  showStatus?: boolean
}

const isFakeMobileEmail = (email?: string | null) => {
  if (!email) return true
  return email.includes("@mobile.atico.ir")
}

const isRealEmail = (email?: string | null): boolean => {
  if (!email) return false
  if (isFakeMobileEmail(email)) return false
  // Basic email validation - must contain @ and a domain
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

const STATUS_MAP: Record<string, string> = {
  pending:          "در انتظار",
  requires_action:  "نیاز به بررسی",
  confirmed:        "تأیید شده",
  processing:       "در حال آماده‌سازی",
  shipped:          "ارسال شده",
  delivered:        "تحویل داده شده",
  completed:        "تکمیل شده",
  cancelled:        "لغو شده",
  canceled:         "لغو شده",
  returned:         "مرجوع شده",
}

const OrderDetails = ({ order, showStatus }: OrderDetailsProps) => {
  const displayStatus = ((order as any)?.metadata?.display_status) || ""
  const displayLabel = STATUS_MAP[displayStatus] || "نامشخص"
  const paymentStatus = getOrderPaymentDisplayStatus(order)
  const paymentLabel = paymentStatus.label
  const showEmail = isRealEmail(order.email)

  return (
    <div>
      {showEmail && (
        <Text>
          جزئیات سفارش به{" "}
          <span
            className="text-ui-fg-medium-plus font-semibold"
            data-testid="order-email"
          >
            {order.email}
          </span>
          {" "}ارسال شد.
        </Text>
      )}
      <Text className="mt-2">
        تاریخ سفارش:{" "}
        <span data-testid="order-date">
          {order.created_at ? formatJalaliDateTime(String(order.created_at)) : ""}
        </span>
      </Text>
      <Text className="mt-2 text-ui-fg-interactive">
        شماره سفارش: <span data-testid="order-id">{toPersianDigits(order.display_id ?? "")}</span>
      </Text>

      <div className="flex items-center text-compact-small gap-x-4 mt-4">
        {showStatus && (
          <>
            <Text>
              وضعیت سفارش:{" "}
              <span className="text-ui-fg-subtle" data-testid="order-status">
                {displayLabel}
              </span>
            </Text>
            <Text>
              وضعیت پرداخت:{" "}
              <span
                className="text-ui-fg-subtle"
                data-testid="order-payment-status"
              >
                {paymentLabel}
              </span>
            </Text>
          </>
        )}
      </div>
    </div>
  )
}

export default OrderDetails
