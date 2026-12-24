/**
 * Helper to compute display payment status for an order.
 *
 * In Medusa v2, order.payment_status is often undefined.
 * The real payment status must be computed from:
 *   - order.payment_collections[].status
 *   - order.payment_collections[].payments[].status
 *   - order.payment_collections[].payments[].captures[]
 *   - order.metadata.zarinpal.status
 */

export interface PaymentStatusInfo {
  key: "paid" | "awaiting" | "refunded" | "partially_refunded" | "canceled"
  label: string
  color: string
  bg: string
}

const STATUS_MAP: Record<string, PaymentStatusInfo> = {
  paid: {
    key: "paid",
    label: "پرداخت شده",
    color: "text-green-700",
    bg: "bg-green-100",
  },
  awaiting: {
    key: "awaiting",
    label: "در انتظار پرداخت",
    color: "text-yellow-700",
    bg: "bg-yellow-100",
  },
  refunded: {
    key: "refunded",
    label: "برگشت داده شده",
    color: "text-purple-700",
    bg: "bg-purple-100",
  },
  partially_refunded: {
    key: "partially_refunded",
    label: "بازگشت جزئی",
    color: "text-orange-700",
    bg: "bg-orange-100",
  },
  canceled: {
    key: "canceled",
    label: "لغو شده",
    color: "text-gray-700",
    bg: "bg-gray-100",
  },
}

/**
 * Compute the display payment status from an order object.
 * In Medusa v2, order.payment_status is unreliable (often undefined).
 * This function examines payment_collections, payments, captures, and zarinpal metadata.
 */
export function getOrderPaymentDisplayStatus(
  order: any
): PaymentStatusInfo {
  if (!order) return STATUS_MAP.awaiting

  const collections = order.payment_collections || []

  // 1. Check if any payment_collection is captured/paid
  const hasCapturedCollection = collections.some(
    (pc: any) => pc.status === "captured" || pc.status === "paid"
  )

  // 2. Check if any payment has captures or is captured
  const hasCapturedPayment = collections.some((pc: any) =>
    pc.payments?.some(
      (p: any) => p.captures?.length > 0 || p.status === "captured"
    )
  )

  // 3. Check zarinpal metadata (reliable fallback)
  const hasZarinpalPaid =
    order.metadata?.zarinpal?.status === "paid" ||
    !!order.metadata?.zarinpal?.ref_id

  if (hasCapturedCollection || hasCapturedPayment || hasZarinpalPaid) {
    return STATUS_MAP.paid
  }

  // 4. Check for refunds
  if (
    collections.some((pc: any) => pc.status === "refunded") ||
    collections.some((pc: any) =>
      pc.payments?.some((p: any) => p.status === "refunded")
    )
  ) {
    return STATUS_MAP.refunded
  }

  if (
    collections.some((pc: any) => pc.status === "partially_refunded") ||
    collections.some((pc: any) =>
      pc.payments?.some((p: any) => p.status === "partially_refunded")
    )
  ) {
    return STATUS_MAP.partially_refunded
  }

  if (
    collections.some((pc: any) => pc.status === "canceled") ||
    collections.some((pc: any) =>
      pc.payments?.some((p: any) => p.status === "canceled")
    )
  ) {
    return STATUS_MAP.canceled
  }

  return STATUS_MAP.awaiting
}

/**
 * Get the payment label string only (for non-JSX usage).
 */
export function getOrderPaymentLabel(order: any): string {
  return getOrderPaymentDisplayStatus(order).label
}

/**
 * Simple map to convert English order/payment status to Persian.
 * Use this anywhere a raw status string needs to be displayed.
 */
const statusLabels: Record<string, string> = {
  completed: "پرداخت شده",
  awaiting: "در انتظار پرداخت",
  pending: "در انتظار پرداخت",
  captured: "پرداخت شده",
  authorized: "تایید شده",
  canceled: "لغو شده",
  cancelled: "لغو شده",
  requires_action: "نیاز به تأیید",
  requires_more: "نیازمند تکمیل",
  not_paid: "پرداخت نشده",
  failed: "ناموفق",
  partially_refunded: "بازگشت جزئی",
  refunded: "برگشت داده شده",
  confirmed: "تأیید شده",
  processing: "در حال پردازش",
  shipped: "ارسال شده",
  delivered: "تحویل داده شده",
  fulfilled: "تکمیل شده",
}

export function getPersianPaymentStatus(status: string): string {
  return statusLabels[status] || status
}
