"use client"

import { useState, useEffect, useRef } from "react"
import { usePathname } from "next/navigation"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import { retrieveCart } from "@lib/data/cart"
import { Home, LayoutGrid, ShoppingCart, FileText, User } from "lucide-react"

const toPersianNumber = (num: number) =>
  num.toString().replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)])

export default function BottomNavBar() {
  const pathname = usePathname()
  const [cartCount, setCartCount] = useState(0)
  const fabBadgeRef = useRef<HTMLSpanElement | null>(null)

  // HEADER-UI-4 — FAB badge pops on cart-badge-pop, only while visible.
  useEffect(() => {
    const pop = () => {
      const b = fabBadgeRef.current
      if (!b || typeof b.animate !== "function") return
      try {
        const r = b.getBoundingClientRect()
        if (!(r.width > 0 && r.height > 0)) return
        const a = b.animate(
          [
            { transform: "scale(1)" },
            { transform: "scale(1.3)" },
            { transform: "scale(1)" },
          ],
          { duration: 250, easing: "ease-out" }
        )
        a.onfinish = () => {
          try { a.cancel() } catch {}
        }
      } catch {}
    }
    window.addEventListener("cart-badge-pop", pop)
    return () => window.removeEventListener("cart-badge-pop", pop)
  }, [])

  const refreshCartCount = async () => {
    try {
      const cart = await retrieveCart()
      const items = cart?.items || []
      const count = items.reduce((sum: number, item: any) => sum + (item.quantity || 0), 0)
      setCartCount(count)
    } catch {
      setCartCount(0)
    }
  }

  useEffect(() => {
    refreshCartCount()

    const handleCartUpdated = () => {
      refreshCartCount()
    }

    window.addEventListener("cart-updated", handleCartUpdated)

    return () => {
      window.removeEventListener("cart-updated", handleCartUpdated)
    }
  }, [])

  const isActive = (path: string) => pathname.startsWith(path)

  const openSideMenu = () => {
    window.dispatchEvent(new CustomEvent("open-side-menu", { detail: { tab: "categories" } }))
  }

  const fabHref = cartCount > 0 ? "/checkout" : "/cart"

  return (
    <nav
      className="fixed bottom-0 inset-x-0 z-30 md:hidden"
      dir="rtl"
      style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
    >
      {/* Floating Cart Button → checkout */}
      <LocalizedClientLink
        href={fabHref}
        className="absolute -top-6 left-1/2 -translate-x-1/2 z-10"
        aria-label="تکمیل سفارش"
        data-cart-target
      >
        <div className="relative w-[60px] h-[60px] rounded-full bg-gradient-to-br from-orange-500 via-red-500 to-rose-600 shadow-lg shadow-orange-500/30 flex items-center justify-center border-4 border-white hover:scale-105 transition-transform">
          <ShoppingCart className="w-6 h-6 text-white" />
          {cartCount > 0 && (
            <span ref={fabBadgeRef} className="absolute -top-2 -right-2 bg-orange-600 text-white text-[10px] font-bold rounded-full min-w-[20px] h-[20px] flex items-center justify-center px-1 shadow-md z-20">
              {cartCount > 99 ? "99+" : cartCount.toLocaleString("fa-IR")}
            </span>
          )}
        </div>
      </LocalizedClientLink>

      {/* Nav Bar */}
      <div className="bg-white rounded-t-2xl shadow-[0_-4px_20px_rgba(0,0,0,0.08)] px-4 pt-3 pb-1">
        <div className="flex items-center justify-around">
          <MobileNavItem href="/" isActive={isActive("/") && !isActive("/store") && !isActive("/categories")} label="خانه" icon={<Home className="w-5 h-5" />} />
          <button onClick={openSideMenu} className="flex flex-col items-center">
            <MobileNavItemContent isActive={false} label="دسته‌بندی" icon={<LayoutGrid className="w-5 h-5" />} />
          </button>
          <div className="w-14" />
          <MobileNavItem href="/account/orders" isActive={isActive("/account/orders")} label="سفارش‌ها" icon={<FileText className="w-5 h-5" />} />
          <MobileNavItem href="/account" isActive={isActive("/account")} label="حساب" icon={<User className="w-5 h-5" />} />
        </div>
      </div>
    </nav>
  )
}

function getCartIdFromStorage(): string {
  if (typeof window === "undefined") return ""
  const match = document.cookie.match(/_medusa_cart_id=([^;]+)/)
  if (match) return match[1]
  return localStorage.getItem("medusa_cart_id") || ""
}

function MobileNavItem({ href, isActive, label, icon }: { href: string; isActive: boolean; label: string; icon: React.ReactNode }) {
  return (
    <LocalizedClientLink href={href} className="flex flex-col items-center">
      <MobileNavItemContent isActive={isActive} label={label} icon={icon} />
    </LocalizedClientLink>
  )
}

function MobileNavItemContent({ isActive, label, icon }: { isActive: boolean; label: string; icon: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-0.5 py-1 px-2">
      <div className={`transition-colors duration-200 ${isActive ? "text-rose-600" : "text-slate-400"}`}>
        {icon}
      </div>
      <span className={`text-[10px] font-medium transition-colors duration-200 ${isActive ? "text-rose-600" : "text-slate-500"}`}>
        {label}
      </span>
    </div>
  )
}