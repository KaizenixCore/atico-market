"use client"

import { useEffect, useRef } from "react"
import { useParams, useRouter } from "next/navigation"
import { HttpTypes } from "@medusajs/types"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import { signout } from "@lib/data/customer"
import { useHoverIntent } from "@lib/hooks/use-hover-intent"
import { ChevronDown, House, LogOut, MapPin, Package, User } from "lucide-react"

type UserMenuProps = {
  customer: HttpTypes.StoreCustomer
}

const USER_MENU_ITEMS: { label: string; href: string; Icon: typeof House }[] = [
  { label: "پیشخوان", href: "/account", Icon: House },
  { label: "سفارش‌های من", href: "/account/orders", Icon: Package },
  { label: "آدرس‌های من", href: "/account/addresses", Icon: MapPin },
  { label: "اطلاعات حساب", href: "/account/profile", Icon: User },
]

/**
 * HEADER-UI-5 — account trigger rebuilt as ONE inline flex pill (no absolute
 * layers → zero overlap), hover-intent menu with dead-zone bridge + viewport
 * clamp + full keyboard/screen-reader support.
 */
const UserMenu = ({ customer }: UserMenuProps) => {
  const triggerRef = useRef<HTMLButtonElement>(null)
  const { countryCode } = useParams() as { countryCode: string }
  const router = useRouter()

  // Shared hover-intent (HEADER-UI-11): ONE open state + ONE timer, bound on the
  // wrapper that contains trigger AND panel; the cart popover uses this same hook.
  const intent = useHoverIntent({ triggerRef })

  const firstName = customer.first_name || ""
  const lastName = customer.last_name || ""
  const fullName = `${firstName} ${lastName}`.trim()
  const initial = (firstName || lastName || "U").charAt(0).toUpperCase()
  const phone = customer.phone || ""
  const formattedPhone = phone.replace(/(\d{4})(\d{3})(\d{4})/, "$1 $2 $3")

  // Panel is ALWAYS mounted so the enter (160ms) / exit (120ms) CSS
  // transition reliably animates on every open/close class flip — there is
  // no mount-vs-frame race. When closed it is inert, opacity-0, and not
  // pointer-interactive.
  // The shared hook owns hover-intent, all timers, outside-tap close, Escape/
  // Tab close, blur close, route-change close and the mount/unmount exit hold.

  // Keyboard menu-item cycling: ArrowDown/ArrowUp move focus inside the open menu.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!intent.open) return
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault()
        const menu = intent.containerRef.current?.querySelector('[role="menu"]')
        const items = menu ? Array.from(menu.querySelectorAll('[role="menuitem"]')) : []
        if (!items.length) return
        const current = items.indexOf(document.activeElement as Element)
        const next =
          e.key === "ArrowDown"
            ? (current + 1) % items.length
            : (current - 1 + items.length) % items.length
        ;(items[next] as HTMLElement).focus()
      }
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [intent.open])

  const handleLogout = async () => {
    intent.closeNow()
    await signout(countryCode)
  }

  // prefers-reduced-motion: opacity-only fade (no transforms).
  const reducedMotion =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches

  // Enter 160ms / Exit 120ms — spec'd cubic-bezier(0.16, 1, 0.3, 1).
  const PANEL_BASE =
    "w-full before:absolute before:-top-[10px] before:inset-x-0 before:h-[10px] before:content-[''] rounded-2xl border border-gray-100 bg-white p-1.5 shadow-[0_12px_40px_-8px_rgba(15,23,42,0.18)] origin-top"
  const PANEL_SHOWN = reducedMotion ? "opacity-100" : "opacity-100 translate-y-0 scale-100"
  const PANEL_HIDDEN = reducedMotion ? "opacity-0" : "opacity-0 -translate-y-1.5 scale-[0.97]"
  const PANEL_TRANS = reducedMotion
    ? "transition-opacity duration-[160ms]"
    : "transition-all duration-[160ms] ease-[cubic-bezier(0.16,1,0.3,1)]"
  const PANEL_LEAVE = reducedMotion
    ? "transition-opacity duration-[120ms]"
    : "transition-all duration-[120ms] ease-[cubic-bezier(0.16,1,0.3,1)]"

  return (
    <div
      ref={intent.containerRef}
      {...intent.bindWrapper}
      className="group relative flex items-center"
    >
      {/* HEADER-UI-5 — trigger: ONE inline flex pill, single row, zero overlap */}
      <button
        type="button"
        ref={triggerRef}
        onClick={intent.handleTriggerClick}
        onKeyDown={intent.handleTriggerKeyDown}
        onFocus={intent.handleTriggerFocus}
        data-account-trigger
        data-testid="nav-user-button"
        aria-haspopup="menu"
        aria-expanded={intent.open}
        aria-label={`حساب کاربری ${fullName || ""}`.trim()}
        className="group inline-flex items-center gap-2 h-11 lg:h-12 shrink-0 rounded-full border border-gray-200 bg-white ps-1 pe-2.5 lg:ps-1.5 lg:pe-3 shadow-sm transition-all duration-200 hover:border-[#f47b20]/40 hover:bg-orange-50 hover:shadow-md active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#f47b20]"
      >
        <span className="grid h-9 w-9 lg:h-10 lg:w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#f47b20] to-[#e05e00] text-white text-[13px] lg:text-sm font-bold leading-none">
          {initial}
        </span>
        <span className="hidden lg:block max-w-[96px] truncate text-[13px] font-medium text-slate-700">
          {fullName}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition duration-200 group-hover:text-[#f47b20] ${intent.open ? "rotate-180" : ""}`}
        />
      </button>

      {/* Panel shell — anchored at the trigger's inline-end (end-0) so it grows
          INWARD toward page centre and can never cross the viewport edge in the
          first byte of server HTML (HEADER-UI-10; removes the JS clamp). */}
      <div
        className={`absolute top-[calc(100%+10px)] end-0 z-50 w-[264px] ${intent.showPanel ? "" : "pointer-events-none"}`}
        aria-hidden={!intent.showPanel}
      >
        <div
          role="menu"
          data-account-panel
          {...(intent.showPanel ? {} : { inert: true, "aria-hidden": true })}
          className={`${PANEL_BASE} ${
            intent.showPanel && !intent.leaving ? PANEL_SHOWN : PANEL_HIDDEN
          } ${intent.showPanel && intent.leaving ? PANEL_LEAVE : PANEL_TRANS}`}
        >
              {/* Caret */}
              <span className="absolute -top-[5px] end-6 h-2.5 w-2.5 rotate-45 border-s border-t border-gray-100 bg-white" aria-hidden="true" />

              {/* Header block — avatar + name + phone (LTR per HEADER-UI-5) */}
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#f47b20] to-[#e05e00] text-white text-sm font-bold leading-none">
                  {initial}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-800">{fullName || "کاربر"}</p>
                  <p className="truncate">
                    <span dir="ltr" className="text-[11px] text-slate-400 tabular-nums [unicode-bidi:isolate]">
                      {formattedPhone}
                    </span>
                  </p>
                </div>
              </div>
              <div className="my-1.5 h-px bg-gray-100" />

              {/* Menu items */}
              <div className="p-1">
                {USER_MENU_ITEMS.map(({ label, href, Icon }) => (
                  <LocalizedClientLink
                    key={href}
                    href={href}
                    role="menuitem"
                    onClick={intent.closeNow}
                    className="flex h-10 items-center gap-2.5 rounded-xl px-2.5 text-[13px] font-medium text-slate-600 transition-colors hover:bg-orange-50 hover:text-[#f47b20]"
                  >
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-slate-50">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1 truncate">{label}</span>
                  </LocalizedClientLink>
                ))}
              </div>

              <div className="my-1.5 h-px bg-gray-100" />

              {/* Logout */}
              <button
                type="button"
                onClick={handleLogout}
                role="menuitem"
                data-testid="nav-logout-button"
                className="flex h-10 w-full items-center gap-2.5 rounded-xl px-2.5 text-[13px] font-medium text-red-600 transition-colors hover:bg-red-50 hover:text-red-700"
              >
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-red-50">
                  <LogOut className="h-4 w-4 text-red-500" />
                </span>
                <span className="min-w-0 flex-1 truncate">خروج از حساب</span>
              </button>
        </div>
      </div>
    </div>
  )
}

export default UserMenu