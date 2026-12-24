"use client"

import { convertToLocale } from "@lib/util/money"
import React from "react"

type CartTotalsProps = {
  totals: {
    total?: number | null
    subtotal?: number | null
    tax_total?: number | null
    shipping_total?: number | null
    discount_total?: number | null
    currency_code: string
  }
}

const CartTotals: React.FC<CartTotalsProps> = ({ totals }) => {
  const {
    currency_code,
    total,
    subtotal,
    tax_total,
    shipping_total,
    discount_total,
  } = totals

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="min-w-0 truncate">جمع کالاها</span>
        <span className="shrink-0 tabular-nums" data-testid="cart-subtotal" data-value={subtotal ?? 0}>
          {subtotal != null
            ? convertToLocale({ amount: subtotal, currency_code })
            : "—"}
        </span>
      </div>

      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="min-w-0 truncate">هزینه ارسال</span>
        <span className="shrink-0 tabular-nums" data-testid="cart-shipping" data-value={shipping_total ?? 0}>
          {shipping_total != null && shipping_total > 0
            ? convertToLocale({ amount: shipping_total, currency_code })
            : shipping_total != null && shipping_total === 0
              ? "رایگان"
              : "—"}
        </span>
      </div>

      {discount_total != null && discount_total > 0 && (
        <div className="flex items-center justify-between gap-2 text-sm text-emerald-600">
          <span className="min-w-0 truncate">تخفیف</span>
          <span
            className="shrink-0 tabular-nums"
            data-testid="cart-discount"
            data-value={discount_total ?? 0}
          >
            −{" "}
            {convertToLocale({
              amount: discount_total ?? 0,
              currency_code,
            })}
          </span>
        </div>
      )}

      {tax_total != null && tax_total > 0 && (
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="min-w-0 truncate">مالیات</span>
          <span className="shrink-0 tabular-nums" data-testid="cart-taxes" data-value={tax_total ?? 0}>
            {convertToLocale({ amount: tax_total ?? 0, currency_code })}
          </span>
        </div>
      )}

      <div className="border-t pt-2 mt-2">
        <div className="flex items-center justify-between gap-2">
          <span className="min-w-0 truncate text-sm font-bold">مبلغ نهایی</span>
          <span
            className="shrink-0 text-base font-bold tabular-nums"
            data-testid="cart-total"
            data-value={total ?? 0}
          >
            {total != null
              ? convertToLocale({ amount: total, currency_code })
              : "—"}
          </span>
        </div>
      </div>
    </div>
  )
}

export default CartTotals
