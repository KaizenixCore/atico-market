import { Suspense } from "react"
import Footer from "@modules/layout/templates/footer"
import Nav from "@modules/layout/templates/nav"
import BottomNavBar from "@modules/layout/components/bottom-nav-bar"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import ChevronDown from "@modules/common/icons/chevron-down"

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

export default function CheckoutLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="w-full bg-[#f8f5ef] relative small:min-h-screen" dir="rtl">
      {/* ── Nav اصلی فروشگاه ── */}
      <Suspense fallback={<NavFallback />}>
        <Nav />
      </Suspense>

      {/* ── نوار راهنما در checkout ── */}
      <div className="bg-slate-50 border-y border-slate-200">
        <div className="content-container flex h-12 items-center justify-between">
          <LocalizedClientLink
            href="/cart"
            className="flex items-center gap-x-2 text-sm font-bold text-slate-600 hover:text-orange-600 transition"
            data-testid="back-to-cart-link"
          >
            <ChevronDown className="rotate-90" size={16} />
            <span>بازگشت به سبد خرید</span>
          </LocalizedClientLink>
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span className="flex items-center gap-1 text-emerald-600">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              پرداخت امن
            </span>
            <span className="h-3 w-px bg-slate-300" />
            <span>تحت نظارت نماد اعتماد</span>
          </div>
        </div>
      </div>

      {/* ── محتوای اصلی checkout ── */}
      <div className="relative pb-[72px] md:pb-0" data-testid="checkout-container">{children}</div>

      {/* ── فوتر اصلی فروشگاه ── */}
      <Footer />

      {/* ── Bottom Nav Bar موبایل ── */}
      <Suspense fallback={null}>
        <BottomNavBar />
      </Suspense>
    </div>
  )
}