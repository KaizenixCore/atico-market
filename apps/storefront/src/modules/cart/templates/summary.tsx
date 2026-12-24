"use client"

import { Button, Heading } from "@modules/common/components/ui"

import CartTotals from "@modules/common/components/cart-totals"
import Divider from "@modules/common/components/divider"
import DiscountCode from "@modules/checkout/components/discount-code"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import { HttpTypes } from "@medusajs/types"
import { convertToLocale } from "@lib/util/money"

type SummaryProps = {
  cart: HttpTypes.StoreCart
}

function getCheckoutStep(cart: HttpTypes.StoreCart) {
  if (!cart?.shipping_address?.address_1 || !cart.email) {
    return "address"
  } else if (cart?.shipping_methods?.length === 0) {
    return "delivery"
  } else {
    return "payment"
  }
}

const Summary = ({ cart }: SummaryProps) => {
  const step = getCheckoutStep(cart)
  const itemCount = cart?.items?.length || 0

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="mb-4 text-lg font-bold text-slate-900">خلاصه سفارش</h2>

      {/* Item count */}
      <div className="flex items-center justify-between text-sm text-slate-600">
        <span>تعداد کالاها</span>
        <span className="font-medium">{itemCount} کالا</span>
      </div>

      <Divider className="my-3" />

      {/* Totals */}
      <CartTotals totals={cart} />

      {/* Discount code */}
      <div className="mt-4">
        <DiscountCode cart={cart} />
      </div>

      {/* Checkout button */}
      <LocalizedClientLink
        href={"/checkout?step=" + step}
        data-testid="checkout-button"
        className="mt-5 block"
      >
        <Button className="h-12 w-full rounded-xl bg-slate-900 text-base font-bold text-white shadow-sm transition hover:bg-slate-800">
          ادامه و تسویه حساب
        </Button>
      </LocalizedClientLink>

      {/* Trust badges */}
      <div className="mt-4 flex items-center justify-center gap-4 text-[10px] text-slate-400">
        <span>🔒 پرداخت امن</span>
        <span>🚚 ارسال سریع</span>
        <span>✅ ضمانت بازگشت</span>
      </div>
    </div>
  )
}

export default Summary