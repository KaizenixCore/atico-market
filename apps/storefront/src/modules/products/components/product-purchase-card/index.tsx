"use client"

import { HttpTypes } from "@medusajs/types"
import { CreditCard, ShieldCheck, Truck } from "lucide-react"
import ProductActions from "@modules/products/components/product-actions"
import {
  WarrantyInline,
  hasAuthoredWarranty,
} from "@modules/products/components/commitment-card"

type ProductPurchaseCardProps = {
  product: HttpTypes.StoreProduct
  region: HttpTypes.StoreRegion
}

export default function ProductPurchaseCard({
  product,
  region,
}: ProductPurchaseCardProps) {
  // G41 — the trust message now lives INSIDE the admin-authored warranty
  // («خرید مطمئن از آتیکو»). The band below is only a fallback for products
  // with no authored warranty, so the message can never disappear entirely.
  const hasWarranty = hasAuthoredWarranty(product)

  return (
    /* G43 — the left column keeps ONE outer frame (the "shell") and holds two
       visually separate inner sections, both using the standard inner-section
       skin `rounded-xl border border-gray-100 bg-gray-50/60 p-3` and separated
       by the frame's own `gap-3`:
         section 1 → <ProductActions/>  (price, badge, cart, wishlist, compare, qty)
         section 2 → گارانتی / «خرید مطمئن از آتیکو»  (flex-1 → fills the rest)
       The old nth-of-type / mt-auto selectors on this wrapper are gone; the
       row's items-stretch + each card's `h-full` keep both columns level, so
       slack is spread INSIDE the frames, never outside them. */
    <div
      className="flex h-full w-full flex-col gap-3 rounded-2xl border border-gray-100 bg-white p-3 md:p-3.5 shadow-sm"
      dir="rtl"
      data-testid="product-purchase-card"
    >
      {/* section 1 — price + purchase controls (logic untouched) */}
      <section
        className="rounded-xl border border-gray-100 bg-gray-50/60 p-3"
        data-testid="purchase-section-actions"
      >
        <ProductActions product={product} region={region} />
      </section>

      {/* section 2 — warranty / «خرید مطمئن از آتیکو» */}
      <section
        className="flex-1 rounded-xl border border-gray-100 bg-gray-50/60 p-3"
        data-testid="purchase-section-warranty"
      >
        <WarrantyInline product={product} />

        {/* Fallback trust band «ارسال سریع / ضمانت اصالت / پرداخت امن» — rendered
            ONLY when the product has no authored warranty. Always three items in
            ONE row (`grid grid-cols-3 gap-2`), never wrapping. */}
        {!hasWarranty && (
          <div
            className="mt-2 grid grid-cols-3 gap-2"
            data-testid="trust-band-fallback"
          >
            <div className="flex items-center justify-center gap-1.5 rounded-lg bg-white/70 py-1.5">
              <Truck className="h-3.5 w-3.5 text-gray-500" />
              <span className="text-xs text-gray-600">ارسال سریع</span>
            </div>
            <div className="flex items-center justify-center gap-1.5 rounded-lg bg-white/70 py-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-gray-500" />
              <span className="text-xs text-gray-600">ضمانت اصالت</span>
            </div>
            <div className="flex items-center justify-center gap-1.5 rounded-lg bg-white/70 py-1.5">
              <CreditCard className="h-3.5 w-3.5 text-gray-500" />
              <span className="text-xs text-gray-600">پرداخت امن</span>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}