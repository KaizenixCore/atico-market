// ─── Persian status mappers for orders ─────────────────────────

export interface StatusInfo {
  label: string
  color: string // blue, green, red, yellow, purple, cyan, gray, orange
}

/**
 * Get payment status display info from order object.
 * In Medusa v2, order.payment_status is often undefined.
 * This computes from payment_collections/payments/captures/zarinpal metadata.
 */
export function getPaymentStatusFa(status: string): StatusInfo {
  const map: Record<string, StatusInfo> = {
    authorized:        { label: "تأیید پرداخت",    color: "blue"   },
    captured:          { label: "پرداخت شده",       color: "green"  },
    not_paid:          { label: "پرداخت نشده",      color: "red"    },
    awaiting:          { label: "در انتظار پرداخت", color: "yellow" },
    partially_refunded:{ label: "بازگشت جزئی",      color: "orange" },
    partially_paid:    { label: "پرداخت ناقص",      color: "orange" },
    refunded:          { label: "برگشت داده شده",   color: "gray"   },
    canceled:          { label: "لغو شده",          color: "red"    },
  }
  return map[status] ?? { label: status, color: "gray" }
}

/**
 * Compute the real payment display status from an order object.
 * Unlike getPaymentStatusFa which relies on order.payment_status (often undefined in v2),
 * this checks payment_collections, payments, captures, and zarinpal metadata.
 */
export function getOrderPaymentDisplayStatus(order: any): StatusInfo {
  if (!order) return { label: "در انتظار پرداخت", color: "yellow" }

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

  // 3. Check zarinpal metadata
  const hasZarinpalPaid =
    order.metadata?.zarinpal?.status === "paid" ||
    !!order.metadata?.zarinpal?.ref_id

  if (hasCapturedCollection || hasCapturedPayment || hasZarinpalPaid) {
    return { label: "پرداخت شده", color: "green" }
  }

  // 4. Check for refunds
  if (
    collections.some((pc: any) => pc.status === "refunded") ||
    collections.some((pc: any) =>
      pc.payments?.some((p: any) => p.status === "refunded")
    )
  ) {
    return { label: "برگشت داده شده", color: "gray" }
  }

  return { label: "در انتظار پرداخت", color: "yellow" }
}

export function getFulfillmentStatusFa(status: string): StatusInfo {
  const map: Record<string, StatusInfo> = {
    not_fulfilled:       { label: "آماده‌سازی نشده", color: "yellow" },
    partially_fulfilled: { label: "ارسال ناقص",      color: "orange" },
    fulfilled:           { label: "آماده‌سازی شده",  color: "blue"   },
    partially_shipped:   { label: "ارسال ناقص",      color: "orange" },
    shipped:             { label: "ارسال شده",        color: "purple" },
    partially_returned:  { label: "مرجوع ناقص",      color: "gray"   },
    returned:            { label: "مرجوع شده",        color: "gray"   },
    canceled:            { label: "لغو شده",          color: "red"    },
    requires_action:     { label: "نیاز به بررسی",   color: "orange" },
  }
  return map[status] ?? { label: status, color: "gray" }
}

export function getOrderStatusFa(status: string): StatusInfo {
  const map: Record<string, StatusInfo> = {
    pending:         { label: "در انتظار تأیید",    color: "yellow" },
    requires_action: { label: "نیاز به بررسی",      color: "orange" },
    confirmed:       { label: "تأیید شده",          color: "blue"   },
    processing:      { label: "در حال آماده‌سازی",  color: "purple" },
    shipped:         { label: "ارسال شده",           color: "cyan"   },
    delivered:       { label: "تحویل داده شده",     color: "green"  },
    completed:       { label: "تکمیل شده",          color: "green"  },
    cancelled:       { label: "لغو شده",            color: "red"    },
    canceled:        { label: "لغو شده",            color: "red"    },
    returned:        { label: "مرجوع شده",          color: "gray"   },
  }
  return map[status] ?? { label: status, color: "gray" }
}

export const DISPLAY_STATUS_MAP: Record<string, StatusInfo> = {
  pending:         { label: "در انتظار تأیید",    color: "yellow" },
  requires_action: { label: "نیاز به بررسی",      color: "orange" },
  confirmed:       { label: "تأیید شده",          color: "blue"   },
  processing:      { label: "در حال آماده‌سازی",  color: "purple" },
  shipped:         { label: "ارسال شده",           color: "cyan"   },
  delivered:       { label: "تحویل داده شده",     color: "green"  },
  completed:       { label: "تکمیل شده",          color: "green"  },
  cancelled:       { label: "لغو شده",            color: "red"    },
  canceled:        { label: "لغو شده",            color: "red"    },
  returned:        { label: "مرجوع شده",          color: "gray"   },
}

export function getDisplayStatus(order: any): string {
  return order?.metadata?.display_status || order?.status || "pending"
}

/**
 * Build Tailwind classes for a status badge based on color name.
 */
export function statusBadgeClasses(color: string): string {
  const colorMap: Record<string, string> = {
    blue:   'bg-blue-100 text-blue-700',
    green:  'bg-green-100 text-green-700',
    red:    'bg-red-100 text-red-700',
    yellow: 'bg-yellow-100 text-yellow-700',
    purple: 'bg-purple-100 text-purple-700',
    cyan:   'bg-cyan-100 text-cyan-700',
    gray:   'bg-gray-100 text-gray-700',
    orange: 'bg-orange-100 text-orange-700',
  }
  return colorMap[color] || 'bg-gray-100 text-gray-700'
}