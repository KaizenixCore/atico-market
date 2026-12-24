"use client"

import { addToCart } from "@lib/data/cart"
import { useIntersection } from "@lib/hooks/use-in-view"
import { HttpTypes } from "@medusajs/types"
import { toPersianDigits } from "@lib/util/fa-num"
import OptionSelect from "@modules/products/components/product-actions/option-select"
import { useToast } from "@modules/common/components/toast"
import { isEqual } from "lodash"
import { Heart, GitCompare, ShoppingCart, Loader2, ShieldCheck } from "lucide-react"
import { useParams, usePathname, useSearchParams, useRouter } from "next/navigation"
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import ProductPrice from "../product-price"
import MobileActions from "./mobile-actions"
import MobileAddToCartDock from "./mobile-add-to-cart-pill"
import {
  USE_REFERENCE_FIXTURE,
  REFERENCE_PRODUCT,
} from "@modules/products/data/pdp-reference-fixture"

type ProductActionsProps = {
  product: HttpTypes.StoreProduct
  region: HttpTypes.StoreRegion
  disabled?: boolean
}

const optionsAsKeymap = (
  variantOptions: HttpTypes.StoreProductVariant["options"]
) => {
  return variantOptions?.reduce((acc: Record<string, string>, varopt) => {
    if (varopt.option_id) acc[varopt.option_id] = varopt.value
    return acc
  }, {})
}

/** Format price to Persian digits with thousands separator */
function formatFaPrice(n: number): string {
  return toPersianDigits(n.toLocaleString("en-US"))
}

/** ── Helper: get calculated_price_number from variant ── */
function getCalculatedPriceNumber(
  variant: HttpTypes.StoreProductVariant | undefined
): number | undefined {
  if (!variant) return undefined
  const cp = (variant as unknown as Record<string, unknown>)?.calculated_price
  if (cp && typeof cp === "object") {
    return (cp as Record<string, unknown>)?.calculated_amount as number | undefined
  }
  return undefined
}

function getOriginalPriceNumber(
  variant: HttpTypes.StoreProductVariant | undefined
): number | undefined {
  if (!variant) return undefined
  const cp = (variant as unknown as Record<string, unknown>)?.calculated_price
  if (cp && typeof cp === "object") {
    return (cp as Record<string, unknown>)?.original_amount as number | undefined
  }
  return undefined
}

/** ── Reference buy box (fixture) — modern two-column layout ── */
function ReferenceActions() {
  const data = REFERENCE_PRODUCT
  const [selectedVariant, setSelectedVariant] = useState(
    data.variants.options[0]
  )
  const [quantity, setQuantity] = useState(1)
  const [isAdding, setIsAdding] = useState(false)
  const [added, setAdded] = useState(false)
  const [favorited, setFavorited] = useState(false)
  const [compared, setCompared] = useState(false)
  
  const price = {
    original: selectedVariant?.price?.original ?? data.price.original,
    final: selectedVariant?.price?.final ?? data.price.final,
    discountPercent:
      selectedVariant?.price?.discountPercent ?? data.price.discountPercent,
    currency: data.price.currency,
  }
  const maxQty = 10
  const hasDiscount = price.original > price.final && price.discountPercent > 0

  const handleAddToCart = async () => {
    setIsAdding(true)
    await new Promise((r) => setTimeout(r, 700))
    setIsAdding(false)
    setAdded(true)
    window.dispatchEvent(new CustomEvent("cart-updated"))
    setTimeout(() => setAdded(false), 2500)
  }

  return (
    <div className="flex flex-col gap-2" dir="rtl">
      {/* ── Row 1: Price block ── */}
      <div className="flex items-center justify-between rounded-lg border border-slate-200/60 bg-gradient-to-l from-orange-50/30 via-white to-slate-50/20 px-3 py-2.5">
        <div className="flex items-baseline gap-1.5">
          <span className="text-xl font-extrabold text-[#1a2744] md:text-2xl tabular-nums">
            {formatFaPrice(price.final)}
          </span>
          <span className="text-xs font-bold text-slate-500">
            {price.currency}
          </span>
        </div>
        {hasDiscount && (
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-400 line-through">
              {formatFaPrice(price.original)}
            </span>
            <span className="inline-flex h-5 items-center rounded-md bg-rose-500 px-1.5 text-[10px] font-extrabold text-white">
              {toPersianDigits(price.discountPercent)}٪
            </span>
          </div>
        )}
      </div>

      {/* ── Row 2: Two-column grid ── */}
      <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] gap-2.5 sm:items-start">
        {/* Right column: Variant Selection */}
        <div className="min-w-0 space-y-1.5">
          <span className="text-xs font-bold text-slate-500">
            {data.variants.label}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {data.variants.options.map((opt) => {
              const active = selectedVariant?.value === opt.value
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={!opt.inStock}
                  onClick={() => setSelectedVariant(opt)}
                  className={[
                    "h-8 rounded-lg border px-2.5 text-[11px] font-bold transition-all",
                    active
                      ? "border-[#f47b20] bg-orange-50 text-[#f47b20] ring-1 ring-[#f47b20]/20"
                      : "border-slate-200 bg-white text-slate-700 hover:border-[#f47b20]/50 hover:bg-slate-50",
                    !opt.inStock ? "cursor-not-allowed opacity-40" : "cursor-pointer",
                  ].join(" ")}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Left column: Purchase controls */}
        <div className="min-w-0 flex flex-col gap-1.5">
          {/* Sub-row 1: Quantity + Add to Cart */}
          <div className="flex items-center gap-2">
            <div className="flex h-9 shrink-0 items-center justify-between rounded-lg border border-slate-200 bg-slate-50">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                disabled={quantity <= 1 || isAdding}
                className="grid h-full w-8 place-items-center text-sm font-bold text-slate-600 transition-colors duration-150 hover:bg-white hover:text-[#f47b20] disabled:opacity-40"
              >
                −
              </button>
              <span className="w-8 text-center text-sm font-extrabold text-[#1a2744] tabular-nums">
                {toPersianDigits(quantity)}
              </span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                disabled={quantity >= maxQty || isAdding}
                className="grid h-full w-8 place-items-center text-sm font-bold text-slate-600 transition-colors duration-150 hover:bg-white hover:text-[#f47b20] disabled:opacity-40"
              >
                +
              </button>
            </div>

            <button
              type="button"
              onClick={handleAddToCart}
              disabled={isAdding}
              className={[
                "relative flex h-9 flex-1 min-w-0 items-center justify-center gap-1.5 overflow-hidden rounded-lg px-3 text-sm font-bold transition-all duration-200 ease-out active:scale-[0.97]",
                isAdding
                  ? "bg-gradient-to-l from-[#e06b15] to-[#f47b20] text-white"
                  : added
                  ? "bg-gradient-to-l from-emerald-500 to-emerald-600 text-white"
                  : "bg-gradient-to-l from-[#f47b20] to-[#e06b15] text-white shadow-[0_2px_8px_rgba(0,0,0,0.08)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.12)] cursor-pointer",
              ].join(" ")}
            >
              {isAdding ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  در حال افزودن...
                </>
              ) : added ? (
                <>
                  <svg viewBox="0 0 24 24" className="h-4 w-4 fill-white">
                    <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
                  </svg>
                  افزوده شد
                </>
              ) : (
                <>
                  <ShoppingCart className="h-4 w-4" />
                  افزودن به سبد خرید
                </>
              )}
            </button>
          </div>

          {/* Sub-row 2: Wishlist + Compare — equal width grid */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setFavorited((v) => !v)}
              className={[
                "flex h-8 w-full items-center justify-center gap-1 rounded-lg border text-[11px] font-medium transition-colors duration-150",
                favorited
                  ? "border-rose-300 bg-rose-50 text-rose-500"
                  : "border-gray-200 bg-white text-gray-600 hover:border-[#f47b20] hover:text-[#f47b20]",
              ].join(" ")}
              aria-label="افزودن به علاقه‌مندی"
              title="افزودن به علاقه‌مندی"
            >
              <Heart className={["h-3.5 w-3.5", favorited ? "fill-rose-500" : ""].join(" ")} />
              علاقه‌مندی
            </button>
            <button
              type="button"
              onClick={() => setCompared((v) => !v)}
              className={[
                "flex h-8 w-full items-center justify-center gap-1 rounded-lg border text-[11px] font-medium transition-colors duration-150",
                compared
                  ? "border-slate-400 bg-slate-100 text-slate-800"
                  : "border-gray-200 bg-white text-gray-600 hover:border-[#f47b20] hover:text-[#f47b20]",
              ].join(" ")}
              aria-label="مقایسه محصول"
              title="مقایسه محصول"
            >
              <GitCompare className="h-3.5 w-3.5" />
              مقایسه
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

/** G40 — shared purchase controls (single row at lg+, two rows below lg).
 *  <lg: row 1 = [compact qty stepper][add to cart], row 2 = [wishlist][compare]
 *  with full text labels.
 *  lg+ (G59-C): ONE row `minmax(0,1fr) auto auto auto`; RTL display order is
 *  [add to cart (flex-1)][qty stepper] … [wishlist][compare] — the primary pair
 *  sits together at the right (order-1 + order-2), favourites/compare are pushed
 *  to the far LEFT end as smaller icon/outline buttons (order-3 + order-4).
 *  The two mobile wrappers are flattened by `lg:contents` so there is a SINGLE
 *  set of DOM nodes (one ATC, one data-testid, one set of buttons). Wishlist/compare
 *  collapse to icon-only between 1024px and 1151px (aria-label + title always
 *  present) and regain their text from min-[1152px]. All four controls are
 *  h-11; the add-to-cart owns the flexible column so nothing wraps or
 *  overflows above lg. */
function PurchaseControls({
  quantity,
  maxQty,
  setQuantity,
  handleAddToCart,
  isAdding,
  added,
  atcLabel,
  needsSelection,
  inStock,
  buttonDisabled,
  favorited,
  setFavorited,
  compared,
  setCompared,
  atcButtonRef,
  variantLayout,
  variantSelector,
}: {
  quantity: number
  maxQty: number
  setQuantity: (value: number | ((prev: number) => number)) => void
  handleAddToCart: () => void
  isAdding: boolean
  added?: boolean
  atcLabel: string
  needsSelection: boolean
  inStock: boolean
  buttonDisabled: boolean
  favorited: boolean
  setFavorited: (v: boolean | ((prev: boolean) => boolean)) => void
  compared: boolean
  setCompared: (v: boolean | ((prev: boolean) => boolean)) => void
  atcButtonRef?: { current: HTMLDivElement | null }
  /** G41 — multi-variant only: the variant selector joins the controls row
   *  from 1440px (measured floor: below it the ATC would fall under 150px),
   *  and is a full-width row ABOVE [stepper+ATC] below 1440. Never passed by
   *  the single-variant branch, so that layout stays byte-identical. */
  variantLayout?: boolean
  variantSelector?: ReactNode
}) {
  // G41 — variant mode keeps the very same DOM/state/refs; only the single
  // row's breakpoint moves lg(1024) → 1440 so the ATC never drops below 150px.
  const flatten = variantLayout ? "min-[1440px]:contents" : "lg:contents"
  const rootLayout = variantLayout
    ? "flex flex-col gap-2 min-[1440px]:grid min-[1440px]:grid-cols-[minmax(150px,1fr)_minmax(140px,180px)_auto_auto_auto] min-[1440px]:items-stretch min-[1440px]:gap-2"
    : "flex flex-col gap-2 lg:grid lg:grid-cols-[minmax(0,1fr)_auto_auto_auto] lg:items-stretch lg:gap-2"
  const stepperLayout = variantLayout
    ? "grid h-11 w-28 shrink-0 grid-cols-3 items-stretch overflow-hidden rounded-lg border border-slate-200 bg-slate-50 min-[1440px]:order-3"
    : "grid h-11 w-28 shrink-0 grid-cols-3 items-stretch overflow-hidden rounded-lg border border-slate-200 bg-slate-50 lg:order-2"
  const atcWrapLayout = variantLayout ? "min-w-0 min-[1440px]:order-1" : "min-w-0 lg:order-1"
  const favLayout = variantLayout
    ? "flex h-11 min-w-0 items-center justify-center gap-1 rounded-lg border text-[11px] font-medium transition-colors duration-150 min-[1440px]:order-4 min-[1440px]:w-11 min-[1440px]:px-0"
    : "flex h-11 min-w-0 items-center justify-center gap-1 rounded-lg border text-[11px] font-medium transition-colors duration-150 lg:w-11 lg:order-3 lg:px-0 min-[1152px]:w-auto min-[1152px]:px-2"
  const cmpLayout = variantLayout
    ? "flex h-11 min-w-0 items-center justify-center gap-1 rounded-lg border text-[11px] font-medium transition-colors duration-150 min-[1440px]:order-5 min-[1440px]:w-11 min-[1440px]:px-0"
    : "flex h-11 min-w-0 items-center justify-center gap-1 rounded-lg border text-[11px] font-medium transition-colors duration-150 lg:w-11 lg:order-4 lg:px-0 min-[1152px]:w-auto min-[1152px]:px-2"
  const labelLayout = variantLayout
    ? "whitespace-nowrap min-[1440px]:hidden"
    : "whitespace-nowrap lg:hidden min-[1152px]:inline"

  return (
    <div className={rootLayout}>
      {/* G41 — variant selector: full-width ABOVE the controls below 1440, and
          the 2nd column of the RTL row ([ATC][selector][fav][cmp][stepper])
          from 1440 via order-2. */}
      {variantSelector != null && (
        <div className="min-w-0 min-[1440px]:order-2">{variantSelector}</div>
      )}

      {/* Row 1 (mobile/tablet): [qty stepper][add to cart] — children become
          direct grid items of the lg row via lg:contents */}
      <div className={`grid grid-cols-[auto_minmax(0,1fr)] gap-2 ${flatten}`}>
        {/* Compact qty stepper (w-28) — rightmost below lg, leftmost at lg+ */}
        <div className={stepperLayout}>
          <button
            type="button"
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            disabled={quantity <= 1 || isAdding}
            className="grid h-full place-items-center text-base font-bold text-slate-600 transition-colors duration-150 hover:bg-white hover:text-[#f47b20] disabled:opacity-40"
            aria-label="کاهش تعداد"
          >
            −
          </button>
          <span className="grid h-full place-items-center text-sm font-extrabold text-[#1a2744] tabular-nums">
            {toPersianDigits(quantity)}
          </span>
          <button
            type="button"
            onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
            disabled={quantity >= maxQty || isAdding || !inStock}
            className="grid h-full place-items-center text-base font-bold text-slate-600 transition-colors duration-150 hover:bg-white hover:text-[#f47b20] disabled:opacity-40"
            aria-label="افزایش تعداد"
          >
            +
          </button>
        </div>

        {/* Add to cart — the flexible 1fr column of the lg row */}
        <div ref={atcButtonRef} className={atcWrapLayout}>
          <button
            type="button"
            onClick={handleAddToCart}
            disabled={buttonDisabled}
            className={[
              "pdp-shimmer flex h-11 w-full min-w-0 items-center justify-center gap-1.5 overflow-hidden rounded-lg px-3 text-sm font-bold transition-all duration-200 ease-out active:scale-[0.97]",
              isAdding
                ? "bg-gradient-to-l from-[#e06b15] to-[#f47b20] text-white"
                : added
                ? "bg-gradient-to-l from-emerald-500 to-emerald-600 text-white"
                : buttonDisabled
                ? "bg-slate-200 text-slate-400 shadow-none"
                : "bg-gradient-to-l from-[#f47b20] to-[#e06b15] text-white shadow-[0_2px_8px_rgba(0,0,0,0.08)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.12)] cursor-pointer",
            ].join(" ")}
            data-testid="add-product-button"
          >
            {isAdding ? (
              <>
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                در حال افزودن...
              </>
            ) : added ? (
              <>
                <svg viewBox="0 0 24 24" className="h-4 w-4 fill-white">
                  <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
                </svg>
                افزوده شد
              </>
            ) : (
              <>
                <ShoppingCart className="h-4 w-4 shrink-0" />
                {atcLabel}
              </>
            )}
          </button>
        </div>
      </div>

      {/* Row 2 (mobile/tablet): [wishlist][compare] — flattened at lg+ */}
      <div className={`grid grid-cols-2 gap-2 ${flatten}`}>
        <button
          type="button"
          onClick={() => setFavorited((v) => !v)}
          className={[
            favLayout,
            favorited
              ? "border-rose-300 bg-rose-50 text-rose-500"
              : "border-gray-200 bg-white text-gray-600 hover:border-[#f47b20] hover:text-[#f47b20]",
          ].join(" ")}
          aria-label="افزودن به علاقه‌مندی"
          title="افزودن به علاقه‌مندی"
        >
          <Heart className={["h-4 w-4 shrink-0", favorited ? "fill-rose-500" : ""].join(" ")} />
          <span className={labelLayout}>علاقه‌مندی</span>
        </button>
        <button
          type="button"
          onClick={() => setCompared((v) => !v)}
          className={[
            cmpLayout,
            compared
              ? "border-slate-400 bg-slate-100 text-slate-800"
              : "border-gray-200 bg-white text-gray-600 hover:border-[#f47b20] hover:text-[#f47b20]",
          ].join(" ")}
          aria-label="مقایسه محصول"
          title="مقایسه محصول"
        >
          <GitCompare className="h-4 w-4 shrink-0" />
          <span className={labelLayout}>مقایسه</span>
        </button>
      </div>
    </div>
  )
}

/** ── Real data buy box (reference UI style with real Medusa data) ── */
export default function ProductActions({
  product,
  disabled,
}: ProductActionsProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { toast: fireToast } = useToast()

  const [options, setOptions] = useState<Record<string, string | undefined>>({})
  const [quantity, setQuantity] = useState(1)
  const [isAdding, setIsAdding] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [favorited, setFavorited] = useState(false)
  const [compared, setCompared] = useState(false)

  // Fixture mode short-circuit — render reference buy box, skip Medusa cart logic
  if (USE_REFERENCE_FIXTURE) return <ReferenceActions />

  const countryCode = useParams().countryCode as string

  useEffect(() => {
    if (product.variants?.length === 1) {
      const variantOptions = optionsAsKeymap(product.variants[0].options)
      setOptions(variantOptions ?? {})
    }
  }, [product.variants])

  const noVariants = !product.variants || product.variants.length === 0

  const hasCalculatedPrice = (variant: HttpTypes.StoreProductVariant): boolean => {
    const cp = (variant as unknown as Record<string, unknown>)?.calculated_price
    if (!cp || typeof cp !== "object") return false
    return (
      typeof (cp as Record<string, unknown>)?.calculated_amount === "number"
    )
  }

  const selectedVariant = useMemo(() => {
    if (noVariants) return undefined
    return (product.variants ?? []).find((v) => {
      const variantOptions = optionsAsKeymap(v.options)
      return isEqual(variantOptions, options)
    })
  }, [product.variants, options, noVariants])

  const setOptionValue = (optionId: string, value: string) => {
    setMessage(null)
    setOptions((prev) => ({ ...prev, [optionId]: value }))
  }

  const isValidVariant = useMemo(() => {
    if ((product.variants?.length ?? 0) === 1) return true
    return product.variants?.some((v) => {
      const variantOptions = optionsAsKeymap(v.options)
      return isEqual(variantOptions, options)
    })
  }, [product.variants, options])

  useEffect(() => {
    const params = new URLSearchParams(searchParams.toString())
    const value = isValidVariant ? selectedVariant?.id : null

    // هنوز variant انتخابی محاسبه نشده (options هنوز همگام نشده). در این
    // حالت value برابر undefined است وparams.get("v_id") هرگز با آن برابر
    // نمی‌شود، پس v_id موجود بی‌دلیل حذف و دوباره اضافه می‌شود → چندین
    // router.replace زائد و لغو درخواست RSC. تا محاسبهٔ variant صبر کن.
    if (isValidVariant && !selectedVariant) return
    
    const currentVId = params.get("v_id")
    if (currentVId === value) return
    
    if (value) {
      params.set("v_id", value)
    } else {
      params.delete("v_id")
    }
    
    const newQuery = params.toString()
    const newUrl = newQuery ? `${pathname}?${newQuery}` : pathname
    
    router.replace(newUrl)
  }, [selectedVariant, isValidVariant, pathname, router, searchParams])

  const inStock = useMemo(() => {
    if (!selectedVariant) return false
    if (!selectedVariant.manage_inventory) return true
    if (selectedVariant.allow_backorder) return true
    return (selectedVariant.inventory_quantity || 0) > 0
  }, [selectedVariant])

  const maxQty = useMemo(() => {
    if (!selectedVariant) return 1
    if (!selectedVariant.manage_inventory || selectedVariant.allow_backorder)
      return 10
    return Math.max(1, Math.min(selectedVariant.inventory_quantity || 1, 10))
  }, [selectedVariant])

  useEffect(() => {
    if (quantity > maxQty) setQuantity(maxQty)
  }, [maxQty, quantity])

  const actionsRef = useRef<HTMLDivElement>(null)
  const inView = useIntersection(actionsRef, "0px")

  // ── UI-M4g — leak-free ATC state machine ─────────────────────────────
  // buttonState drives the dock's primary button appearance; atcLabelOpen
  // drives the adjacent label. Each has its own timer stored in a ref so
  // rapid taps reset cleanly and unmounting never leaks a timer.
  const [buttonState, setButtonState] = useState<
    "idle" | "loading" | "success" | "error"
  >("idle")
  const [atcLabelOpen, setAtcLabelOpen] = useState(false)
  const revertTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const labelTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const clearRevert = () => {
    if (revertTimer.current) {
      clearTimeout(revertTimer.current)
      revertTimer.current = null
    }
  }
  const clearLabel = () => {
    if (labelTimer.current) {
      clearTimeout(labelTimer.current)
      labelTimer.current = null
    }
  }

  useEffect(() => {
    return () => {
      clearRevert()
      clearLabel()
    }
  }, [])

  const handleAddToCart = async () => {
    setMessage(null)
    if (!selectedVariant?.id) {
      setMessage("لطفاً گزینه محصول را انتخاب کنید.")
      return null
    }
    if (!inStock) {
      setMessage("این گزینه در حال حاضر موجود نیست.")
      return null
    }
    setButtonState("loading")
    setIsAdding(true)
    try {
      const variantExists = product.variants?.some(
        (v) => v.id === selectedVariant.id
      )
      if (!variantExists) {
        setMessage(
          "واریانت انتخاب شده معتبر نیست. لطفاً صفحه را مجدداً بارگذاری کنید."
        )
        setButtonState("error")
        clearRevert()
        revertTimer.current = setTimeout(() => setButtonState("idle"), 1400)
        return
      }
      const res = await addToCart({
        variantId: selectedVariant.id,
        quantity,
        countryCode,
        productVariants: product.variants as
          | { id: string; product_id?: string }[]
          | undefined,
      })
      if (!res.ok) {
        setMessage(res.message)
        setButtonState("error")
        clearRevert()
        revertTimer.current = setTimeout(() => setButtonState("idle"), 1400)
        return
      }
      window.dispatchEvent(new CustomEvent("cart-updated"))
      // UI-M5c — fire the rich global success toast (title + body + action link)
      fireToast({
        variant: "success",
        title: "به سبد خرید اضافه شد",
        body: product.title,
        action: {
          label: "مشاهده سبد",
          href: `${pathname.replace(/\/(products|categories|store)\/.*$/, "")}/cart`,
        },
        duration: 3200,
      })
      // UI-M4g — success state + independent label, each with its own ref-
      // backed timer. No router.refresh(): the cart badge already updates via
      // the cart-updated window event (bottom-nav-bar listener).
      setButtonState("success")
      setAtcLabelOpen(true)
      clearRevert()
      clearLabel()
      revertTimer.current = setTimeout(() => setButtonState("idle"), 1400)
      labelTimer.current = setTimeout(() => setAtcLabelOpen(false), 1400)
    } catch (e: unknown) {
      const error = e instanceof Error ? e : null
      const errorMsg = error?.message || ""
      if (
        errorMsg.includes("do not exist") ||
        errorMsg.includes("not published") ||
        errorMsg.includes("منتشر")
      ) {
        setMessage("این گزینه در سیستم فروش فعال نیست یا محصول منتشر نشده است.")
      } else {
        setMessage("متأسفانه افزودن به سبد خرید با مشکل مواجه شد. لطفاً دوباره تلاش کنید.")
      }
      setButtonState("error")
      clearRevert()
      revertTimer.current = setTimeout(() => setButtonState("idle"), 1400)
    } finally {
      setIsAdding(false)
    }
  }

  const hasMultipleVariants = (product.variants?.length ?? 0) > 1
  // G41 — options of a multi-variant product: the FIRST one joins the controls
  // row (from 1440px), the rest stay full-width above it. Selection state,
  // setters and the URL sync below are untouched.
  const productOptions = product.options || []
  const primaryOption = productOptions[0]
  const needsSelection = hasMultipleVariants && !selectedVariant
  const variantHasNoPrice =
    selectedVariant && !hasCalculatedPrice(selectedVariant)

  // ── Compute price values for reference-style display ──
  const calculatedPriceNum = getCalculatedPriceNumber(selectedVariant)
  const originalPriceNum = getOriginalPriceNumber(selectedVariant)
  const hasDiscount = !!(
    originalPriceNum &&
    calculatedPriceNum &&
    originalPriceNum > calculatedPriceNum
  )
  const discountPercent = hasDiscount
    ? Math.round(
        ((originalPriceNum! - calculatedPriceNum!) / originalPriceNum!) * 100
      )
    : 0

  const buttonDisabled =
    !selectedVariant ||
    !inStock ||
    !!disabled ||
    isAdding ||
    !isValidVariant ||
    !!variantHasNoPrice

  // UI-M4c — observe the in-page add-to-cart button; pill shows when it
  // scrolls out of the viewport.
  const atcButtonRef = useRef<HTMLDivElement>(null)
  // UI-M4e — rootMargin shrinks the top of the viewport by 120px so the
  // dock only appears once the in-page button is clearly scrolled ABOVE
  // the visible area, not merely touching its top edge.
  const atcButtonInView = useIntersection(atcButtonRef, "-120px 0px 0px 0px")
  // Gate the pill hidden until the observer reports its first real reading,
  // so SSR and the first client render both output the hidden state (no
  // layout shift, no hydration mismatch). The IntersectionObserver fires its
  // initial callback before paint; a setTimeout(0) macrotask runs after it,
  // so pillReady flips only once a genuine measurement exists.
  const [pillReady, setPillReady] = useState(false)
  useEffect(() => {
    const id = setTimeout(() => setPillReady(true), 0)
    return () => clearTimeout(id)
  }, [])

  const atcLabel = needsSelection
    ? "گزینه محصول را انتخاب کنید"
    : !inStock
    ? "فعلاً ناموجود است"
    : "افزودن به سبد خرید"

  return (
    <div ref={actionsRef} className="flex flex-col gap-2" dir="rtl">
      {noVariants && (
        <div className="rounded-lg border border-amber-100 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700">
          برای این محصول گزینه قابل خرید تعریف نشده است.
        </div>
      )}

      {/* ── Row 1: Price block ── */}
      <div className="relative overflow-hidden rounded-xl border border-slate-200/60 bg-gradient-to-l from-orange-50/80 via-white to-slate-50/40 px-3 py-2">
        {hasDiscount && (
          <span className="pointer-events-none absolute -left-6 -top-6 h-20 w-20 rounded-full bg-rose-500/10 blur-2xl" />
        )}
        <div className="relative flex items-center justify-between gap-3">
          <ProductPrice product={product} variant={selectedVariant} />
          <div className="flex items-center gap-1 rounded-lg bg-emerald-50/70 px-2 py-1.5 text-emerald-700">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span className="text-[10px] font-bold">اصالت تضمین</span>
          </div>
        </div>
      </div>

      {/* ── Row 2: Two-column grid (capacity right | purchase controls left in RTL) ── */}
      {hasMultipleVariants ? (
        <div className="flex flex-col gap-2">
          {/* Right column: Capacity options */}
          <div className="min-w-0">
            <div className="space-y-2">
              {productOptions.slice(1).map((option) => (
                <OptionSelect
                  key={option.id}
                  option={option}
                  current={options[option.id]}
                  updateOption={setOptionValue}
                  title={option.title ?? ""}
                  data-testid="product-options"
                  disabled={!!disabled || isAdding}
                />
              ))}
            </div>
          </div>

          {/* Left column: Purchase controls — G40: single row at lg+, two rows below */}
          <PurchaseControls
            variantLayout
            variantSelector={
              primaryOption ? (
                <OptionSelect
                  key={primaryOption.id}
                  option={primaryOption}
                  current={options[primaryOption.id]}
                  updateOption={setOptionValue}
                  title={primaryOption.title ?? ""}
                  data-testid="product-options"
                  disabled={!!disabled || isAdding}
                />
              ) : undefined
            }
            quantity={quantity}
            maxQty={maxQty}
            setQuantity={setQuantity}
            handleAddToCart={handleAddToCart}
            isAdding={isAdding}
            added={buttonState === "success"}
            atcLabel={atcLabel}
            needsSelection={needsSelection}
            inStock={inStock}
            buttonDisabled={buttonDisabled}
            favorited={favorited}
            setFavorited={setFavorited}
            compared={compared}
            setCompared={setCompared}
            atcButtonRef={atcButtonRef}
          />
        </div>
      ) : (
        /* ── No variants / single variant: purchase controls only ── */
        <PurchaseControls
          quantity={quantity}
          maxQty={maxQty}
          setQuantity={setQuantity}
          handleAddToCart={handleAddToCart}
          isAdding={isAdding}
          added={buttonState === "success"}
          atcLabel={atcLabel}
          needsSelection={needsSelection}
          inStock={inStock}
          buttonDisabled={buttonDisabled}
          favorited={favorited}
          setFavorited={setFavorited}
          compared={compared}
          setCompared={setCompared}
          atcButtonRef={atcButtonRef}
        />
      )}

      {/* UI-M3: mobile sticky add-to-cart bar disabled
      <MobileActions
        product={product}
        variant={selectedVariant}
        options={options}
        updateOptions={setOptionValue}
        inStock={inStock}
        handleAddToCart={handleAddToCart}
        isAdding={isAdding}
        show={!inView}
        optionsDisabled={!!disabled || isAdding}
      />
      */}

      {/* UI-M4d — scroll-triggered vertical action dock (mobile/tablet) */}
      <MobileAddToCartDock
        show={pillReady && !atcButtonInView}
        disabled={buttonDisabled}
        buttonState={buttonState}
        atcLabelOpen={atcLabelOpen}
        onClick={handleAddToCart}
        label={atcLabel}
        favorited={favorited}
        onFavorite={() => setFavorited((v) => !v)}
        compared={compared}
        onCompare={() => setCompared((v) => !v)}
      />
    </div>
  )
}