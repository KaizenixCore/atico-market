"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { BlogPostCard } from "@modules/blog/components/blog-card"
import type { BlogPostListItem } from "@lib/data/blog"

type BlogCarouselProps = {
  posts: BlogPostListItem[]
  categoryNames: Record<string, string>
}

const AUTOPLAY_INTERVAL = 4000
const AUTOPLAY_RESUME_DELAY = 3000

/**
 * G48 — homepage magazine carousel.
 *
 * Same SSR-safe technique as the product RelatedCarousel (which itself follows
 * the G15 scroll-snap convention and the G45 no-flicker contract): the full
 * set of cards is in the initial SSR HTML; the only JS is deterministic
 * scrolling. Every behavior is spec-driven:
 *   - autoplay every ~4s with pause on hover/touch and a 3s resume delay;
 *   - infinite loop: the last card wraps back to the first;
 *   - RTL-aware (the track is RTL, "next" steps back through scrollLeft);
 *   - mobile swipe comes free from `overflow-x-auto snap-mandatory`;
 *   - `prefers-reduced-motion` → no autoplay at all and instant (not smooth)
 *     scrolling for the arrows.
 */
export default function BlogCarousel({ posts, categoryNames }: BlogCarouselProps) {
  const trackRef = useRef<HTMLDivElement>(null)
  const autoplayTimerRef = useRef<NodeJS.Timeout | null>(null)
  const resumeTimerRef = useRef<NodeJS.Timeout | null>(null)
  const reducedMotionRef = useRef(false)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(true)
  const [isHovering, setIsHovering] = useState(false)

  useEffect(() => {
    reducedMotionRef.current =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
  }, [])

  const behavior = () =>
    reducedMotionRef.current ? ("instant" as ScrollBehavior) : ("smooth" as ScrollBehavior)

  /** Determine scroll amount: one card width + gap. */
  const getStep = useCallback(() => {
    const track = trackRef.current
    if (!track) return 300
    const firstCard = track.querySelector("[data-card]") as HTMLElement | null
    if (firstCard) {
      const style = window.getComputedStyle(track)
      const gap = parseFloat(style.columnGap || style.gap || "12") || 12
      return firstCard.offsetWidth + gap
    }
    return track.offsetWidth * 0.8
  }, [])

  /** Update arrow availability based on the current scroll position. */
  const updateArrows = useCallback(() => {
    const track = trackRef.current
    if (!track) return
    const { scrollLeft, scrollWidth, clientWidth } = track
    const maxScroll = scrollWidth - clientWidth
    const pos = Math.abs(scrollLeft)
    // RTL: at scrollLeft=0 (start) → no prev, next exists.
    setCanScrollLeft(pos > 2)
    setCanScrollRight(pos < maxScroll - 2)
  }, [])

  /** Autoplay tick: advance one card; at the end wrap to the first. */
  const autoplayNext = useCallback(() => {
    const track = trackRef.current
    if (!track || reducedMotionRef.current) return
    const step = getStep()
    const atEnd = Math.abs(track.scrollLeft) + track.clientWidth >= track.scrollWidth - 2
    if (atEnd) {
      track.scrollTo({ left: 0, behavior: behavior() })
    } else {
      track.scrollBy({ left: -step, behavior: behavior() })
    }
  }, [getStep])

  const startAutoplay = useCallback(() => {
    if (reducedMotionRef.current) return
    if (autoplayTimerRef.current) clearInterval(autoplayTimerRef.current)
    autoplayTimerRef.current = setInterval(autoplayNext, AUTOPLAY_INTERVAL)
  }, [autoplayNext])

  const stopAutoplay = useCallback(() => {
    if (autoplayTimerRef.current) {
      clearInterval(autoplayTimerRef.current)
      autoplayTimerRef.current = null
    }
  }, [])

  /** Pause on hover/touch. */
  const handlePause = useCallback(() => {
    setIsHovering(true)
    stopAutoplay()
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current)
  }, [stopAutoplay])

  /** Resume (after a delay) when hover/touch ends. */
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

  /** Manual arrows — RTL-aware, wraps at the end. */
  const scrollByDir = (direction: "next" | "prev") => {
    const track = trackRef.current
    if (!track) return
    const step = getStep()
    if (direction === "next") {
      const atEnd = Math.abs(track.scrollLeft) + track.clientWidth >= track.scrollWidth - 2
      if (atEnd) {
        track.scrollTo({ left: 0, behavior: behavior() })
      } else {
        track.scrollBy({ left: -step, behavior: behavior() })
      }
    } else {
      track.scrollBy({ left: step, behavior: behavior() })
    }
    handlePause()
    setTimeout(handleResume, 100)
  }

  if (posts.length === 0) return null

  return (
    <div
      dir="rtl"
      className="relative"
      onMouseEnter={handlePause}
      onMouseLeave={handleResume}
      onTouchStart={handlePause}
      onTouchEnd={handleResume}
    >
      {/* Left arrow (RTL: points to the previous card); md+ only — mobile swipes. */}
      <button
        type="button"
        onClick={() => scrollByDir("prev")}
        disabled={!canScrollLeft}
        aria-label="مقالات قبلی"
        className={[
          "absolute left-[-14px] top-1/2 z-20 hidden h-9 w-9 -translate-y-1/2 place-items-center rounded-full border border-slate-200 bg-white shadow-md transition",
          "hover:border-[#f47b20] hover:bg-orange-50 hover:text-[#f47b20]",
          "disabled:cursor-not-allowed disabled:opacity-0",
          "md:grid",
        ].join(" ")}
      >
        <ChevronLeft className="h-4 w-4" />
      </button>

      {/* Scrollable snap track — hidden scrollbar, swipe on mobile. */}
      <div
        ref={trackRef}
        data-testid="blog-carousel-track"
        className="flex snap-x snap-mandatory gap-4 overflow-x-auto no-scrollbar scroll-smooth"
      >
        {posts.map((post) => (
          <div
            key={post.id}
            data-card
            className="w-[250px] shrink-0 snap-start lg:w-[310px]"
          >
            <BlogPostCard
              post={post}
              categoryName={post.category_id ? categoryNames[post.category_id] || null : null}
            />
          </div>
        ))}
      </div>

      {/* Right arrow (RTL: next) */}
      <button
        type="button"
        onClick={() => scrollByDir("next")}
        disabled={!canScrollRight}
        data-testid="blog-carousel-next"
        aria-label="مقالات بعدی"
        className={[
          "absolute right-[-14px] top-1/2 z-20 hidden h-9 w-9 -translate-y-1/2 place-items-center rounded-full border border-slate-200 bg-white shadow-md transition",
          "hover:border-[#f47b20] hover:bg-orange-50 hover:text-[#f47b20]",
          "disabled:cursor-not-allowed disabled:opacity-0",
          "md:grid",
        ].join(" ")}
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  )
}