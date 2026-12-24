import { Heading } from "@modules/common/components/ui"

import ItemsPreviewTemplate from "@modules/cart/templates/preview"
import DiscountCode from "@modules/checkout/components/discount-code"
import CartTotals from "@modules/common/components/cart-totals"
import { HttpTypes } from "@medusajs/types"

const CartIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="9" cy="21" r="1" />
    <circle cx="20" cy="21" r="1" />
    <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
  </svg>
)

const CheckoutSummary = ({ cart }: { cart: HttpTypes.StoreCart }) => {
  return (
    <div className="sticky top-24 flex flex-col gap-y-4">
      <div className="w-full bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100">
          <Heading
            level="h2"
            className="text-base font-bold text-slate-900 flex items-center gap-2"
          >
            <CartIcon className="w-5 h-5 text-orange-500" />
            در سبد خرید شما
          </Heading>
        </div>

        {/* Items */}
        <div className="px-5 py-4">
          <ItemsPreviewTemplate cart={cart} />
        </div>

        {/* Totals */}
        <div className="px-5 pb-3 border-t border-slate-100 pt-4">
          <CartTotals totals={cart} />
        </div>

        {/* Discount */}
        <div className="px-5 pb-5">
          <DiscountCode cart={cart} />
        </div>
      </div>
    </div>
  )
}

export default CheckoutSummary
