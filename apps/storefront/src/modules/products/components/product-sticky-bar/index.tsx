"use client"

import Image from "next/image"
import { useCallback, useEffect, useRef, useState } from "react"

import { clx } from "@modules/common/components/ui"

/**
 * G44.1 — نوار چسبان خرید دسکتاپ (بازطراحی؛ فقط `hidden md:flex`).
 *
 * نمایش/پنهان‌شدن (G44.2):
 * - شرط نمایش: کارت خرید (`data-testid="product-purchase-card"`) کاملاً خارج از
 *   دید (isIntersecting === false) ∧ scrollY > 300 ∧ فوتر در دید نباشد.
 * - فوتر: اگر `<footer>` در لحظهٔ mount پیدا نشود، هرگز نوار مخفی نمی‌شود؛
 *   rootMargin "0px 0px -20% 0px" تا خیلی زود پنهان نشود.
 * - ورود: translate-y-[-100%] opacity-0 → translate-y-0 opacity-100 با
 *   duration-300 ease-out و motion-reduce:transition-none.
 * - --header-h در خود همین کامپوننت با ResizeObserver روی #site-header-root
 *   محاسبه و روی documentElement ست می‌شود؛ JSX top: var(--header-h, 0px)
 *   می‌کند تا حتی بدون متغیر هم top معتبر (0px) بماند.
 * - والدهای mount (main → section.content-container → div.space-y-4) بدون
 *   transform/overflow هستند → fixed شکسته نیست؛ hidden md:flex روی همان
 *   عنصر fixed است و z-40 (پایین‌تر از هدر z-50 و مودال‌ها z-[75]).
 *
 * قیمت زنده (بدون دست به منطق قیمت/واریانت): از DOM همان کارت خرید خوانده
 * می‌شود — `product-price` (قیمت فعلی = واریانت انتخاب‌شده)،
 * `original-product-price` (قیمت خط‌خورده در صورت تخفیف) و بج درصد تخفیف —
 * با MutationObserver سبک و rAF-throttle. `priceLabel` سرور فقط fallback
 * قبل از هیدریشن است.
 *
 * دکمه «افزودن به سبد» فقط scrollIntoView روی کارت خرید است؛ هیچ منطق
 * سبد/واریانتی اینجا تکرار نمی‌شود.
 *
 * نوار پیشرفت خواندن: 2px #f47b20 چسبیده به لبهٔ پایین نوار، عرض = درصد
 * اسکرول صفحه، محاسبه با requestAnimationFrame و listener passive.
 */
type ProductStickyBarProps = {
  title: string
  imageUrl?: string | null
  priceLabel?: string
}

type PriceSnapshot = {
  price: string
  original: string
  discount: string
}

const PURCHASE_CARD_SELECTOR = '[data-testid="product-purchase-card"]'
const PRICE_SELECTOR = '[data-testid="product-price"]'
const ORIGINAL_PRICE_SELECTOR = '[data-testid="original-product-price"]'
const FOOTER_SELECTOR = "footer"

// «۱٬۲۵۰٬۰۰۰ تومان» → «۱٬۲۵۰٬۰۰۰» (واحد پول جداگانه و کوچک نمایش داده می‌شود)
const TOMAN_SUFFIX = /\s*تومان\s*$/u

export default function ProductStickyBar({
  title,
  imageUrl,
  priceLabel,
}: ProductStickyBarProps) {
  const [cardOut, setCardOut] = useState(false)
  const [footerSeen, setFooterSeen] = useState(false)
  const [scrolledFar, setScrolledFar] = useState(false)
  const [live, setLive] = useState<PriceSnapshot | null>(null)
  const [readProgress, setReadProgress] = useState(0)

  const progressRef = useRef(0)
  const scrolledFarRef = useRef(false)
  const frame = useRef<number | null>(null)

  // G44.2 — نمایش فقط وقتی: کارت کاملاً خارج از دید ∧ کاربر از ۳۰۰px رد شده ∧ فوتر در دید نیست
  const visible = cardOut && scrolledFar && !footerSeen

  /* ۰) محاسبهٔ محلی --header-h روی همان هدر اصلی (#site-header-root) با
      ResizeObserver (همگام با HeaderHeightSync)؛ اگر هدر پیدا نشود، JSX با
      `top: var(--header-h, 0px)` روی 0px می‌افتد — نه اینکه اصلاً رندر نشود */
  useEffect(() => {
    if (typeof ResizeObserver === "undefined") return

    let header: HTMLElement | null = null
    let observer: ResizeObserver | null = null
    let interval: number | null = null

    const sync = () => {
      if (!header) return
      document.documentElement.style.setProperty(
        "--header-h",
        `${header.offsetHeight}px`
      )
    }

    const start = (): boolean => {
      const el = document.getElementById("site-header-root")
      if (!el) return false
      header = el
      sync()
      observer = new ResizeObserver(sync)
      observer.observe(header)
      return true
    }

    if (!start()) {
      // هدر ممکن است یک فریم بعد (داخل Suspense) mount شود
      interval = window.setInterval(() => {
        if (start() && interval !== null) {
          window.clearInterval(interval)
          interval = null
        }
      }, 150)
    }

    return () => {
      if (interval !== null) window.clearInterval(interval)
      observer?.disconnect()
    }
  }, [])

  /* ۱) کارت خرید — از دید (بالا) خارج شد؟ */
  useEffect(() => {
    const card = document.querySelector(PURCHASE_CARD_SELECTOR)
    if (!card || typeof IntersectionObserver === "undefined") return

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return
        // G44.2 — کاملاً خارج از دید (threshold 0)؛ شرط «از بالا رد شده» حذف شد
        setCardOut(!entry.isIntersecting)
      },
      { threshold: 0 }
    )

    observer.observe(card)
    return () => observer.disconnect()
  }, [])

  /* ۲) فوتر — وارد دید شد؟ (پنهان‌کردن نوار) */
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return
    const footers = Array.from(document.querySelectorAll(FOOTER_SELECTOR))
    const footer = footers[footers.length - 1]
    if (!footer) {
      // G44.2 — فوتر در لحظهٔ mount پیدا نشد → هرگز نوار را مخفی نکن
      setFooterSeen(false)
      return
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry) setFooterSeen(entry.isIntersecting)
      },
      // G44.2 — خیلی زود پنهان نشود: 20% پایینِ viewport خارج از محاسبه
      { threshold: 0, rootMargin: "0px 0px -20% 0px" }
    )

    observer.observe(footer)
    return () => observer.disconnect()
  }, [])
  /* ۳) آینهٔ قیمت زنده از کارت خرید (قیمت فعلی + تخفیف، بدون تکرار منطق) */
  useEffect(() => {
    const card = document.querySelector(PURCHASE_CARD_SELECTOR)
    if (!card) return

    const read = () => {
      frame.current = null

      const text = (node: Element | null): string =>
        node ? (node.textContent || "").replace(/\s+/g, " ").trim() : ""

      const priceNode = card.querySelector(PRICE_SELECTOR)
      const originalNode = card.querySelector(ORIGINAL_PRICE_SELECTOR)
      const price = text(priceNode)
      const original = text(originalNode)

      let discount = ""
      if (originalNode?.parentElement) {
        const spans = Array.from(
          originalNode.parentElement.querySelectorAll("span")
        )
        const lastSpan = spans[spans.length - 1]
        const badge = text(lastSpan)
        if (/٪/u.test(badge)) {
          discount = badge.replace("تخفیف", "").trim()
        }
      }

      const next = { price, original, discount }
      setLive((prev) =>
        prev?.price === next.price &&
          prev?.original === next.original &&
          prev?.discount === next.discount
          ? prev
          : next
      )
    }

    const onChange = () => {
      if (frame.current !== null) return
      frame.current = window.requestAnimationFrame(read)
    }

    read()
    const mutation = new MutationObserver(onChange)
    mutation.observe(card, {
      childList: true,
      characterData: true,
      subtree: true,
    })

    return () => {
      mutation.disconnect()
      if (frame.current !== null) {
        window.cancelAnimationFrame(frame.current)
        frame.current = null
      }
    }
  }, [])

  /* ۴) نوار پیشرفت خواندن — درصد اسکرول صفحه (passive + rAF) */
  useEffect(() => {
    let progressFrame: number | null = null

    const read = () => {
      progressFrame = null

      const scrolled =
        window.scrollY || document.documentElement.scrollTop || 0
      const scrollable = Math.max(
        (document.documentElement.scrollHeight || 0) - window.innerHeight,
        0
      )
      const percent = Math.round(
        (scrollable > 0 ? Math.min(scrolled / scrollable, 1) : 0) * 100
      )

      if (percent !== progressRef.current) {
        progressRef.current = percent
        setReadProgress(percent)
      }

      // G44.2 — شرط نمایش: کاربر باید از ۳۰۰px رد شده باشد
      const far = scrolled > 300
      if (far !== scrolledFarRef.current) {
        scrolledFarRef.current = far
        setScrolledFar(far)
      }
    }

    const onScroll = () => {
      if (progressFrame !== null) return
      progressFrame = window.requestAnimationFrame(read)
    }

    read()
    window.addEventListener("scroll", onScroll, { passive: true })
    window.addEventListener("resize", onScroll, { passive: true })

    return () => {
      window.removeEventListener("scroll", onScroll)
      window.removeEventListener("resize", onScroll)
      if (progressFrame !== null) {
        window.cancelAnimationFrame(progressFrame)
        progressFrame = null
      }
    }
  }, [])

  /* ۵) دکمه فقط کاربر را به کارت خرید برمی‌گرداند */
  const scrollToCard = useCallback(() => {
    document
      .querySelector(PURCHASE_CARD_SELECTOR)
      ?.scrollIntoView({ behavior: "smooth", block: "center" })
  }, [])

  const priceNumber = (live?.price || priceLabel || "")
    .replace(TOMAN_SUFFIX, "")
    .trim()
  const hasSale = Boolean(live?.original)

  return (
    <div
      dir="rtl"
      data-testid="product-sticky-bar"
      data-visible={visible ? "true" : "false"}
      aria-hidden={!visible}
      style={{ top: "var(--header-h, 0px)" }}
      className={clx(
        "fixed inset-x-0 z-40 hidden md:flex",
        "relative h-[68px] w-full bg-white/90 backdrop-blur-md",
        "border-b border-gray-100 shadow-[0_4px_20px_-8px_rgba(0,0,0,0.15)]",
        "transition-[opacity,transform] duration-300 ease-out motion-reduce:transition-none",
        visible
          ? "translate-y-0 opacity-100"
          : "pointer-events-none -translate-y-full opacity-0"
      )}
    >
      <div className="content-container flex h-full w-full items-center justify-between gap-4">
        {/* سمت راست (RTL): تصویر 44px + عنوان */}
        <div className="flex min-w-0 items-center gap-3">
          {imageUrl ? (
            <Image
              src={imageUrl}
              alt={title}
              width={44}
              height={44}
              className="h-11 w-11 shrink-0 rounded-lg border border-gray-100 bg-slate-100 object-contain"
            />
          ) : (
            <div className="h-11 w-11 shrink-0 rounded-lg border border-gray-100 bg-slate-100" />
          )}
          <span className="min-w-0 max-w-[380px] truncate text-sm font-medium text-gray-800">
            {title}
          </span>
        </div>

        {/* جداکنندهٔ عمودی نازک بین بخش‌ها */}
        <div aria-hidden="true" className="h-8 w-[1px] shrink-0 bg-gray-200" />

        {/* سمت چپ (RTL): بلوک قیمت + دکمهٔ افزودن */}
        <div className="flex shrink-0 items-center gap-3">
          <div className="flex flex-col items-start gap-0.5">
            {hasSale && (
              <div className="flex items-center gap-1.5 leading-none">
                <span className="max-w-[180px] truncate text-xs text-gray-400 line-through">
                  {live?.original}
                </span>
                {live?.discount && (
                  <span className="rounded-md bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                    {live.discount}
                  </span>
                )}
              </div>
            )}
            <div className="flex items-baseline gap-1 leading-none">
              {priceNumber ? (
                <>
                  <span
                    className="text-lg font-bold text-gray-900"
                    data-testid="sticky-bar-price"
                  >
                    {priceNumber}
                  </span>
                  <span className="text-xs font-medium text-gray-500">
                    تومان
                  </span>
                </>
              ) : (
                <span
                  className="text-lg font-bold text-gray-900"
                  data-testid="sticky-bar-price"
                >
                  —
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={scrollToCard}
            data-testid="sticky-bar-add-to-cart"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#f47b20] px-6 text-white shadow-md transition-all duration-200 hover:brightness-110 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f47b20]/60 focus-visible:ring-offset-2"
          >
            {/* آیکون سبد خرید — سمت راستِ متن در RTL */}
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-5 w-5"
            >
              <path d="M4.5 18.5 4.5 10.5M19.5 18.5 19.5 10.5M4.5 10.5 19.5 10.5M4.5 10.5 6.5 7.5M19.5 10.5 17.5 7.5M6.5 7.5 17.5 7.5M12 7.5l0-2.5" />
            </svg>
            <span className="text-sm font-semibold">افزودن به سبد</span>
          </button>
        </div>
      </div>

      {/* نوار پیشرفت خواندن — 2px چسبیده به لبهٔ پایین نوار */}
      <div
        aria-hidden="true"
        data-testid="sticky-bar-progress"
        className="absolute inset-x-0 bottom-0 h-0.5 bg-[#f47b20]"
        style={{ width: `${readProgress}%` }}
      />
    </div>
  )
}