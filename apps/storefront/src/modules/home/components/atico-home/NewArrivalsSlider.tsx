"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { Sparkles, ChevronLeft, ChevronRight } from "lucide-react"
import { Swiper, SwiperSlide } from "swiper/react"
import { Keyboard, Autoplay } from "swiper/modules"
import "swiper/css"
import type { HttpTypes } from "@medusajs/types"
import { ProductSliderCard } from "./product-slider-card"
import { PromoBadge, computeCardBadgeInfo, renderStockStatus } from "@lib/util/card-badges"

/**
 * CM3-4f — Atico's New Arrivals carousel (client).
 *
 * CM3-4f parity contract: this component is a DELIBERATE mirror of the
 * BestSellers carousel (best-sellers-carousel.tsx) — the SAME proven Swiper
 * mechanism, the SAME RTL handling, the SAME breakpoints, the SAME arrow
 * buttons, the SAME card equal-height structure. Differences are ONLY the
 * things New Arrivals genuinely does not have: category tabs, per-tab
 * switching, favourites (wishlist) and a functional add-to-cart (ATC wiring is
 * out of scope for F4 — the button keeps the identical visual classes and is
 * intentionally non-wired, unchanged from the approved CM3-4e).
 *
 * Because it uses Swiper (already a declared dependency, same as BestSellers),
 * there is NO native scroll track → no visible scrollbar (BUG 1), arrows drive
 * Swiper's RTL-correct slideNext/slidePrev (BUG 2), and the card image uses
 * the SAME `thumbnail || images[0].url` accessor + «بدون تصویر» placeholder as
 * the working BestSellers ProductCard (BUG 3 — never an empty grey box).
 */

const NAV_BTN =
  "hidden lg:flex absolute top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white border border-gray-200 items-center justify-center shadow-md transition-colors hover:border-[#f47b20] hover:text-[#f47b20]"

type Props = {
  title: string
  ctaLabel: string
  ctaHref: string
  products: HttpTypes.StoreProduct[]
  favorites: string[]
}

/** Real price (calculated_amount, region-context) → Persian digits + thousand separators. */
export default function NewArrivalsSlider(props: Props) {
  const { title, ctaLabel, ctaHref, products, favorites } = props
  const favSet = new Set(favorites)
  const swiperRef = useRef<any>(null)

  // prefers-reduced-motion → no autoplay (loop + keyboard/swipe still work).
  const [autoplayOn, setAutoplayOn] = useState(true)
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)")
    setAutoplayOn(!mq.matches)
    const onChange = (e: MediaQueryListEvent) => setAutoplayOn(!e.matches)
    mq.addEventListener("change", onChange)
    return () => mq.removeEventListener("change", onChange)
  }, [])

  // Effective slides-per-view for the current breakpoint (mirrors the Swiper
  // breakpoints), so loop+autoplay engage whenever the pool exceeds what's
  // visible — even small pools create infinite motion on mobile (2 per view).
  const effSlidesPerView = typeof window === "undefined"
    ? 5
    : window.innerWidth >= 1024 ? 5 : window.innerWidth >= 640 ? 3 : 2
  const autoplay =
    autoplayOn && products.length > effSlidesPerView
      ? { delay: 3200, disableOnInteraction: false, pauseOnMouseEnter: true }
      : false
  // Loop only when there are more slides than the visible count at this
  // breakpoint (Swiper disables loop when everything is already on screen).
  const loop = products.length > effSlidesPerView

  return (
    <section className="bg-white rounded-xl shadow-sm mx-auto content-container my-3 overflow-hidden" dir="rtl">
      {/* Header — sparkle + title (right), مشاهده همه + chevron (left) */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-gray-50">
        <div className="flex items-center gap-2">
          <Sparkles size={18} className="text-[#f47b20]" />
          <h2 className="text-lg font-bold text-[#1a2744]">{title}</h2>
        </div>
        <Link
          href={ctaHref}
          className="text-[#f47b20] text-sm font-medium hover:underline flex items-center gap-1"
        >
          {ctaLabel}
          <ChevronLeft size={16} />
        </Link>
      </div>

      {/* Carousel row — symmetric edge arrows in the RTL gutters (loop → never disabled) */}
      <div className="relative lg:px-12 px-1 py-4">
        {/* RTL: forward = leftward → «بعدی» on the LEFT edge, «قبلی» on the RIGHT */}
        <button
          type="button"
          onClick={() => swiperRef.current?.slideNext()}
          className={`${NAV_BTN} left-0 lg:left-2`}
          aria-label="بعدی"
        >
          <ChevronLeft size={18} />
        </button>

        {products.length === 0 ? (
          <div className="flex h-[280px] items-center justify-center">
            <span className="text-sm text-gray-400">محصولی برای نمایش نیست.</span>
          </div>
        ) : (
          <div className="relative">
            <Swiper
              dir="rtl"
              modules={[Keyboard, Autoplay]}
              onSwiper={(s) => {
                // Re-key the instance's RTL state explicitly so the track origin
                // recalcs from the rtl translate (no-op when already rtl).
                s.changeLanguageDirection?.("rtl")
                swiperRef.current = s
              }}
              spaceBetween={12}
              slidesPerView={5}
              loop={loop}
              autoplay={autoplay}
              keyboard={{ enabled: true }}
              breakpoints={{
                0: { slidesPerView: 2 },
                640: { slidesPerView: 3 },
                1024: { slidesPerView: 5 },
              }}
              className="atico-slider-viewport !overflow-hidden"
            >
              {products.map((p, idx) => {
                const badge = computeCardBadgeInfo(p)
                return (
                  <SwiperSlide key={p.id} className="!h-auto">
                    <ProductSliderCard
                      product={p}
                      favorited={favSet.has(p.id)}
                      showToasts
                      priority={idx === 0}
                      discountPercent={badge.discountPercent}
                      inStock={badge.inStock}
                      stockStatus={renderStockStatus(badge)}
                      promoBadge={<PromoBadge label="تازه‌های آتیکو" />}
                    />
                  </SwiperSlide>
                )
              })}
            </Swiper>
          </div>
        )}

        <button
          type="button"
          onClick={() => swiperRef.current?.slidePrev()}
          className={`${NAV_BTN} right-0 lg:right-2`}
          aria-label="قبلی"
        >
          <ChevronRight size={18} />
        </button>
      </div>
    </section>
  )
}
