import { Metadata } from "next"
import { Suspense } from "react"

import { listCartOptions, retrieveCart } from "@lib/data/cart"
import { retrieveCustomer } from "@lib/data/customer"
import { getBaseURL } from "@lib/util/env"
import { StoreCartShippingOption } from "@medusajs/types"
import CartMismatchBanner from "@modules/layout/components/cart-mismatch-banner"
import HeaderHeightSync from "@modules/layout/components/header-height-sync"
import Footer from "@modules/layout/templates/footer"
import Nav from "@modules/layout/templates/nav"
import BottomNavBar from "@modules/layout/components/bottom-nav-bar"
import FreeShippingPriceNudge from "@modules/shipping/components/free-shipping-price-nudge"
import ScrollToTop from "@modules/common/components/scroll-to-top"
import { ToastProvider } from "@modules/common/components/toast"
import ChatPreviewGate from "@modules/chat"

function NavFallback() {
  return (
    <div className="sticky top-0 inset-x-0 z-50 group" dir="rtl">
      <header className="relative border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur-xl">
        <div className="content-container flex min-h-20 w-full items-center justify-between gap-4 py-3 text-sm text-slate-700">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-12 items-center large:hidden" />
            <span className="flex shrink-0 items-center gap-3 text-slate-950">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 via-red-500 to-rose-600 text-lg font-black text-white shadow-lg shadow-orange-500/25">A</span>
            </span>
          </div>
        </div>
      </header>
    </div>
  )
}

export const metadata: Metadata = {
  metadataBase: new URL(getBaseURL()),
}

export default async function PageLayout(props: { children: React.ReactNode }) {
  const customer = await retrieveCustomer()
  const cart = await retrieveCart()
  let shippingOptions: StoreCartShippingOption[] = []

  if (cart) {
    const { shipping_options } = await listCartOptions()

    shippingOptions = shipping_options
  }

  return (
    <>
      <Suspense fallback={<NavFallback />}>
        <Nav />
      </Suspense>
      <HeaderHeightSync />
      {customer && cart && (
        <CartMismatchBanner customer={customer} cart={cart} />
      )}

      {cart && (
        <FreeShippingPriceNudge
          variant="popup"
          cart={cart}
          shippingOptions={shippingOptions}
        />
      )}
      <div className="pb-[72px] md:pb-0">
        <ToastProvider>{props.children}</ToastProvider>
      </div>
      <Footer />
      <Suspense fallback={null}>
        <BottomNavBar />
      </Suspense>
      {/* ATICO-CHAT-P1 — پیش‌نمایش آزمایشی ویجت چت؛ فقط dev و با فلگ localStorage */}
      <Suspense fallback={null}>
        <ChatPreviewGate />
      </Suspense>
      {/* G44 — «بازگشت به بالا»: یک‌بار برای همهٔ صفحات storefront */}
      <ScrollToTop />
    </>
  )
}
