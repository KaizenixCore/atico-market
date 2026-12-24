"use client"

import Image from "next/image"
import { ShoppingCart, Star, ChevronLeft, ChevronRight, Sparkles, Loader2 } from "lucide-react"
import { toPersianDigits } from "@lib/util/fa-num"
import { useCallback, useEffect, useRef, useState } from "react"
import type { ReferenceRelatedProduct } from "@modules/products/data/pdp-reference-fixture"
import { Button } from "@modules/common/components/ui"

type RelatedCarouselProps = {
  products: ReferenceRelatedProduct[]
}

const AUTOPLAY_INTERVAL = 4000
const AUTOPLAY_RESUME_DELAY = 3000

/** Format price to Persian digits with thousands separator */
function formatFaPrice(n: number): string {
  return toPersianDigits(n.toLocaleString("en-US"))
}

export default function RelatedCarousel({ products }: RelatedCarouselProps) {
  const trackRef = useRef<HTMLDivElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const autoplayTimerRef = useRef<NodeJS.Timeout | null>(null)
  const resumeTimerRef = useRef<NodeJS.Timeout | null>(null)
  const [canScrollRight, setCanScrollRight] = useState(true)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [isHovering, setIsHovering] = useState(false)
  const [addingIds, setAddingIds] = useState<Set<string>>(new Set())

  /** Determine scroll amount: one card width + gap */
  const getStep = useCallback(() => {
    const track = trackRef.current
    if (!track) return 280
    const firstCard = track.querySelector("[data-card]") as HTMLElement | null
    if (firstCard) {
      const style = window.getComputedStyle(track)
      const gap = parseFloat(style.columnGap || style.gap || "12") || 12
      return firstCard.offsetWidth + gap
    }
    return track.offsetWidth * 0.8
  }, [])

  /** Update arrow availability based on current scroll position */
  const updateArrows = useCallback(() => {
    const track = trackRef.current
    if (!track) return
    const { scrollLeft, scrollWidth, clientWidth } = track
    const maxScroll = scrollWidth - clientWidth
    const pos = Math.abs(scrollLeft)
    // In RTL at scrollLeft=0 (start): canScrollLeft=false (no prev), canScrollRight=true (next exists)
    setCanScrollLeft(pos > 2)
    setCanScrollRight(pos < maxScroll - 2)
  }, [])

  /** Autoplay: scroll to next item, loop to start when at end */
  const autoplayNext = useCallback(() => {
    const track = trackRef.current
    if (!track) return
    const step = getStep()
    const atEnd = Math.abs(track.scrollLeft) + track.clientWidth >= track.scrollWidth - 2
    if (atEnd) {
      track.scrollTo({ left: 0, behavior: "smooth" })
    } else {
      track.scrollBy({ left: -step, behavior: "smooth" })
    }
  }, [getStep])

  /** Start autoplay interval */
  const startAutoplay = useCallback(() => {
    if (autoplayTimerRef.current) clearInterval(autoplayTimerRef.current)
    autoplayTimerRef.current = setInterval(autoplayNext, AUTOPLAY_INTERVAL)
  }, [autoplayNext])

  /** Stop autoplay */
  const stopAutoplay = useCallback(() => {
    if (autoplayTimerRef.current) {
      clearInterval(autoplayTimerRef.current)
      autoplayTimerRef.current = null
    }
  }, [])

  /** Pause autoplay on hover/touch */
  const handlePause = useCallback(() => {
    setIsHovering(true)
    stopAutoplay()
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current)
  }, [stopAutoplay])

  /** Resume autoplay after delay */
  const handleResume = useCallback(() => {
    setIsHovering(false)
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current)
    resumeTimerRef.current = setTimeout(() => {
      startAutoplay()
    }, AUTOPLAY_RESUME_DELAY)
  }, [startAutoplay])

  useEffect(() => {
    updateArrows()
    startAutoplay()
    const track = trackRef.current
    if (!track) return
    track.addEventListener("scroll", updateArrows, { passive: true })
    window.addEventListener("resize", updateArrows)
    return () => {
      stopAutoplay()
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current)
      track.removeEventListener("scroll", updateArrows)
      window.removeEventListener("resize", updateArrows)
    }
  }, [updateArrows, startAutoplay, stopAutoplay])

  /** Scroll horizontally — RTL-aware, with loop */
  const scrollByDir = (direction: "next" | "prev") => {
    const track = trackRef.current
    if (!track) return
    const step = getStep()
    if (direction === "next") {
      const atEnd = Math.abs(track.scrollLeft) + track.clientWidth >= track.scrollWidth - 2
      if (atEnd) {
        track.scrollTo({ left: 0, behavior: "smooth" })
      } else {
        track.scrollBy({ left: -step, behavior: "smooth" })
      }
    } else {
      track.scrollBy({ left: step, behavior: "smooth" })
    }
    // Pause autoplay briefly on manual interaction
    handlePause()
    setTimeout(handleResume, 100)
  }

  const handleQuickAdd = async (id: string) => {
    setAddingIds((prev) => {
      const next = new Set(prev)
      next.add(id)
      return next
    })
    window.dispatchEvent(new CustomEvent("cart-updated"))
    await new Promise((r) => setTimeout(r, 700))
    setAddingIds((prev) => {
      const next = new Set(prev)
      next.delete(id)
      return next
    })
  }

  if (!products.length) return null

  return (
    <div
      dir="rtl"
      className="relative"
      onMouseEnter={handlePause}
      onMouseLeave={handleResume}
      onTouchStart={handlePause}
      onTouchEnd={handleResume}
    >
      {/* Section header */}
      <div className="mb-4 flex items-center justify-between md:mb-5">
        <div className="flex items-center gap-2">
          <span className="h-5 w-1 rounded-full bg-gradient-to-b from-[#f47b20] to-[#e06b15]" />
          <h2 className="text-base font-extrabold text-[#1a2744] md:text-lg">محصولات پیشنهادی</h2>
        </div>
        <p className="hidden text-xs font-bold text-slate-400 sm:block">
          شاید این محصولات را هم بپسندید
        </p>
      </div>

      {/* Track + arrows */}
      <div className="relative" ref={containerRef}>
        {/* Right arrow (in RTL = previous items) */}
        <button
          type="button"
          onClick={() => scrollByDir("prev")}
          disabled={!canScrollLeft}
          aria-label="محصولات قبلی"
          className={[
            "absolute right-[-14px] top-1/2 z-20 hidden h-9 w-9 -translate-y-1/2 place-items-center rounded-full border border-slate-200 bg-white shadow-md transition",
            "hover:border-[#f47b20] hover:bg-orange-50 hover:text-[#f47b20]",
            "disabled:cursor-not-allowed disabled:opacity-0",
            "md:grid",
          ].join(" ")}
        >
          <ChevronRight className="h-4 w-4" />
        </button>

        {/* Scrollable track */}
        <div
          ref={trackRef}
          className="flex snap-x snap-mandatory gap-2.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden scroll-smooth md:gap-3"
        >
          {products.map((p, idx) => {
            const isAdding = addingIds.has(p.id)
            const hasHighDiscount = !!(
              p.discountPercent && p.discountPercent >= 15
            )
            const isOutOfStock = (p as any).inStock === false

            return (
              <div
                key={p.id}
                data-card
                className="group flex w-[165px] shrink-0 snap-start flex-col overflow-hidden rounded-xl border border-slate-200/70 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-all duration-300 hover:-translate-y-1 hover:border-[#f47b20]/30 hover:shadow-[0_8px_25px_rgba(15,23,42,0.10)] sm:w-[200px] lg:w-[calc((100%-48px)/5)]"
                style={{ animation: `staggerIn 0.5s ease both ${0.05 + idx * 0.04}s` }}
              >
                {/* Image */}
                <div className="relative aspect-square overflow-hidden bg-gradient-to-br from-slate-50 to-white">
                  <Image
                    src={p.image}
                    alt={p.title}
                    fill
                    className="object-contain p-3 transition-transform duration-300 group-hover:scale-105"
                    sizes="(max-width: 640px) 180px, 220px"
                    quality={70}
                  />

                  {/* Badges — unified rule: discount top-right, amazing bottom-right */}
                  {p.discountPercent && (
                    <span className="absolute right-2 top-2 z-10 rounded-md bg-rose-500 px-1.5 py-0.5 text-[9px] font-bold text-white shadow-sm shadow-rose-500/20">
                      {toPersianDigits(p.discountPercent)}٪
                    </span>
                  )}
                  {hasHighDiscount && (
                    <span className="absolute bottom-2 right-2 z-10 flex items-center gap-0.5 rounded-md bg-gradient-to-l from-orange-500 to-rose-500 px-1.5 py-0.5 text-[8px] font-bold text-white shadow-sm">
                      <Sparkles className="h-2.5 w-2.5" />
                      پیشنهاد شگفت‌انگیز
                    </span>
                  )}

                  {/* Out of stock overlay */}
                  {isOutOfStock && (
                    <div className="absolute inset-0 flex items-center justify-center bg-white/60 backdrop-blur-[1px]">
                      <span className="rounded-lg bg-slate-800/80 px-2.5 py-1 text-[10px] font-bold text-white">
                        ناموجود
                      </span>
                    </div>
                  )}

                  {/* Quick add button on image */}
                  <button
                    type="button"
                    onClick={() => handleQuickAdd(p.id)}
                    disabled={isAdding || isOutOfStock}
                    aria-label={`افزودن ${p.title} به سبد`}
                    className={[
                      "absolute left-2 top-2 grid h-8 w-8 place-items-center rounded-lg text-white shadow-md transition-all duration-200 hover:scale-110",
                      isAdding
                        ? "bg-emerald-500"
                        : isOutOfStock
                        ? "bg-slate-300 cursor-not-allowed"
                        : "bg-gradient-to-br from-[#f47b20] to-[#e06b15] hover:shadow-lg hover:shadow-orange-500/30",
                    ].join(" ")}
                  >
                    {isAdding ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ShoppingCart className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>

                {/* Info */}
                <div className="flex flex-1 flex-col p-2.5">
                  <h3 className="line-clamp-2 min-h-[32px] text-[11px] font-bold leading-5 text-slate-800 transition group-hover:text-[#f47b20] sm:text-xs">
                    {p.title}
                  </h3>
                  <p className="mt-0.5 text-[9px] text-slate-400 sm:text-[10px]" dir="ltr">
                    {p.model}
                  </p>

                  {/* Rating */}
                  <div className="mt-1.5 flex items-center gap-1">
                    <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                    <span className="text-[11px] font-bold text-slate-600">
                      {toPersianDigits(p.rating)}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      ({toPersianDigits(p.reviewCount)})
                    </span>
                  </div>

                  {/* Stock status */}
                  <div className="mt-1">
                    {isOutOfStock ? (
                      <span className="text-[10px] font-medium text-slate-400">ناموجود</span>
                    ) : (p as any).stockCount !== undefined && (p as any).stockCount <= 5 ? (
                      <span className="text-[10px] font-medium text-amber-600">تعداد محدود</span>
                    ) : (
                      <span className="text-[10px] font-medium text-emerald-600">موجود در انبار</span>
                    )}
                  </div>

                  {/* Price */}
                  <div className="mt-auto pt-2">
                    {p.originalPrice && (
                      <span className="block text-[10px] text-slate-400 line-through sm:text-[11px]">
                        {formatFaPrice(p.originalPrice)}
                      </span>
                    )}
                    <div className="flex items-baseline gap-1">
                      <p className="text-[13px] font-extrabold text-[#1a2744] sm:text-sm">
                        {formatFaPrice(p.price)}
                      </p>
                      <span className="text-[10px] font-medium text-slate-400 sm:text-[11px]">
                        تومان
                      </span>
                    </div>
                  </div>

                  {/* Add to Cart CTA button — full width */}
                  <button
                    type="button"
                    onClick={() => handleQuickAdd(p.id)}
                    disabled={isAdding || isOutOfStock}
                    className={[
                      "mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-[11px] font-bold transition-all duration-200 active:scale-95",
                      isAdding
                        ? "bg-emerald-500 text-white cursor-wait"
                        : isOutOfStock
                        ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                        : "bg-slate-900 text-white hover:bg-slate-800",
                    ].join(" ")}
                  >
                    {isAdding ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        در حال افزودن...
                      </>
                    ) : isOutOfStock ? (
                      "ناموجود"
                    ) : (
                      <>
                        <ShoppingCart className="h-3.5 w-3.5" />
                        افزودن به سبد خرید
                      </>
                    )}
                  </button>
                </div>
              </div>
            )
          })}
        </div>

        {/* Left arrow (in RTL = next items) */}
        <button
          type="button"
          onClick={() => scrollByDir("next")}
          disabled={!canScrollRight}
          aria-label="محصولات بعدی"
          className={[
            "absolute left-[-14px] top-1/2 z-20 hidden h-9 w-9 -translate-y-1/2 place-items-center rounded-full border border-slate-200 bg-white shadow-md transition",
            "hover:border-[#f47b20] hover:bg-orange-50 hover:text-[#f47b20]",
            "disabled:cursor-not-allowed disabled:opacity-0",
            "md:grid",
          ].join(" ")}
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}