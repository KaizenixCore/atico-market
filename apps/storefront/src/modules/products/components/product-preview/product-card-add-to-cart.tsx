"use client"

import { useEffect, useRef, useState } from "react"
import { useParams } from "next/navigation"
import { addToCart } from "@lib/data/cart"
import type { HttpTypes } from "@medusajs/types"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import { useToast } from "@modules/common/components/toast"

/** منطق موجودی هر variant — همان منطق PDP پروژه (manage_inventory/backorder/quantity) */
const variantInStock = (v: HttpTypes.StoreProductVariant) => {
  if (!v.manage_inventory) return true
  if (v.allow_backorder) return true
  return (v.inventory_quantity || 0) > 0
}

const CartIcon = ({ className = "h-4 w-4" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="9" cy="21" r="1" />
    <circle cx="20" cy="21" r="1" />
    <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
  </svg>
)

/**
 * CTA افزودن به سبد روی کارت محصول (B) — خارج از هر <a>، بدون nesting نامعتبر.
 * - تک‌variant قابل خرید → اضافه‌کردن مستقیم (quantity=1)
 * - چند variant → «انتخاب گزینه‌ها» و رفتن به PDP (هرگز variant اول کورکورانه)
 * - ناموجود → disabled + «ناموجود»، بدون درخواست
 * state هر کارت مستقل: idle → loading → success(~۱.۴s) → idle ؛ خطا → toast فارسی
 * شمارندهٔ سبد با رویداد موجود «cart-updated» به‌روز می‌شود (بدون reload).
 */
export default function ProductCardAddToCart({
  product,
}: {
  product: HttpTypes.StoreProduct
}) {
  const { countryCode } = useParams<{ countryCode?: string }>()
  const variants = product.variants || []
  const [status, setStatus] = useState<"idle" | "adding" | "success">("idle")
  const { toast } = useToast()
  const busyRef = useRef(false)
  const successTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (successTimer.current) clearTimeout(successTimer.current)
    },
    []
  )

  const single = variants.length === 1 ? variants[0] : null
  const multi = variants.length > 1
  const singlePriced = single !== null && !!single.calculated_price
  const singleOutOfStockSingle = single !== null && !variantInStock(single)
  const noVariants = variants.length === 0
  const needsOptions = multi || (single !== null && !singlePriced)

  // چند-variant یا تک‌variant بدون قیمت → CTA امن «انتخاب گزینه‌ها/مشاهده محصول» → PDP
  if (needsOptions) {
    return (
      <LocalizedClientLink
        href={`/products/${product.handle}`}
        data-testid="choose-options-btn"
        className="inline-flex min-h-9 min-w-0 items-center justify-center gap-1.5 rounded-full bg-orange-50 px-3 py-1.5 text-[11px] font-bold text-orange-600 transition-colors duration-200 hover:bg-orange-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500"
      >
        <CartIcon />
        {multi ? "انتخاب گزینه‌ها" : "مشاهده محصول"}
      </LocalizedClientLink>
    )
  }

  const unavailable = noVariants || singleOutOfStockSingle

  const handleAddToCart = async (e: React.MouseEvent<HTMLButtonElement>) => {
    // دفاع — ولی اصلِ درست، ساختار DOM سالم (دکمه خارج از Link) است
    e.preventDefault()
    e.stopPropagation()
    if (busyRef.current || !single) return
    busyRef.current = true
    setStatus("adding")
    try {
      const res = await addToCart({
        variantId: single.id,
        quantity: 1,
        countryCode: countryCode || "",
        productVariants: variants as { id: string; product_id?: string }[],
      })
      if (!res.ok) {
        setStatus("idle")
        toast({
          variant: "error",
          title: "خطا",
          body: res.message,
        })
        return
      }
      window.dispatchEvent(new CustomEvent("cart-updated"))
      setStatus("success")
      if (successTimer.current) clearTimeout(successTimer.current)
      successTimer.current = setTimeout(() => setStatus("idle"), 800)
      toast({
        variant: "success",
        title: "به سبد خرید اضافه شد",
        body: product.title,
        action: {
          label: "مشاهده سبد",
          href: "/cart",
        },
      })
    } catch {
      setStatus("idle")
      toast({
        variant: "error",
        title: "خطا",
        body: "افزودن محصول به سبد خرید ناموفق بود. دوباره تلاش کنید.",
      })
    } finally {
      busyRef.current = false
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={handleAddToCart}
        disabled={status !== "idle" || unavailable}
        aria-label={unavailable ? "ناموجود" : "افزودن به سبد"}
        aria-disabled={unavailable}
        title={unavailable ? "ناموجود" : undefined}
        data-testid="add-to-cart-btn"
        className={
          "inline-flex min-h-9 min-w-[104px] items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold text-white shadow-md transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500 " +
          (unavailable
            ? "cursor-not-allowed bg-slate-300 shadow-none"
            : status === "success"
              ? "bg-emerald-500"
              : status === "adding"
                ? "bg-orange-400"
                : "bg-orange-500 hover:bg-orange-600")
        }
      >
        {status === "adding" ? (
          <>
            <span className="h-3 w-3 shrink-0 animate-spin rounded-full border-2 border-white/40 border-t-white" />
            در حال افزودن...
          </>
        ) : status === "success" ? (
          <>✓ به سبد اضافه شد</>
        ) : unavailable ? (
          "ناموجود"
        ) : (
          <>
            <CartIcon />
            افزودن به سبد
          </>
        )}
      </button>
    </>
  )
}