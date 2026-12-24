"use client"

import { useEffect, useRef, useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"

/**
 * S1-R1 — category rail controller (client, tiny, progressive enhancement).
 *
 * Scroll model: this browser's RTL model is detected ONCE at runtime (negative
 * vs positive scrollLeft) and everything else works on LOGICAL positions:
 *   logical 0..max   ↔   physical scrollLeft (converted via model).
 * Arrows act semantically: "قبلی" → logical start, "بعدی" → logical end.
 * Centering is measured, not guessed: `data-overflowing` toggles between
 * `justify-start` (overflow → RTL start, scrollable) and `justify-center`
 * (fits → genuinely centered). SSR/no-JS falls back to `justify-[safe_center]`.
 */
export default function CategoryRailControl({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  const scrollerRef = useRef<HTMLDivElement | null>(null)
  const modelRef = useRef<"pos" | "neg">("pos")
  const [overflowing, setOverflowing] = useState(false)
  const [showPrev, setShowPrev] = useState(false)
  const [showNext, setShowNext] = useState(false)

  useEffect(() => {
    const el = scrollerRef.current
    if (!el) return

    const maxOf = () => el.scrollWidth - el.clientWidth

    const detectModel = (): "pos" | "neg" => {
      const max = maxOf()
      if (max <= 0) return "pos"
      const orig = el.scrollLeft
      el.scrollLeft = max
      const p = el.scrollLeft
      el.scrollLeft = -max
      const n = el.scrollLeft
      el.scrollLeft = orig
      if (Math.abs(n) >= max - 1) return "neg"
      return "pos"
    }

    const toLogical = (): number => (modelRef.current === "neg" ? -el.scrollLeft : el.scrollLeft)
    const toPhysical = (l: number): number => (modelRef.current === "neg" ? -l : l)

    const update = () => {
      const max = maxOf()
      if (max <= 1) {
        setOverflowing(false)
        setShowPrev(false)
        setShowNext(false)
        return
      }
      const l = toLogical()
      setOverflowing(true)
      // small tolerance absorbs the RTL initial few-px offset
      setShowPrev(l > 8)
      setShowNext(l < max - 8)
    }

    modelRef.current = detectModel()
    const max = maxOf()
    if (max > 0 && Math.abs(toLogical()) < 8) el.scrollLeft = toPhysical(0)
    update()
    requestAnimationFrame(update)

    el.addEventListener("scroll", update, { passive: true })
    const ro = new ResizeObserver(update)
    ro.observe(el)
    window.addEventListener("resize", update)
    document.fonts?.ready?.then(update).catch(() => {})
    return () => {
      el.removeEventListener("scroll", update)
      ro.disconnect()
      window.removeEventListener("resize", update)
    }
  }, [])

  const shift = (dir: 1 | -1) => {
    const el = scrollerRef.current
    if (!el) return
    const max = el.scrollWidth - el.clientWidth
    if (max <= 0) return
    const cur = modelRef.current === "neg" ? -el.scrollLeft : el.scrollLeft
    const step = Math.max(1, el.clientWidth * 0.8)
    const target = Math.min(max, Math.max(0, cur + dir * step))
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false
    el.scrollTo({ left: modelRef.current === "neg" ? -target : target, behavior: reduced ? "auto" : "smooth" })
  }

  const headingId = "category-rail-heading"
  const btnClass =
    "flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm transition-colors duration-150 hover:border-primary-400/70 hover:text-primary-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500 motion-reduce:transition-none"

  return (
    <section aria-labelledby={headingId} className="mb-4">
      <div className="mb-2 flex items-center justify-between gap-2" dir="rtl">
        <h2
          id={headingId}
          className="flex items-center gap-1.5 text-sm font-extrabold text-[#1a2744] md:text-base"
        >
          <span
            className="h-3.5 w-1 rounded-full bg-gradient-to-b from-[#f47b20] to-[#e06b15]"
            aria-hidden="true"
          />
          <span>{title}</span>
        </h2>
        <div className="flex items-center gap-1.5">
          {showPrev && (
            <button
              type="button"
              onClick={() => shift(-1)}
              aria-label={"دسته\u200Cهای قبلی"}
              className={btnClass}
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
          {showNext && (
            <button
              type="button"
              onClick={() => shift(1)}
              aria-label={"دسته\u200Cهای بعدی"}
              className={btnClass}
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
      <div
        ref={scrollerRef}
        dir="rtl"
        data-overflowing={overflowing ? "true" : "false"}
        className={`flex overflow-x-auto overscroll-x-contain snap-x snap-proximity px-1 pb-1 [-webkit-overflow-scrolling:touch] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
          overflowing ? "justify-start" : "justify-center"
        }`}
      >
        {children}
      </div>
    </section>
  )
}