"use client"

import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react"
import type { CmsInspiringBannerItem } from "@lib/data/content"
import { BannerCardClient } from "./BannerCardClient"

/**
 * G15 — Inspiring Banners carousel built on a NATIVE CSS scroll-snap track
 * instead of Swiper.
 *
 * Why (P2): Swiper's pre-init CSS lays every `.swiper-slide` at width:100%
 * and the real width arrives only after JS writes inline styles on mount. In
 * the SSR HTML that made the first slide 100%-wide (~900px tall at 16:10) and
 * then "jump" into 1/2/3-up after hydration — a giant CLS. A flex + scroll-snap
 * track is pure CSS: the per-breakpoint layout is already in the raw HTML, so
 * a browser that never executes JS still sees the final 1/2/3 columns.
 *
 * The swiper dependency is left untouched for its other consumers
 * (product-gallery, NewArrivalsSlider, best-sellers-carousel).
 *
 * Responsive contract (unchanged): <640px = 1-up autoplay carousel + dots,
 * 640-1023 = 2-up, ≥1024 = 3-up (desktop never scrolls: 3×basis + 2×gap = 100%).
 */

/**
 * G15 — ONE source of truth for the card box: fixed 16:10 (mobile/tablet),
 * 16:9 on desktop (≥1024px). Applied IDENTICALLY to the slide wrapper and the
 * BannerCardClient card; never derived from the image's native ratio.
 */
const ASPECT_CLS = "aspect-[16/10] lg:aspect-[16/9]"

/** Track gap — must match the Tailwind `gap-4` class (16px). */
const GAP_PX = 16

/** Autoplay cadence (kept from the previous Swiper autoplay). */
const AUTOPLAY_MS = 4500

type ViewportBucket = "mobile" | "tablet" | "desktop"

const slidesPerViewFor = (vp: ViewportBucket, cols: number): number =>
  vp === "mobile" ? 1 : vp === "tablet" ? 2 : cols

function isRtl(el: HTMLElement): boolean {
  return getComputedStyle(el).direction === "rtl"
}

/**
 * G15 — scroll the track so slide `index` sits at the snap origin.
 *
 * RTL: modern browsers use a NEGATIVE scrollLeft in `dir="rtl"`, so we never
 * guess the sign — the pixel distance is computed from bounding boxes (delta
 * of the target's edge from the container's origin edge) and the sign is
 * applied from the computed direction. Rounding is absorbed by
 * `snap-mandatory`. Only the x-axis of the track is scrolled, so the page
 * never jumps vertically.
 */
function scrollToIndex(el: HTMLElement | null, index: number, behavior: ScrollBehavior = "smooth") {
  if (!el) return
  const total = el.children.length
  if (total === 0) return
  const target = el.children[Math.max(0, Math.min(index, total - 1))] as HTMLElement
  const origin = el.getBoundingClientRect()
  const rect = target.getBoundingClientRect()
  const rtl = isRtl(el)
  const delta = rtl ? origin.right - rect.right : rect.left - origin.left
  const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth)
  const left = rtl ? -Math.min(maxScroll, Math.max(0, delta)) : Math.min(maxScroll, Math.max(0, delta))
  el.scrollTo({ left, behavior })
  // sync the tracked index immediately (the snap will land on the same slot)
  el.dataset.index = String(Math.min(total - 1, Math.max(0, index)))
}

/**
 * Distance of the track origin from the first slide's matching edge — the
 * same bounding-box rationale as scrollToIndex, read at ANY scrollLeft sign.
 */
function computeActive(el: HTMLElement, count: number, widthPx: number): number {
  const first = el.firstElementChild as HTMLElement | null
  if (!first || widthPx <= 0 || count <= 0) return 0
  const origin = el.getBoundingClientRect()
  const rect = first.getBoundingClientRect()
  const rtl = isRtl(el)
  const originEdge = rtl ? origin.right : origin.left
  const firstEdge = rtl ? rect.right : rect.left
  return Math.max(0, Math.min(count - 1, Math.round(Math.abs(originEdge - firstEdge) / widthPx)))
}

export function InspiringBannersCarousel({
  items,
  cols,
  sizes,
}: {
  items: CmsInspiringBannerItem[]
  cols: 1 | 2 | 3
  sizes: string
}) {
  const trackRef = useRef<HTMLDivElement | null>(null)
  const [active, setActive] = useState(0)
  const [paused, setPaused] = useState(false)
  const [autoplayOn, setAutoplayOn] = useState(true) // prefers-reduced-motion gate
  const [vp, setVp] = useState<ViewportBucket>("desktop")
  const [inView, setInView] = useState(true)

  // prefers-reduced-motion → no autoplay (swipe, keyboard and dots still work).
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)")
    setAutoplayOn(!mq.matches)
    const onChange = (e: MediaQueryListEvent) => setAutoplayOn(!e.matches)
    mq.addEventListener("change", onChange)
    return () => mq.removeEventListener("change", onChange)
  }, [])

  // Viewport bucket — mirrors the slide basis breakpoints (639px / 1024px).
  useEffect(() => {
    const mqMobile = window.matchMedia("(max-width: 639px)")
    const mqDesktop = window.matchMedia("(min-width: 1024px)")
    const sync = () =>
      setVp(mqDesktop.matches ? "desktop" : mqMobile.matches ? "mobile" : "tablet")
    sync()
    mqMobile.addEventListener("change", sync)
    mqDesktop.addEventListener("change", sync)
    return () => {
      mqMobile.removeEventListener("change", sync)
      mqDesktop.removeEventListener("change", sync)
    }
  }, [])

  // IntersectionObserver — stop autoplay while the section is off-screen.
  useEffect(() => {
    if (typeof IntersectionObserver !== "function") return
    const el = trackRef.current
    if (!el) return
    const io = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { threshold: 0.15 }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  // Element width in px (slide + gap) for index math — measured from the DOM,
  // sign-agnostic, rebuilds on resize / breakpoint change.
  const [px, setPx] = useState(0)
  useEffect(() => {
    const measure = () => {
      const el = trackRef.current
      const first = el?.firstElementChild
      if (!el || !first) return
      const rect = first.getBoundingClientRect()
      if (rect.width > 0) setPx(rect.width + GAP_PX)
    }
    measure()
    const ro = typeof ResizeObserver !== "function" ? null : new ResizeObserver(measure)
    ro?.observe(trackRef.current as Element)
    window.addEventListener("resize", measure)
    return () => {
      ro?.disconnect()
      window.removeEventListener("resize", measure)
    }
  }, [vp])

  // Track the active slide from scroll events (any scrollLeft sign).
  useEffect(() => {
    const el = trackRef.current
    if (!el || px <= 0) return
    let raf = 0
    const onScroll = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => setActive(computeActive(el, items.length, px)))
    }
    el.addEventListener("scroll", onScroll, { passive: true })
    onScroll()
    return () => {
      el.removeEventListener("scroll", onScroll)
      cancelAnimationFrame(raf)
    }
  }, [items.length, px])

  // On a breakpoint change reset to the first slide.
  useEffect(() => {
    scrollToIndex(trackRef.current, 0, "auto")
    setActive(0)
  }, [vp])

  const spv = slidesPerViewFor(vp, cols)
  const canRotate = items.length > spv && items.length > 1
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
  }, [])

  // Autoplay — only when the pool overflows the view, while the section is on
  // screen, motion-reduced off, and not touched/hovered.
  useEffect(() => {
    stopTimer()
    if (!canRotate || !autoplayOn || paused || !inView) return
    timerRef.current = setInterval(() => {
      const el = trackRef.current
      if (!el) return
      const next = (computeActive(el, items.length, px) + 1) % items.length
      scrollToIndex(el, next)
      setActive(next)
    }, AUTOPLAY_MS)
    return stopTimer
  }, [canRotate, autoplayOn, paused, inView, items.length, px, stopTimer])

  // Nothing to render — after every hook so the hook order stays stable.
  if (items.length === 0) return null

  const goTo = (i: number) => {
    setActive(i)
    scrollToIndex(trackRef.current, i)
  }

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    // RTL keyboard semantics, same as Swiper's: ArrowLeft = forward (next),
    // ArrowRight = back (previous), because the flow runs right → left.
    if (e.key === "ArrowLeft") {
      e.preventDefault()
      goTo((computeActive(trackRef.current as HTMLElement, items.length, px) + 1) % items.length)
    } else if (e.key === "ArrowRight") {
      e.preventDefault()
      goTo((computeActive(trackRef.current as HTMLElement, items.length, px) - 1 + items.length) % items.length)
    }
  }

  const pauseTouch = () => setPaused(true)
  const resumeLater = () => {
    // slight delay so a finishing swipe/hover doesn't fight the timer
    window.setTimeout(() => setPaused(false), 350)
  }

  return (
    <div className="relative w-full max-w-full">
      <div
        ref={trackRef}
        tabIndex={0}
        role="region"
        aria-label="بنرهای الهام‌بخش"
        dir="rtl"
        onKeyDown={onKeyDown}
        onMouseEnter={pauseTouch}
        onMouseLeave={resumeLater}
        onTouchStart={pauseTouch}
        onTouchEnd={resumeLater}
        onTouchCancel={resumeLater}
        className="flex w-full max-w-full overflow-x-auto snap-x snap-mandatory scroll-smooth gap-4 no-scrollbar outline-none focus-visible:ring-2 focus-visible:ring-[#f47b20]/40 rounded-2xl"
      >
        {items.map((item) => (
          <div
            key={item.id}
            className={`shrink-0 snap-start basis-full sm:basis-[calc((100%-16px)/2)] lg:basis-[calc((100%-32px)/3)] ${ASPECT_CLS} box-border`}
          >
            <BannerCardClient item={item} aspectClass={ASPECT_CLS} sizes={sizes} />
          </div>
        ))}
      </div>

      {/* Dot indicators — mobile only (same rule as before: sm:hidden). */}
      {items.length > 1 && (
        <div className="mt-3 flex items-center justify-center gap-1.5 sm:hidden">
          {items.map((item, i) => (
            <button
              key={item.id}
              type="button"
              onClick={() => goTo(i)}
              aria-label={`نمایش بنر ${i + 1}`}
              aria-current={i === active}
              className={`rounded-full transition-all duration-300 ${
                i === active
                  ? "h-2 w-6 bg-[#f47b20]"
                  : "h-2 w-2 bg-slate-300 hover:bg-slate-400"
              }`}
            />
          ))}
        </div>
      )}
    </div>
  )
}
