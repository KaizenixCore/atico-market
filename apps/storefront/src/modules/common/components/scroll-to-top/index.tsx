"use client"

import { useCallback, useEffect, useRef, useState } from "react"

/**
 * G44.1 — دکمهٔ «بازگشت به بالا» (نسخهٔ برند، همهٔ صفحات storefront).
 *
 * - فقط بعد از ۴۰۰px اسکرول ظاهر می‌شود؛ ظهور: opacity-0 translate-y-4 scale-90
 *   → حالت عادی. هاور: scale-110 + shadow-lg و آیکون کمی بالاتر. با
 *   motion-reduce:transition-none همهٔ انتقالها خاموش می‌شوند.
 * - شنوندهٔ اسکرول passive است و با requestAnimationFrame throttle می‌شود؛
 *   state تنها وقتی «واقعاً» عوض شده باشد (visible/درصد گردشده) نوشته می‌شود.
 * - حلقهٔ پیشرفت: دایرهٔ بیرونی با 3px فاصله از دکمهٔ 48px، مسیر gray-200 و
 *   پیشرفت #f47b20، strokeWidth 2.5، transition روی stroke-dashoffset.
 * - موقعیت: fixed left-6؛ در موبایل bottom-24 (بالای نوار شناور) و از md به
 *   بالا bottom-6. z-30 → پایین‌تر از هدر (z-50) و مودال‌ها (z-[75]).
 */
const VISIBILITY_THRESHOLD = 400

// حلقهٔ پیشرفت: viewBox 60، شعاع 27 → فاصلهٔ 3px از دکمهٔ 48px (شعاع 24)
const RING_RADIUS = 27
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

const TRACK_COLOR = "#e5e7eb" // gray-200
const PROGRESS_COLOR = "#f47b20"

export default function ScrollToTop() {
  const [visible, setVisible] = useState(false)
  const [progressPercent, setProgressPercent] = useState(0)

  const frame = useRef<number | null>(null)
  const visibleRef = useRef(false)
  const percentRef = useRef(0)

  useEffect(() => {
    const read = () => {
      frame.current = null

      const scrolled =
        window.scrollY || document.documentElement.scrollTop || 0
      const scrollable = Math.max(
        (document.documentElement.scrollHeight || 0) - window.innerHeight,
        0
      )
      const ratio = scrollable > 0 ? Math.min(scrolled / scrollable, 1) : 0
      const percent = Math.round(ratio * 100)
      const nextVisible = scrolled > VISIBILITY_THRESHOLD

      if (percent !== percentRef.current) {
        percentRef.current = percent
        setProgressPercent(percent)
      }
      if (nextVisible !== visibleRef.current) {
        visibleRef.current = nextVisible
        setVisible(nextVisible)
      }
    }

    const onScroll = () => {
      // rAF-throttle: تا فریم قبلی تمام نشود، listener کار نمی‌کند
      if (frame.current !== null) return
      frame.current = window.requestAnimationFrame(read)
    }

    read()
    window.addEventListener("scroll", onScroll, { passive: true })
    window.addEventListener("resize", onScroll, { passive: true })

    return () => {
      window.removeEventListener("scroll", onScroll)
      window.removeEventListener("resize", onScroll)
      if (frame.current !== null) {
        window.cancelAnimationFrame(frame.current)
        frame.current = null
      }
    }
  }, [])

  const handleClick = useCallback(() => {
    window.scrollTo({ top: 0, behavior: "smooth" })
  }, [])

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label="بازگشت به بالا"
      aria-hidden={!visible}
      tabIndex={visible ? 0 : -1}
      data-testid="scroll-to-top"
      data-visible={visible ? "true" : "false"}
      className={[
        "group fixed left-6 bottom-24 md:bottom-6 z-30 flex h-12 w-12 items-center justify-center",
        "rounded-full bg-gradient-to-br from-[#f47b20] to-[#e06810] shadow-md",
        "transition-all duration-200 ease-out motion-reduce:transition-none",
        "hover:scale-110 hover:shadow-lg",
        "focus:outline-none focus-visible:ring-2 focus-visible:ring-[#e06810] focus-visible:ring-offset-2",
        visible
          ? "translate-y-0 scale-100 opacity-100"
          : "pointer-events-none translate-y-4 scale-90 opacity-0",
      ].join(" ")}
    >
      {/* حلقهٔ پیشرفت اسکرول — 3px بیرونِ دکمه، با فاصله‌های یکسان در هر طرف */}
      <svg
        aria-hidden="true"
        viewBox="0 0 60 60"
        className="pointer-events-none absolute -left-[6px] -top-[6px] h-[60px] w-[60px] -rotate-90"
      >
        <circle
          cx="30"
          cy="30"
          r={RING_RADIUS}
          fill="none"
          stroke={TRACK_COLOR}
          strokeWidth="2.5"
        />
        <circle
          cx="30"
          cy="30"
          r={RING_RADIUS}
          fill="none"
          stroke={PROGRESS_COLOR}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray={RING_CIRCUMFERENCE}
          strokeDashoffset={
            RING_CIRCUMFERENCE * (1 - progressPercent / 100)
          }
          className="transition-[stroke-dashoffset] duration-150 ease-out motion-reduce:transition-none"
        />
      </svg>

      {/* فلش سفید ضخیم — مدل chevron-up (دو شورون پشت سر هم) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        className="h-5 w-5 transition-transform duration-200 ease-out group-hover:-translate-y-0.5 motion-reduce:transition-none"
      >
        <path
          d="M5.5 10.5 12 5L18.5 10.5 M5.5 18 12 12.5L18.5 18"
          stroke="#fff"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  )
}
