"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import Image from "next/image"
import { useParams } from "next/navigation"
import { ShoppingCart, ChevronLeft, ChevronRight, Sparkles, Flame, Tv, Refrigerator, WashingMachine, CookingPot, Image as ImageIcon } from "lucide-react"
import WishlistButton from "@modules/products/components/product-preview/wishlist-button"
import { addToCart } from "@lib/data/cart"
import type { HttpTypes } from "@medusajs/types"
import { ProductSliderCard } from "./product-slider-card"
import { formatToman } from "@lib/util/format-toman"

const AUTOPLAY_INTERVAL = 5000

/**
 * ساختار ارائه‌ای کارت — همان شکل دادهٔ هاردکد 16640aa اما از دادهٔ زندهٔ کاتالوگ.
 * قیمت‌ها بر حسب تومان برای نمایش هستند (در AmazingOffers محاسبه می‌شوند).
 */
export interface OfferProduct {
  id: string
  handle: string
  title: string
  model: string
  image: string
  price: number
  originalPrice: number
  discount: number
  rating: number | null
  reviewCount: number | null
  inStock: boolean
  /** Real summed inventory quantity; null when unlimited OR undetermined. */
  stockCount: number | null
  /** true = any variant manage_inventory=false → «موجود» with no count. */
  stockUnlimited: boolean
  category: string
  variantId?: string
  productVariants?: { id: string; product_id?: string }[]
}

interface Props {
  title: string
  subtitle: string
  saleEndsAt: string
  products: OfferProduct[]
  /** Promo-panel content + CTA (admin-editable, Item 2/3). Falls back to title/subtitle/#1-offer. */
  panel?: {
    eyebrow: string
    heading1: string
    heading2: string
    subtitle: string
    image: string
    ctaLabel: string
    ctaHref: string
  }
}

const CATEGORIES_META = [
  { id: "kitchen", label: "لوازم آشپزخانه" },
  { id: "refrigerator", label: "یخچال و فریزر" },
  { id: "washing", label: "شست‌وشو" },
  { id: "tv", label: "تلویزیون" },
] as const

const fa = (n: string | number): string =>
  String(n).replace(/[0-9]/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[+d])

const formatPrice = (n: number): string => formatToman(n)

/** Neutral placeholder icon by product category (Item 1b — never an unrelated photo). */
function CategoryIcon({ category, size = 36 }: { category: string; size?: number }) {
  const cls = "text-slate-300"
  if (category === "tv") return <Tv size={size} className={cls} aria-hidden="true" />
  if (category === "refrigerator") return <Refrigerator size={size} className={cls} aria-hidden="true" />
  if (category === "washing") return <WashingMachine size={size} className={cls} aria-hidden="true" />
  if (category === "kitchen") return <CookingPot size={size} className={cls} aria-hidden="true" />
  return <ImageIcon size={size} className={cls} aria-hidden="true" />
}

// ============ کامپوننت کارت محصول ============
function OfferCard({ offer, onAddToCart }: { offer: OfferProduct; onAddToCart?: () => void }) {
  const clampedRating = Math.max(0, Math.min(5, offer.rating ?? 0))
  const fullStars = Math.round(clampedRating)
  const showRating = typeof offer.rating === "number" && offer.rating > 0

  return (
    <div
      className="group relative shrink-0 snap-start flex flex-col h-full p-3 bg-white rounded-2xl ring-1 ring-inset ring-gray-100 transition-all duration-300 hover:shadow-xl hover:ring-[#f47b20]/30 hover:-translate-y-1 focus-within:ring-2 focus-within:ring-inset focus-within:ring-[#f47b20] outline-none w-full small:w-[calc(50%-12px)] large:w-[calc((100%-64px)/5)]"
      dir="rtl"
    >
      {/* بج تخفیف - بالا سمت راست چون RTL */}
      {typeof offer.discount === "number" && offer.discount > 0 && (
        <span className="absolute top-3 right-3 z-10 bg-gradient-to-br from-[#f47b20] to-[#d96812] text-white text-xs font-bold rounded-lg px-2.5 py-1.5 flex flex-col items-center leading-tight shadow-lg">
          {fa(offer.discount)}٪
        </span>
      )}

      {/* بج ناموجود */}
      {!offer.inStock && (
        <span className="absolute top-3 left-12 z-10 bg-gray-500 text-white text-[10px] font-bold rounded-lg px-2 py-1">
          ناموجود
        </span>
      )}

      {/* دکمه دل‌نشین */}
      <WishlistButton />

      {/* تصویر محصول با لینک */}
      <Link
        href={`/products/${offer.handle}`}
        className="relative w-full h-40 mb-3 block overflow-hidden rounded-xl bg-gray-50"
      >
        {offer.image ? (
          <Image
            src={offer.image}
            alt={offer.title}
            fill
            className="object-contain transition-transform duration-500 group-hover:scale-110"
            unoptimized
          />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-slate-50 p-3">
            <CategoryIcon category={offer.category} />
            <span className="line-clamp-2 text-center text-[10px] font-medium leading-4 text-slate-400">
              {offer.title}
            </span>
          </div>
        )}
      </Link>

      {/* برچسب پیشنهاد شگفت‌انگیز */}
      <div className="text-center mb-2">
        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#f47b20] bg-[#f47b20]/10 px-2 py-0.5 rounded-full">
          <Flame size={10} aria-hidden="true" />
          پیشنهاد شگفت‌انگیز
        </span>
      </div>

      {/* عنوان - حداکثر دو خط */}
      <h3 className="text-center font-medium text-[#1a2744] text-sm mb-2 line-clamp-2 min-h-[2.5rem]">
        {offer.title}
      </h3>

      {/* مدل محصول */}
      <p className="text-center text-xs text-gray-500 mb-2">مدل: {offer.model || "نامشخص"}</p>

      {/* امتیاز ستاره‌ای */}
      {showRating && (
        <div className="flex items-center justify-center gap-1 mb-2">
          {[1, 2, 3, 4, 5].map((star) => (
            <span
              key={star}
              className={`text-xs ${star <= fullStars ? "text-[#f47b20]" : "text-gray-300"}`}
            >
              ★
            </span>
          ))}
          {typeof offer.reviewCount === "number" && offer.reviewCount > 0 && (
            <span className="text-[10px] text-gray-400 mr-1">({fa(offer.reviewCount)})</span>
          )}
        </div>
      )}

      {/* وضعیت موجودی — منبع: موجودی واقعی variantها (نه metadata ساختهشده) */}
      {(offer.stockUnlimited || offer.stockCount != null) && (
        <span
          className={`text-center text-xs font-medium mb-2 ${offer.inStock ? "text-green-600" : "text-orange-500"}`}
        >
          {offer.stockUnlimited
            ? "موجود"
            : offer.inStock
              ? `موجود در انبار (${fa(offer.stockCount ?? 0)} عدد)`
              : "ناموجود"}
        </span>
      )}

      {/* ردیف قیمت */}
      <div className="flex items-center justify-center gap-2 mb-3">
        <span className="text-base font-extrabold text-[#f47b20]">
          {formatPrice(offer.price)}
          <span className="text-[10px] font-normal text-gray-500 mr-1">تومان</span>
        </span>
        {offer.originalPrice > 0 && offer.originalPrice > offer.price && (
          <span className="text-xs text-gray-400 line-through">{formatPrice(offer.originalPrice)}</span>
        )}
      </div>

      {/* دکمه افزودن به سبد */}
      <button
        type="button"
        onClick={onAddToCart}
        disabled={!offer.inStock}
        className="mt-auto w-full flex items-center justify-center gap-2 bg-[#1a2744] text-white font-bold py-2.5 rounded-xl hover:bg-[#f47b20] transition-all duration-300 focus-visible:ring-2 focus-visible:ring-[#f47b20] focus-visible:ring-offset-2 outline-none disabled:bg-gray-300 disabled:cursor-not-allowed active:scale-[0.98]"
        aria-label={`افزودن به سبد خرید: ${offer.title}`}
      >
        <ShoppingCart size={16} />
        {offer.inStock ? "افزودن به سبد" : "ناموجود"}
      </button>
    </div>
  )
}

// ============ Skeleton لودینگ ============
function CardSkeleton() {
  return (
    <div className="shrink-0 w-full small:w-[calc(50%-6px)] min-[1100px]:w-[calc((100%-48px)/5)] large:w-[calc((100%-48px)/5)] p-2.5 bg-white rounded-2xl border border-gray-100 animate-pulse" dir="rtl">
      <div className="w-full h-36 mb-2 rounded-xl bg-gray-200" />
      <div className="mx-auto w-20 h-3 rounded-full bg-gray-200 mb-2" />
      <div className="mx-auto w-full h-4 rounded bg-gray-200 mb-2" />
      <div className="mx-auto w-16 h-3 rounded bg-gray-200 mb-2" />
      <div className="mx-auto w-24 h-4 rounded bg-gray-200 mb-2" />
      <div className="w-full h-8 rounded-xl bg-gray-200" />
    </div>
  )
}

// ============ کامپوننت اصلی ============
export function ProductOfferGrid({ title, subtitle, saleEndsAt, products, panel }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [page, setPage] = useState(0)
  const [perPage, setPerPage] = useState(1)
  const [isPaused, setIsPaused] = useState(false)
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false)
  const [activeCategory, setActiveCategory] = useState<string>("all")
  const [progress, setProgress] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const { countryCode } = useParams<{ countryCode?: string }>()

  // تب‌ها از دسته‌بندی واقعی محصولات حاضری در لیست ساخته می‌شوند (نه هاردکد)
  const categories = useMemo(() => {
    const present = new Set(products.map((o) => o.category))
    return [
      { id: "all", label: "همه" },
      ...CATEGORIES_META.filter((c) => present.has(c.id)).map((c) => ({ id: c.id, label: c.label })),
    ]
  }, [products])

  // عنوان دوبخشی مثل رفرنس: خط دوم نارنجی
  const titleTokens = title.split(" ")
  const line2 = titleTokens.length > 1 ? titleTokens[titleTokens.length - 1] : "شگفت‌انگیز"
  const line1 = titleTokens.length > 1 ? titleTokens.slice(0, -1).join(" ") : title

  // فیلتر محصولات بر اساس دسته‌بندی انتخاب‌شده
  const filteredOffers = useMemo(() => {
    if (activeCategory === "all") return products
    return products.filter((o) => o.category === activeCategory)
  }, [activeCategory, products])

  const total = filteredOffers.length

  // شبیه‌سازی لودینگ هنگام تغییر فیلتر
  useEffect(() => {
    setIsLoading(true)
    const t = setTimeout(() => setIsLoading(false), 300)
    return () => clearTimeout(t)
  }, [activeCategory])

  // بررسی prefers-reduced-motion
  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)")
    setPrefersReducedMotion(mediaQuery.matches)
    const handleChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches)
    mediaQuery.addEventListener("change", handleChange)
    return () => mediaQuery.removeEventListener("change", handleChange)
  }, [])

  // محاسبه تعداد کارت در هر صفحه بر اساس عرض واقعی container
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return

    const computePerPage = () => {
      const containerWidth = el.clientWidth
      const firstChild = el.children[0] as HTMLElement | undefined
      const cardWidth = firstChild ? firstChild.getBoundingClientRect().width + 12 : 280
      const computed = Math.max(1, Math.floor((containerWidth + 12) / cardWidth))
      setPerPage(computed)
    }

    computePerPage()

    const ro = new ResizeObserver(() => {
      computePerPage()
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // تعداد صفحات واقعی بر اساس perPage
  const totalPages = Math.max(1, Math.ceil(total / perPage))

  // ریست page و progress هنگام تغییر فیلتر
  useEffect(() => {
    setPage(0)
    setProgress(0)
    const el = scrollRef.current
    if (el) el.scrollTo({ left: 0, behavior: "auto" })
  }, [activeCategory])

  // اطمینان از معتبر بودن page
  useEffect(() => {
    if (page > totalPages - 1) {
      setPage(Math.max(0, totalPages - 1))
    }
  }, [page, totalPages])

  // رفتن به صفحه مورد نظر — فقط اسکرول داخل کاروسل، بدون جابجایی صفحه
  const goToPage = useCallback(
    (target: number) => {
      const safePage = ((target % totalPages) + totalPages) % totalPages
      setPage(safePage)
      setProgress(0)
      const el = scrollRef.current
      if (!el) return
      const startIndex = safePage * perPage
      const card = el.children[startIndex] as HTMLElement | undefined
      if (card) {
        const cardLeft = card.offsetLeft
        el.scrollTo({
          left: cardLeft,
          behavior: prefersReducedMotion ? "auto" : "smooth",
        })
      }
    },
    [perPage, totalPages, prefersReducedMotion]
  )

  const goToNext = useCallback(() => goToPage(page + 1), [goToPage, page])
  const goToPrev = useCallback(() => goToPage(page - 1), [goToPage, page])

  // اسلایدر خودکار + progress bar
  useEffect(() => {
    if (totalPages <= 1 || isPaused || prefersReducedMotion || isLoading) return
    const startTime = Date.now()
    const interval = setInterval(() => {
      const elapsed = Date.now() - startTime
      const pct = Math.min(100, (elapsed / AUTOPLAY_INTERVAL) * 100)
      setProgress(pct)
      if (pct >= 100) {
        clearInterval(interval)
        goToPage(page + 1)
      }
    }, 50)
    return () => clearInterval(interval)
  }, [isPaused, prefersReducedMotion, page, totalPages, goToPage, isLoading])

  // هم‌گام‌سازی page با اسکرول دستی کاربر
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    let ticking = false
    const handleScroll = () => {
      if (ticking) return
      ticking = true
      window.requestAnimationFrame(() => {
        const scrollAmount = Math.abs(el.scrollLeft)
        const firstChild = el.children[0] as HTMLElement | undefined
        const cardWidth = firstChild ? firstChild.getBoundingClientRect().width + 12 : 280
        const detectedPage = Math.round(scrollAmount / (cardWidth * perPage))
        const clamped = Math.max(0, Math.min(totalPages - 1, detectedPage))
        setPage(clamped)
        ticking = false
      })
    }
    el.addEventListener("scroll", handleScroll, { passive: true })
    return () => el.removeEventListener("scroll", handleScroll)
  }, [perPage, totalPages])

  const handleAddToCart = async (offer: OfferProduct) => {
    if (!offer.variantId) return
    try {
      const res = await addToCart({
        variantId: offer.variantId,
        quantity: 1,
        countryCode: countryCode || "",
        productVariants: offer.productVariants || [],
      })
      if (res?.ok) window.dispatchEvent(new CustomEvent("cart-updated"))
    } catch {
      /* خطای افزودن بی‌صدا — دکمه در دسترس باشد */
    }
  }

  return (
    <section className="py-5" dir="rtl">
      <div className="content-container">
        <div className="flex flex-col min-[1100px]:flex-row large:flex-row gap-6">
          {/* ===== پنل تبلیغاتی - سمت راست در دسکتاپ ===== */}
          <div className="min-[1100px]:w-[200px] large:w-[280px] shrink-0 relative bg-gradient-to-br from-[#1a2744] via-[#1e2d54] to-[#15203b] rounded-2xl p-6 flex flex-col items-center text-center overflow-hidden order-2 min-[1100px]:order-1 large:order-1">
            {/* افکت پس‌زمینه تزئینی */}
            <div className="absolute inset-0 opacity-10" aria-hidden="true">
              <div className="absolute -top-10 -right-10 w-40 h-36 bg-[#f47b20] rounded-full blur-3xl" />
              <div className="absolute -bottom-10 -left-10 w-32 h-32 bg-white rounded-full blur-3xl" />
            </div>
            <div className="relative z-10 w-full flex flex-col items-center">
              <div className="flex items-center gap-2 text-[#f47b20]">
                <Sparkles size={20} aria-hidden="true" />
                <span className="text-xs font-medium">{panel?.eyebrow || "فرصت محدود"}</span>
              </div>
              <h2 className="mt-4 text-lg font-extrabold leading-relaxed text-white">
                {panel?.heading1 || line1}
                <br />
                <span className="text-[#f47b20]">{panel?.heading2 || line2}</span>
              </h2>
              <p className="mt-2 text-[13px] text-gray-300">
                {panel ? panel.subtitle || subtitle : subtitle}
              </p>

              <CountdownTimer endDate={saleEndsAt} />

              {/* تصویر تزئینی پنل — تصویر صریح از ادمین، یا تصویر اولین پیشنهاد (Item 3) */}
              <div className="relative w-full h-36 mt-4 rounded-xl overflow-hidden bg-white/5 border border-white/10">
                {(panel?.image || products[0]?.image) ? (
                  <Image
                    src={panel?.image || products[0]!.image}
                    alt="پیشنهادها"
                    fill
                    className="object-contain p-2"
                    unoptimized
                  />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center text-white/20">
                    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <rect x="3" y="3" width="18" height="18" rx="2" />
                      <circle cx="8.5" cy="8.5" r="1.5" />
                      <path d="m21 15-5-5L5 21" />
                    </svg>
                  </div>
                )}
              </div>

              {/* دکمه مشاهده همه پیشنهادها — مقصد پیکربندی‌شده (Item 2) */}
              <Link
                href={panel?.ctaHref || "/store?on_sale=true"}
                className="mt-6 flex items-center justify-center gap-1.5 px-2.5 py-3 small:py-2.5 text-[13px] font-medium text-[#f47b20] hover:underline transition-colors focus-visible:ring-2 focus-visible:ring-[#f47b20] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1a2744] outline-none"
              >
                <ChevronLeft size={16} aria-hidden="true" />
                {panel?.ctaLabel || "مشاهده همه پیشنهادها"}
              </Link>
            </div>
          </div>

          {/* ===== لیست محصولات - سمت چپ در دسکتاپ ===== */}
          <div className="flex-1 min-w-0 order-1 min-[1100px]:order-2 large:order-2">
            {/* هدر بخش + تب‌های فیلتر + کنترل‌ها */}
            <div className="flex flex-col small:flex-row small:items-center small:justify-between gap-3 mb-4">
              {/* تب‌های فیلتر دسته‌بندی */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1">
                {categories.map((cat) => {
                  const count =
                    cat.id === "all"
                      ? products.length
                      : products.filter((o) => o.category === cat.id).length
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setActiveCategory(cat.id)}
                      className={`shrink-0 px-2.5 py-1.5 rounded-full text-xs font-medium transition-all duration-200 outline-none ${
                        activeCategory === cat.id
                          ? "bg-[#1a2744] text-white shadow-md"
                          : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                      }`}
                    >
                      {cat.label}
                      <span
                        className={`mr-1.5 ${activeCategory === cat.id ? "text-[#f47b20]" : "text-gray-400"}`}
                      >
                        {fa(count)}
                      </span>
                    </button>
                  )
                })}
              </div>

              {/* کنترل‌های کاروسل */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={goToPrev}
                  className="flex items-center justify-center w-9 h-8 rounded-full bg-white border border-gray-200 text-[#1a2744] hover:bg-[#1a2744] hover:text-white transition-all duration-200 focus-visible:ring-2 focus-visible:ring-[#f47b20] focus-visible:ring-offset-2 outline-none disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-white disabled:hover:text-[#1a2744]"
                  aria-label="صفحه قبلی"
                  disabled={totalPages <= 1}
                >
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={goToNext}
                  className="flex items-center justify-center w-9 h-8 rounded-full bg-white border border-gray-200 text-[#1a2744] hover:bg-[#1a2744] hover:text-white transition-all duration-200 focus-visible:ring-2 focus-visible:ring-[#f47b20] focus-visible:ring-offset-2 outline-none disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-white disabled:hover:text-[#1a2744]"
                  aria-label="صفحه بعدی"
                  disabled={totalPages <= 1}
                >
                  <ChevronLeft size={18} aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* کاروسل محصولات با scroll snap */}
            <div
              onMouseEnter={() => setIsPaused(true)}
              onMouseLeave={() => setIsPaused(false)}
              className="relative"
            >
              <div
                ref={scrollRef}
                className="flex gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar py-2 -my-2 px-1 -mx-1"
                dir="rtl"
              >
                {isLoading
                  ? Array.from({ length: perPage }).map((_, idx) => (
                      <CardSkeleton key={`skeleton-${idx}`} />
                    ))
                  : filteredOffers.map((offer) => {
                      const sp = {
                        id: offer.id,
                        title: offer.title,
                        handle: offer.handle,
                        thumbnail: offer.image,
                        images: offer.image ? [{ url: offer.image }] : undefined,
                        metadata: {
                          rating: offer.rating,
                          review_count: offer.reviewCount,
                          model: offer.model,
                        },
                        variants: [
                          {
                            id: offer.variantId ?? offer.id,
                            manage_inventory: !offer.inStock,
                            inventory_quantity: 0,
                            calculated_price: {
                              calculated_amount: offer.price,
                              original_amount: offer.originalPrice,
                            },
                          },
                        ],
                      } as any as HttpTypes.StoreProduct
                      return (
                        <ProductSliderCard
                          key={offer.id}
                          product={sp}
                          favorited={false}
                          discountPercent={offer.discount}
                          inStock={offer.inStock}
                          showToasts
                          wishlistSlot={<WishlistButton />}
                          promoBadge={
                            <div className="text-center mb-2">
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#f47b20] bg-[#f47b20]/10 px-2 py-0.5 rounded-full">
                                <Flame size={10} aria-hidden="true" />
                                پیشنهاد شگفت‌انگیز
                              </span>
                            </div>
                          }
                          stockStatus={
                            offer.stockUnlimited || offer.stockCount != null ? (
                              <span
                                className={`text-center text-xs font-medium mb-2 ${offer.inStock ? "text-green-600" : "text-orange-500"}`}
                              >
                                {offer.stockUnlimited
                                  ? "موجود"
                                  : offer.inStock
                                    ? `موجود در انبار (${fa(offer.stockCount ?? 0)} عدد)`
                                    : "ناموجود"}
                              </span>
                            ) : undefined
                          }
                          className="shrink-0 snap-start w-full small:w-[calc(50%-6px)] min-[1100px]:w-[calc((100%-48px)/5)] large:w-[calc((100%-48px)/5)]"
                        />
                      )
                    })}
              </div>
              {/* گرادیان محو شدن در لبه‌ها — در RTL چپ = ابتدای اسکرول و راست = انتها */}
              {!isLoading && totalPages > 1 && (
                <>
                  <div
                    className="hidden large:block absolute top-0 bottom-0 left-0 w-8 bg-gradient-to-r from-gray-50 to-transparent pointer-events-none z-10"
                    aria-hidden="true"
                  />
                  <div
                    className="hidden large:block absolute top-0 bottom-0 right-0 w-8 bg-gradient-to-l from-gray-50 to-transparent pointer-events-none z-10"
                    aria-hidden="true"
                  />
                </>
              )}
            </div>

            {/* پگنیشن + progress bar اتوپلی */}
            <div className="flex flex-col items-center gap-2 mt-4">
              {/* progress bar اتوپلی */}
              {totalPages > 1 && !isLoading && (
                <div className="w-full max-w-[120px] h-0.5 bg-gray-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#f47b20] transition-all duration-75 ease-linear"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              )}
              {/* نقاط پگنیشن - فقط به تعداد صفحات واقعی */}
              {totalPages > 1 && !isLoading && (
                <div className="flex items-center justify-center gap-2">
                  {Array.from({ length: totalPages }).map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => goToPage(idx)}
                      className={`h-2 rounded-full transition-all duration-300 focus-visible:ring-2 focus-visible:ring-[#f47b20] focus-visible:ring-offset-2 outline-none ${
                        idx === page ? "w-6 bg-[#f47b20]" : "w-2 bg-gray-300 hover:bg-gray-400"
                      }`}
                      aria-label={`رفتن به صفحه ${fa(idx + 1)}`}
                      aria-current={idx === page ? "page" : undefined}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

// ============ تایمر شمارش معکوس ============
function CountdownTimer({ endDate }: { endDate: string }) {
  const [timeLeft, setTimeLeft] = useState({ days: 0, hours: 0, minutes: 0, seconds: 0 })

  useEffect(() => {
    const target = new Date(endDate).getTime()

    const tick = () => {
      const diff = target - Date.now()
      if (diff <= 0) {
        setTimeLeft({ days: 0, hours: 0, minutes: 0, seconds: 0 })
        return
      }
      setTimeLeft({
        days: Math.floor(diff / (1000 * 60 * 60 * 24)),
        hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
        minutes: Math.floor((diff / (1000 * 60)) % 60),
        seconds: Math.floor((diff / 1000) % 60),
      })
    }

    tick()
    const interval = setInterval(tick, 1000)
    return () => clearInterval(interval)
  }, [endDate])

  const units = [
    { label: "روز", value: timeLeft.days },
    { label: "ساعت", value: timeLeft.hours },
    { label: "دقیقه", value: timeLeft.minutes },
    { label: "ثانیه", value: timeLeft.seconds },
  ]

  return (
    <div className="grid grid-cols-4 gap-1 w-full min-w-0 mt-5">
      {units.map((unit) => (
        <div
          key={unit.label}
          className="min-w-0 w-full flex flex-col items-center bg-white/10 rounded-lg py-2 border border-white/10 hover:bg-white/15 transition-colors"
        >
          <span className="text-sm large:text-base leading-none tabular-nums font-extrabold text-[#f47b20]">
            {fa(String(unit.value).padStart(2, "0"))}
          </span>
          <span className="text-[9px] large:text-[10px] leading-none whitespace-nowrap text-gray-300 mt-0.5">{unit.label}</span>
        </div>
      ))}
    </div>
  )
}
