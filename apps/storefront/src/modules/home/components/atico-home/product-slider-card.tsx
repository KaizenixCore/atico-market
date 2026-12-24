"use client"

import { useEffect, useRef, useState } from "react"
import type { ReactNode } from "react"
import Link from "next/link"
import Image from "next/image"
import { Heart, ShoppingCart, Star } from "lucide-react"
import type { HttpTypes } from "@medusajs/types"
import { addToCart } from "@lib/data/cart"
import { toPersianDigits } from "@lib/util/fa-num"
import { getPublicBackendUrl } from "@lib/public-urls"
import { useToast } from "@modules/common/components/toast"
import clsx from "clsx"

/**
 * CM3-4h — SHARED product card for the homepage sliders (BestSellers + NewArrivals).
 *
 * This is a 1:1 extraction of the BestSellers card markup/behaviour; both sliders
 * use it so they can never drift. Differences are prop-gated:
 *   - `showToasts` (default false): BestSellers keeps its exact current no-toast
 *     behaviour; NewArrivals turns on the existing global RTL toast for success/error.
 *   - `favorited`: BestSellers passes the server-fetched favourite set; NewArrivals
 *     passes the same (via getMyFavorites).
 *
 * ATC is the SAME existing mechanism BestSellers uses (addToCart from @lib/data/cart,
 * quantity 1, variant-resolution verbatim, cart-updated event, success label) —
 * nothing is rewritten, wrapped, or duplicated.
 */

/**
 * HEADER-UI-3 — decorative "fly to cart" micro-interaction. Uses the Web
 * Animations API (element.animate) — no new dependency; framer-motion would
 * fight a DOM-appended clone. Pure fire-and-forget: NEVER touches cart
 * mutation/state. Skips on prefers-reduced-motion. Cleanup via onfinish +
 * a safety timeout so no dangling node is ever left behind.
 */
function flyToCart(sourceBtn: HTMLButtonElement, thumbUrl: string) {
  try {
    if (typeof window === "undefined" || typeof document === "undefined") return
    if (
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return
    // HEADER-UI-4 — target the FIRST VISIBLE cart element (header trigger ≥md,
    // bottom-bar FAB <md). Never animate toward a hidden/zero-size rect.
    const target = Array.from(
      document.querySelectorAll<HTMLElement>("[data-cart-target]")
    ).find((el) => {
      const r = el.getBoundingClientRect()
      return r.width > 0 && r.height > 0
    })
    if (!target) return
    const start = sourceBtn.getBoundingClientRect()
    const end = target.getBoundingClientRect()
    if (!start.width || !end.width) return
    const size = 34
    const flying = document.createElement("div")
    flying.style.cssText =
      `position:fixed;left:${start.left + start.width / 2 - size / 2}px;top:${start.top + start.height / 2 - size / 2}px;` +
      `width:${size}px;height:${size}px;border-radius:50%;overflow:hidden;z-index:9999;pointer-events:none;background:#f3f4f6;box-shadow:0 2px 10px rgba(0,0,0,0.25)`
    if (thumbUrl) {
      flying.style.backgroundImage = `url('${thumbUrl}')`
      flying.style.backgroundSize = "cover"
      flying.style.backgroundPosition = "center"
    } else {
      flying.textContent = "🛒"
      flying.style.display = "grid"
      flying.style.placeItems = "center"
      flying.style.fontSize = "20px"
    }
    document.body.appendChild(flying)
    const dx = end.left + end.width / 2 - (start.left + start.width / 2)
    const dy = end.top + end.height / 2 - (start.top + start.height / 2)
    const anim = flying.animate(
      [
        { transform: "scale(1)", opacity: 1 },
        { transform: `translate(${dx * 0.4}px, ${dy * 0.4 - 46}px) scale(0.62)`, opacity: 0.92, offset: 0.45 },
        { transform: `translate(${dx}px, ${dy}px) scale(0.22)`, opacity: 0 },
      ],
      { duration: 550, easing: "cubic-bezier(0.22, 0.8, 0.36, 1)", fill: "forwards" }
    )
    anim.onfinish = () => {
      flying.remove()
      try {
        anim.cancel()
      } catch {}
      window.dispatchEvent(new CustomEvent("cart-badge-pop"))
    }
    setTimeout(() => flying.remove(), 1400) // safety cleanup — no dangling node
  } catch {
    /* decorative only — never block cart mutation */
  }
}

function variantInStock(v: HttpTypes.StoreProductVariant): boolean {
  if (!v.manage_inventory) return true
  if (v.allow_backorder) return true
  return (v.inventory_quantity || 0) > 0
}

function formatToman(n: number | undefined): string {
  if (typeof n !== "number" || !Number.isFinite(n)) return ""
  return toPersianDigits(Math.round(n).toLocaleString("en-US"))
}

function StarRating({ rating, count }: { rating: number; count: number }) {
  return (
    <div className="flex items-center justify-center gap-0.5">
      {[1, 2, 3, 4, 5].map((s) => (
        <Star
          key={s}
          size={11}
          className={
            s <= Math.floor(rating)
              ? "text-[#f47b20] fill-[#f47b20]"
              : s <= rating
                ? "text-[#f47b20] fill-[#f47b20] opacity-50"
                : "text-gray-200 fill-gray-200"
          }
        />
      ))}
      {count > 0 && <span className="text-[10px] text-gray-400">({count})</span>}
    </div>
  )
}

function CardPrice({ product }: { product: HttpTypes.StoreProduct }) {
  const calc = (product.variants?.[0] as any)?.calculated_price
  const amount = calc?.calculated_amount as number | undefined
  const originalAmount = calc?.original_amount as number | undefined
  return (
    <div className="h-7 mb-3 mt-auto flex items-center justify-center gap-2">
      {amount !== undefined ? (
        <>
          <span className="text-base font-extrabold text-[#f47b20]">
            {formatToman(amount)}
            <span className="text-[10px] font-normal text-gray-500 mr-1">تومان</span>
          </span>
          {originalAmount !== undefined && originalAmount > amount && (
            <span className="text-xs text-gray-400 line-through">{formatToman(originalAmount)}</span>
          )}
        </>
      ) : (
        <span className="text-xs text-gray-400">ناموجود</span>
      )}
    </div>
  )
}

function FavoriteButton({
  productId,
  initial,
}: {
  productId: string
  initial: boolean
}) {
  const [active, setActive] = useState(initial)
  const [busy, setBusy] = useState(false)
  const toggle = async () => {
    if (busy) return
    setBusy(true)
    try {
      const method = active ? "DELETE" : "POST"
      const res = await fetch(`/store/customers/me/favorites/${productId}`, {
        method,
        headers: { "Content-Type": "application/json" },
      })
      if (res.ok) setActive(!active)
    } finally {
      setBusy(false)
    }
  }
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        void toggle()
      }}
      aria-label={active ? "حذف از علاقه‌مندی" : "افزودن به علاقه‌مندی"}
      className={`absolute top-3 left-3 z-10 grid h-8 w-8 place-items-center rounded-full bg-white/80 shadow backdrop-blur-sm transition-colors hover:bg-rose-50 ${
        active ? "text-red-500" : "text-gray-300 hover:text-red-500"
      }`}
    >
      <Heart size={16} fill={active ? "currentColor" : "none"} />
    </button>
  )
}

function AddToCartButton({ product, showToasts }: { product: HttpTypes.StoreProduct; showToasts: boolean }) {
  const [status, setStatus] = useState<"idle" | "adding" | "success">("idle")
  const timeRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [countryCode, setCountryCode] = useState("")
  const { toast } = useToast()

  useEffect(() => {
    const p = window.location.pathname.match(/^\/([a-z]{2})\//)
    setCountryCode(p?.[1] || "ir")
    return () => {
      if (timeRef.current) clearTimeout(timeRef.current)
    }
  }, [])

  const single = product.variants?.length === 1 ? product.variants[0] : null
  const inStock = single ? variantInStock(single) : true
  const needsOptions = product.variants ? product.variants.length > 1 : false

  const click = async (btn: HTMLButtonElement | null) => {
    if (status !== "idle" || !single) return
    setStatus("adding")
    try {
      const res = await addToCart({
        variantId: single.id,
        quantity: 1,
        countryCode,
        productVariants: product.variants as { id: string; product_id?: string }[],
      })
      if (!res.ok) {
        setStatus("idle")
        if (showToasts) {
          toast({ variant: "error", title: "خطا", body: res.message })
        }
        return
      }
      window.dispatchEvent(new CustomEvent("cart-updated"))
      setStatus("success")
      // HEADER-UI-3 — decorative fly-to-cart (never blocks the mutation above)
      const flyThumb = (product.thumbnail || product.images?.[0]?.url || "")
      if (btn) flyToCart(btn, flyThumb.startsWith("/") ? `${getPublicBackendUrl()}${flyThumb}` : flyThumb)
      if (timeRef.current) clearTimeout(timeRef.current)
      timeRef.current = setTimeout(() => setStatus("idle"), 900)
      if (showToasts) {
        toast({
          variant: "success",
          title: "به سبد خرید اضافه شد",
          body: product.title,
          action: { label: "مشاهده سبد", href: "/cart" },
        })
      }
    } catch {
      setStatus("idle")
      if (showToasts) {
        toast({ variant: "error", title: "خطا", body: "افزودن محصول به سبد خرید ناموفق بود. دوباره تلاش کنید." })
      }
    }
  }

  const label = needsOptions
    ? "انتخاب گزینه‌ها"
    : status === "success"
      ? "✓ اضافه شد"
      : status === "adding"
        ? "..."
        : !inStock
          ? "ناموجود"
          : "افزودن به سبد"

  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        void click(e.currentTarget as HTMLButtonElement)
      }}
      disabled={!inStock || needsOptions || status !== "idle"}
      className="w-full flex items-center justify-center gap-2 bg-[#1a2744] text-white font-bold py-2.5 rounded-xl hover:bg-[#f47b20] transition-all duration-300 active:scale-[0.98] disabled:opacity-50"
      aria-label={`افزودن به سبد ${product.title}`}
    >
      <ShoppingCart size={15} />
      {label}
    </button>
  )
}

export function ProductSliderCard({
  product,
  favorited,
  showToasts = false,
  discountPercent,
  inStock,
  wishlistSlot,
  addToCartSlot,
  promoBadge,
  stockStatus,
  className,
  priority = false,
}: {
  product: HttpTypes.StoreProduct
  favorited: boolean
  showToasts?: boolean
  discountPercent?: number
  inStock?: boolean
  wishlistSlot?: ReactNode
  addToCartSlot?: ReactNode
  promoBadge?: ReactNode
  stockStatus?: ReactNode
  className?: string
  /** G54-B — true only for the FIRST card of a homepage slider (eager + high). */
  priority?: boolean
}) {
  const meta = (product.metadata || {}) as Record<string, unknown>
  const ratingRaw = Number(meta.rating)
  const rating = Number.isFinite(ratingRaw) ? Math.max(0, Math.min(5, ratingRaw)) : 0
  const countRaw = Number(meta.review_count)
  const reviewCount = Number.isFinite(countRaw) ? Math.round(countRaw) : 0
  const model = typeof meta.model === "string" ? meta.model : product.handle || ""
  const rawImage = product.thumbnail || product.images?.[0]?.url || ""
  const image = rawImage.startsWith("/") ? `${getPublicBackendUrl()}${rawImage}` : rawImage
  const href = `/products/${product.handle}`

  return (
    <div
      className={clsx(
        "group relative flex flex-col h-full p-3 bg-white rounded-2xl ring-1 ring-inset ring-gray-100 transition-all duration-300 hover:shadow-xl hover:ring-[#f47b20]/30 hover:-translate-y-1 focus-within:ring-2 focus-within:ring-inset focus-within:ring-[#f47b20] outline-none",
        className
      )}
      dir="rtl"
    >
      {wishlistSlot ?? <FavoriteButton productId={product.id} initial={favorited} />}
      {/* Discount badge — AO parity */}
      {typeof discountPercent === "number" && discountPercent > 0 && (
        <span className="absolute top-3 right-3 z-10 bg-gradient-to-br from-[#f47b20] to-[#d96812] text-white text-xs font-bold rounded-lg px-2.5 py-1.5 flex flex-col items-center leading-tight shadow-lg">
          {toPersianDigits(discountPercent)}٪
        </span>
      )}
      {/* OOS badge — AO parity */}
      {inStock === false && (
        <span className="absolute top-3 left-12 z-10 bg-gray-500 text-white text-[10px] font-bold rounded-lg px-2 py-1">
          ناموجود
        </span>
      )}
      <Link href={href} className="relative block h-[160px] w-full overflow-hidden rounded-xl bg-gray-50">
        {image ? (
          <Image
            src={image}
            alt={product.title}
            fill
            priority={priority}
            // G54-B — with next.config `images.unoptimized: true` the `priority`
            // prop alone does not forward `loading`/`fetchpriority` to the <img>;
            // pass them explicitly so the first card of each homepage slider is
            // genuinely eager + high priority (others stay lazy).
            loading={priority ? "eager" : undefined}
            fetchPriority={priority ? "high" : undefined}
            className="object-contain transition-transform duration-500 group-hover:scale-110"
            sizes="220px"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-gray-300">بدون تصویر</div>
        )}
      </Link>
      {promoBadge}
      {/* Title — fixed 2-line block, clamped (identical height always). */}
      <Link
        href={href}
        className="mt-3 block h-10 text-center text-sm font-medium text-[#1a2744] leading-5 line-clamp-2 hover:text-[#f47b20]"
      >
        {product.title}
      </Link>
      {/* Model (or empty placeholder) — reserved fixed height. */}
      <div className="mb-1.5 flex h-5 items-center justify-center">
        {model && <span className="text-[11px] text-gray-400">{model}</span>}
      </div>
      {/* Rating row — reserved fixed height. */}
      <div className="mb-2 flex h-5 items-center justify-center">
        {reviewCount > 0 ? (
          <StarRating rating={rating} count={reviewCount} />
        ) : (
          <span className="text-[10px] text-gray-400">بدون نظر</span>
        )}
      </div>
      {stockStatus}
      <CardPrice product={product} />
      {addToCartSlot ?? <AddToCartButton product={product} showToasts={showToasts} />}
    </div>
  )
}
