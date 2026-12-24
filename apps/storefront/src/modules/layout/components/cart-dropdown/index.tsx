"use client"

import { AnimatePresence, motion } from "framer-motion"
import { ShoppingCart, Trash2, X as XIcon } from "lucide-react"
import Minus from "@modules/common/icons/minus"
import Plus from "@modules/common/icons/plus"
import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { usePathname } from "next/navigation"
import { HttpTypes } from "@medusajs/types"
import { convertToLocale } from "@lib/util/money"
import { toPersianDigits } from "@lib/util/fa-num"
import { deleteLineItem, retrieveCart, updateLineItem } from "@lib/data/cart"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import Thumbnail from "@modules/products/components/thumbnail"
import ErrorMessage from "@modules/checkout/components/error-message"
import { useHoverIntent } from "@lib/hooks/use-hover-intent"

/** HEADER-UI-11 — the cart popover shares the account menu's hover-intent hook:
 *  one open state, one timer, wrapper-bound enter/leave, gap bridge, and closes
 *  on Escape / Tab / blur / route change / outside tap. The add-to-cart auto-open
 *  survives as a short transient that an explicit hover-off always outranks. */
const DESKTOP_ANCHOR = "hidden md:block absolute top-[calc(100%+10px)] end-0 z-50 w-[420px]"
const DESKTOP_PANEL =
  "max-h-[85vh] overflow-hidden bg-white rounded-2xl border border-gray-100 shadow-[0_20px_60px_-15px_rgba(0,0,0,0.25)]"
const PANEL_SHOWN = "opacity-100 translate-y-0 scale-100"
const PANEL_HIDDEN = "opacity-0 translate-y-3 scale-[0.98]"
const PANEL_ENTER = "transition-all ease-out duration-180"
const PANEL_LEAVE = "transition-all ease-in duration-150"
/** how long the add-to-cart feedback panel stays when the pointer is NOT over
 *  the cart (must let acceptance B close within 500ms of the pointer leaving). */
const AUTO_OPEN_MS = 400

const CartDropdown = ({ cart: initialCart }: { cart?: HttpTypes.StoreCart | null }) => {
  const [cart, setCart] = useState(initialCart)
  const [isMobile, setIsMobile] = useState(true)
  const pathname = usePathname()

  const totalItems = cart?.items?.reduce((acc, item) => acc + (item.quantity || 0), 0) || 0
  const subtotal = cart?.subtotal ?? 0
  const prevItems = useRef(totalItems)
  const badgeRef = useRef<HTMLSpanElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const sheetRef = useRef<HTMLDivElement>(null)

  // Shared hover-intent (HEADER-UI-11) — identical open/close behaviour to the
  // account menu: ONE open state, ONE pending timer, wrapper-bound enter/leave.
  const intent = useHoverIntent({ triggerRef })

  useEffect(() => {
    intent.registerExtraContain(sheetRef)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // HEADER-UI-3 — cart badge "pop" on count change (scale 1 -> 1.3 -> 1, 250ms).
  // HEADER-UI-4 — each badge instance animates itself ONLY if visible (the
  // hidden breakpoint twin must stay inert).
  const popBadge = () => {
    const b = badgeRef.current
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
        try {
          a.cancel()
        } catch {
          /* noop */
        }
      }
    } catch {
      /* noop */
    }
  }
  useEffect(() => {
    const h = () => popBadge()
    window.addEventListener("cart-badge-pop", h)
    return () => window.removeEventListener("cart-badge-pop", h)
  }, [])

  useEffect(() => {
    const mq = typeof window.matchMedia === "function" ? window.matchMedia("(max-width: 767px)") : null
    setIsMobile(mq ? mq.matches : window.innerWidth < 768)
    if (!mq) return
    const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches)
    mq.addEventListener("change", onChange)
    return () => mq.removeEventListener("change", onChange)
  }, [])

  useEffect(() => {
    const refresh = async () => {
      try {
        const fresh = await retrieveCart()
        if (fresh) setCart(fresh)
      } catch {
        /* noop */
      }
    }
    const h = () => void refresh()
    window.addEventListener("cart-updated", h)
    return () => window.removeEventListener("cart-updated", h)
  }, [])

  // add-to-cart feedback open (HEADER-UI-11): survives, but NEVER outranks an
  // explicit hover-off. If the cart-updated lands while the pointer is already
  // gone, it is a 400ms transient; if the pointer is on the cart, hover takes over.
  useEffect(() => {
    if (prevItems.current === totalItems || pathname.includes("/cart")) return
    prevItems.current = totalItems
    if (intent.hovered) intent.openNow()
    else intent.openTransient(AUTO_OPEN_MS)
  }, [totalItems, pathname, intent.hovered])

  const changeQuantity = async (item: HttpTypes.StoreCartLineItem, next: number) => {
    if (next < 1) return
    const prevQty = item.quantity
    setCart((c) => c ? { ...c, items: c.items?.map((it) => (it.id === item.id ? { ...it, quantity: next } : it)) } : c)
    try {
      await updateLineItem({ lineId: item.id, quantity: next })
      window.dispatchEvent(new CustomEvent("cart-updated"))
    } catch (err: any) {
      setCart((c) => c ? { ...c, items: c.items?.map((it) => (it.id === item.id ? { ...it, quantity: prevQty } : it)) } : c)
      throw err
    }
  }

  const panelBody = () => (
    <>
      <div className="flex items-center justify-between border-b border-gray-100 p-3">
        <div className="flex items-center gap-2">
          <ShoppingCart size={20} strokeWidth={1.6} className="text-slate-800" aria-hidden="true" />
          <h3 className="text-base font-bold text-slate-900">سبد خرید</h3>
          {totalItems > 0 && (<span className="bg-[#f47b20] text-white text-[11px] font-bold min-w-[20px] h-5 rounded-full grid place-items-center px-1">{toPersianDigits(totalItems)}</span>)}
        </div>
        <button type="button" onClick={intent.closeNow} aria-label="بستن سبد خرید" className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 transition-colors duration-150 hover:bg-gray-100 hover:text-slate-700 focus-visible:ring-2 focus-visible:ring-offset-2"><XIcon size={16} strokeWidth={2} /></button>
      </div>
      {cart && cart.items?.length ? (<>
        <div className="max-h-[360px] overflow-y-auto px-4 py-1 [&::-webkit-scrollbar]:w-[6px] [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-gray-300">
          {cart.items.slice().sort((a, b) => (a.created_at ?? "") > (b.created_at ?? "") ? -1 : 1).map((item) => (<CartItemRow key={item.id} item={item} currencyCode={cart.currency_code || "IRR"} onChangeQuantity={(next) => changeQuantity(item, next)} />))}
        </div>
        <div className="mt-auto border-t border-gray-100 p-4 shadow-[0_-4px_12px_-8px_rgba(0,0,0,0.08)]">
          <div className="flex items-center justify-between"><span className="text-[13px] text-gray-500">جمع کل (بدون مالیات)</span><span className="text-[15px] font-bold text-gray-900" data-testid="cart-subtotal" data-value={subtotal}>{convertToLocale({ amount: subtotal, currency_code: cart.currency_code || "IRR" })}</span></div>
          <LocalizedClientLink href="/cart" className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-[#f47b20] py-3 text-sm font-bold text-white transition hover:brightness-95 active:scale-[0.98]" data-testid="go-to-cart-button"><ShoppingCart size={16} strokeWidth={1.6} aria-hidden="true" /> مشاهده سبد خرید</LocalizedClientLink>
        </div>
      </>) : (
        <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center"><span className="flex h-16 w-16 items-center justify-center rounded-full bg-gray-100 text-slate-400"><ShoppingCart size={28} strokeWidth={1.4} aria-hidden="true" /></span><p className="text-sm font-bold text-slate-700">سبد خرید شما خالی است</p><LocalizedClientLink href="/store" onClick={intent.closeNow} className="rounded-xl bg-[#f47b20] px-6 py-2.5 text-sm font-bold text-white transition hover:brightness-95 active:scale-[0.98]">مشاهده محصولات</LocalizedClientLink></div>
      )}
    </>
  )

  return (
    <div
      ref={intent.containerRef}
      {...intent.bindWrapper}
      className="relative h-full z-[60]"
      dir="rtl"
    >
      {/* HEADER-UI-3/4 — the cart trigger (plain button, same hit box). */}
      <button
        type="button"
        ref={triggerRef}
        data-cart-target
        className="relative flex items-center justify-center h-11 w-11 md:h-11 md:w-11 lg:h-12 lg:w-12 rounded-full border border-gray-200 bg-white shadow-sm text-slate-700 transition-all duration-200 hover:border-[#f47b20]/40 hover:bg-orange-50 hover:shadow-md hover:scale-105 active:scale-95 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#f47b20]"
        data-testid="nav-cart-link"
        aria-label="سبد خرید"
        aria-haspopup="dialog"
        aria-expanded={intent.open}
        onClick={intent.handleTriggerClick}
        onKeyDown={intent.handleTriggerKeyDown}
        onFocus={intent.handleTriggerFocus}
      >
        <ShoppingCart className="h-5 w-5 lg:h-6 lg:w-6 text-slate-700" strokeWidth={1.75} aria-hidden="true" />
        {totalItems > 0 && (<span ref={badgeRef} className="absolute -top-1 -end-1 z-10 flex h-[20px] min-w-[20px] lg:h-[22px] lg:min-w-[22px] items-center justify-center rounded-full bg-[#f47b20] px-1 text-[10px] lg:text-[11px] font-bold leading-none text-white ring-2 ring-white">{toPersianDigits(totalItems)}</span>)}
      </button>

      {/* Desktop panel — always MOUNTED (like the account menu) so enter/exit
          transitions animate reliably; pointer-events-none + aria-hidden when
          closed so it can never trap :hover. The -mt-2.5 strip above the panel
          bridges the 10px trigger->panel gap so crossing it never leaves the
          wrapper (the panel box stays exactly where UI-10 measured it). */}
      <div
        className={`${DESKTOP_ANCHOR} ${intent.showPanel ? "" : "pointer-events-none"}`}
        aria-hidden={!intent.showPanel}
      >
        <div className="-mt-2.5 h-2.5" aria-hidden="true" />
        <div
          data-testid="nav-cart-dropdown"
          className={`${DESKTOP_PANEL} ${intent.leaving ? PANEL_LEAVE : PANEL_ENTER} ${
            intent.showPanel && !intent.leaving ? PANEL_SHOWN : PANEL_HIDDEN
          }`}
        >
          {panelBody()}
        </div>
      </div>

      {/* Mobile bottom sheet (unchanged) — portalled, so register it as "inside"
          for outside-tap detection. */}
      {intent.showPanel && isMobile && createPortal(<AnimatePresence><motion.div className="fixed inset-0 z-[70]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18, ease: "easeOut" }}><div className="fixed inset-0 bg-black/30" onClick={intent.closeNow} aria-hidden="true" /><motion.div ref={sheetRef} className="fixed inset-x-0 bottom-0 z-10 max-h-[85vh] overflow-hidden bg-white rounded-t-2xl pb-[env(safe-area-inset-bottom)]" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ duration: 0.18, ease: "easeOut" }} data-testid="nav-cart-dropdown">{panelBody()}</motion.div></motion.div></AnimatePresence>, document.body)}
    </div>
  )
}

function CartItemRow({ item, currencyCode, onChangeQuantity }: { item: HttpTypes.StoreCartLineItem; currencyCode: string; onChangeQuantity: (next: number) => Promise<void> }) {
  const [removing, setRemoving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const run = async (fn: () => Promise<void>) => {
    setError(null)
    setBusy(true)
    try {
      await fn()
    } catch (e: any) {
      setError(e?.message || "خطا")
    } finally {
      setBusy(false)
    }
  }

  const price = item.total ?? 0
  const original = item.original_total ?? 0
  const hasDiscount = original > price

  return (
    <div className={`flex items-start gap-3 border-b border-gray-100 py-3 last:border-0 transition-all duration-200 ${removing ? "max-h-0 overflow-hidden opacity-0 py-0" : "opacity-100"}`} data-testid="cart-item">
      <LocalizedClientLink href={`/products/${item.product_handle}`} className="shrink-0" data-testid="product-link"><Thumbnail thumbnail={item.thumbnail} images={item.variant?.product?.images} size="square" className="!w-16 !h-16 rounded-xl" /></LocalizedClientLink>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <LocalizedClientLink href={`/products/${item.product_handle}`} className="truncate max-w-full text-sm font-medium text-slate-900 hover:text-[#f47b20]">{item.title}</LocalizedClientLink>
        <div className="flex items-center gap-1.5"><span className="text-sm font-bold text-[#f47b20]">{convertToLocale({ amount: price, currency_code: currencyCode })}</span>{hasDiscount && <span className="text-xs text-gray-400 line-through">{convertToLocale({ amount: original, currency_code: currencyCode })}</span>}</div>
        <ErrorMessage error={error} />
        <div dir="ltr" className="inline-flex items-center h-8 w-fit rounded-full border border-gray-200 bg-white">
          <button type="button" onClick={() => run(() => onChangeQuantity(item.quantity - 1))} disabled={item.quantity <= 1 || busy} aria-label="کاهش تعداد" className="w-7 h-7 rounded-full hover:bg-gray-100 disabled:opacity-40 grid place-items-center text-slate-500"><Minus size={14} strokeWidth={2} /></button>
          <span className="w-6 text-center text-[13px] font-semibold tabular-nums text-slate-700">{toPersianDigits(item.quantity || 0)}</span>
          <button type="button" onClick={() => run(() => onChangeQuantity(item.quantity + 1))} disabled={busy} aria-label="افزایش تعداد" className="w-7 h-7 rounded-full hover:bg-gray-100 grid place-items-center text-slate-500"><Plus size={14} strokeWidth={2} /></button>
        </div>
      </div>
      <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); setRemoving(true); deleteLineItem(item.id).then(() => window.dispatchEvent(new CustomEvent("cart-updated"))).catch((e: any) => setError(e?.message || "خطا")).finally(() => setRemoving(false)) }} aria-label="حذف از سبد خرید" data-testid="cart-item-remove-button" className="self-start -mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-gray-400 transition-colors duration-150 hover:bg-red-50 hover:text-red-500 focus-visible:ring-2 focus-visible:ring-offset-2"><Trash2 size={16} strokeWidth={1.6} /></button>
    </div>
  )
}

export default CartDropdown
