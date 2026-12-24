"use client"

import { useEffect, useMemo, useRef, useState, useCallback } from "react"
import Link from "next/link"
import { Sparkles, ChevronLeft, ChevronRight, Loader2 } from "lucide-react"
import { Swiper, SwiperSlide } from "swiper/react"
import { Keyboard, Autoplay } from "swiper/modules"
import "swiper/css"
import type { HttpTypes } from "@medusajs/types"
import type { CmsBestSellersSettings } from "@lib/data/content"
import { ProductSliderCard } from "./product-slider-card"
import { PromoBadge, computeCardBadgeInfo, renderStockStatus } from "@lib/util/card-badges"

/**
 * BS11 — Best Sellers carousel (client). ONE rendering path shared by AUTO
 * and MANUAL modes (the server hands the same shape: allProducts + ordered
 * tabs). RTL is configured on the Swiper itself (dir attr + forced language
 * direction), with loop + autoplay (pauseOnMouseEnter, disableOnInteraction),
 * symmetric edge arrows that never disable in loop mode, and equal-height
 * cards (title/model/rating rows reserve fixed heights; the add-to-cart
 * button is pinned to the bottom). Tab switches swap the product set under
 * the SAME Swiper instance and reset autoplay cleanly.
 */

const NAV_BTN =
  "hidden lg:flex absolute top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white border border-gray-200 items-center justify-center shadow-md transition-colors hover:border-[#f47b20] hover:text-[#f47b20]"

type Props = {
  settings: CmsBestSellersSettings
  allProducts: HttpTypes.StoreProduct[]
  /** Ordered tab list («همه» first is handled below). */
  tabs: { id: string; name: string; products: HttpTypes.StoreProduct[] }[]
  favorites: string[]
}

export default function BestSellersCarousel(props: Props) {
  const { settings, allProducts, tabs, favorites } = props
  const [activeTab, setActiveTab] = useState("all")
  const [products, setProducts] = useState(allProducts)
  const [loading, setLoading] = useState(false)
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

  // Tab switch swaps the product set under the SAME Swiper instance (no remount
  // of the carousel — the instance stays mounted, a spinner overlays it) and
  // resets the autoplay timer cleanly: stop → slideTo(0) → update → start.
  const switchTab = useCallback(
    (id: string) => {
      setActiveTab(id)
      setLoading(true)
      const next = id === "all" ? allProducts : tabs.find((t) => t.id === id)?.products || []
      setProducts(next)
      window.setTimeout(() => {
        const s = swiperRef.current
        const spv = window.innerWidth >= 1024 ? 5 : window.innerWidth >= 640 ? 3 : 2
        s?.autoplay?.stop?.()
        s?.slideTo(0, 0)
        s?.update()
        if (autoplayOn && next.length > spv) s?.autoplay?.start?.()
        setLoading(false)
      }, 0)
    },
    [allProducts, tabs, autoplayOn]
  )

  const favSet = useMemo(() => new Set(favorites), [favorites])

  return (
    <section className="bg-white rounded-xl shadow-sm mx-auto content-container my-3 overflow-hidden" dir="rtl">
      {/* Header — sparkle + title (right), مشاهده همه + chevron (left) */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-gray-50">
        <div className="flex items-center gap-2">
          <Sparkles size={18} className="text-[#f47b20]" />
          <h2 className="text-lg font-bold text-[#1a2744]">{settings.title || "پرفروش‌ترین‌های آتیکو"}</h2>
        </div>
        <Link
          href={settings.cta_href || "/store?sortBy=best_sellers"}
          className="text-[#f47b20] text-sm font-medium hover:underline flex items-center gap-1"
        >
          {settings.cta_label || "مشاهده همه"}
          <ChevronLeft size={16} />
        </Link>
      </div>

      {/* Tabs — «همه» pill always first + the data-derived (auto) / admin (manual) tabs */}
      <div className="flex flex-wrap items-center gap-2 px-6 pt-4">
        {[{ id: "all", name: "همه" }, ...tabs.map((t) => ({ id: t.id, name: t.name }))].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => switchTab(tab.id)}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-colors ${
              activeTab === tab.id ? "bg-[#f47b20] text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
            }`}
          >
            {tab.name}
          </button>
        ))}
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
                      promoBadge={<PromoBadge label="پرفروش‌ترین‌های آتیکو" />}
                    />
                  </SwiperSlide>
                )
              })}
            </Swiper>

            {loading && (
              <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-white/60">
                <Loader2 className="h-6 w-6 animate-spin text-[#f47b20]" />
              </div>
            )}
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