"use client"

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"

const GAP = 16
const AUTOPLAY_MS = 4500
const TRANS = "transform 550ms ease-in-out"
const WINDOW_ENV = typeof window !== "undefined"

function prefersReducedMotion(): boolean {
  if (!WINDOW_ENV || !window.matchMedia) return false
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

/**
 * Compact visual plan for the measured carousel viewport width (clientWidth).
 * The viewport element is narrower than the device (content-container padding
 * + arrow columns), so tiers key off that measured width:
 *   mobile (~375/390): 1 compact card + next-card peek
 *   768:               ~3 cards (~190-200px)
 *   1024:              ~4 cards (~200-220px)
 *   1440/1536:         ~5 cards (~220-240px)
 * Gaps: mobile 12, tablet 14, desktop 16.
 */
function geometryPlan(w: number): { gap: number; count: number; maxCard: number } {
  if (w < 420) return { gap: 12, count: 1, maxCard: 300 }
  if (w < 480) return { gap: 14, count: 2, maxCard: 220 }
  if (w < 760) return { gap: 14, count: 3, maxCard: 220 }
  if (w < 1100) return { gap: 16, count: 4, maxCard: 240 }
  return { gap: 16, count: 5, maxCard: 240 }
}

interface RelatedProductsCarouselProps {
  children: ReactNode[]
  ids: string[]
}

interface Slot {
  key: string
  node: ReactNode
  clone: boolean
}

interface RunState {
  viewportWidth: number
  realCount: number
  visibleCount: number
  cloneCount: number
  cardWidth: number
  step: number
  index: number
  gap: number
}

/** Mutable mirror of measured/input state used by mount-once effect handlers. */
interface RunRefs {
  viewportWidth: number
  realCount: number
  visibleCount: number
  cloneCount: number
  cardWidth: number
  step: number
  index: number
  moving: boolean
  hidden: boolean
  inView: boolean
  hover: boolean
  focus: boolean
  reduced: boolean
}

export default function RelatedProductsCarousel({
  children,
  ids,
}: RelatedProductsCarouselProps) {
  const products = useMemo<ReactNode[]>(
    () => (Array.isArray(children) ? children : []),
    [children],
  )
  const productIds = useMemo<string[]>(
    () => (Array.isArray(ids) ? ids : []),
    [ids],
  )
  const realCount = products.length

  const viewportRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const clipRef = useRef<HTMLDivElement>(null)
  const rafRef = useRef<number | null>(null)

  const [run, setRun] = useState<RunState | null>(null)

  const cur = useRef<RunRefs>({
    viewportWidth: 0,
    realCount,
    visibleCount: 0,
    cloneCount: 0,
    cardWidth: 0,
    step: 0,
    index: 0,
    moving: false,
    hidden: false,
    inView: true,
    hover: false,
    focus: false,
    reduced: WINDOW_ENV && prefersReducedMotion(),
  })

  // ---------- geometry / write helpers (stable identities) ----------
  const writeIndex = useCallback((n: number) => {
    cur.current.index = n
    setRun((prev) => (prev ? { ...prev, index: n } : prev))
  }, [])

  /** Measure the ONLY width source: the viewport element. */
  const measure = useCallback(() => {
    const el = viewportRef.current
    if (!el) return
    const vw = el.clientWidth
    if (!Number.isFinite(vw) || vw <= 0) {
      cur.current.viewportWidth = 0
      cur.current.cardWidth = 0
      setRun(null)
      return
    }
    const plan = geometryPlan(vw)
    const gap = plan.gap
    // Card width derives from the full usable viewport so the occupied row
    // (visibleCount * cardWidth + gaps) never exceeds it — nothing leaks past
    // the exact-width clipping viewport edges, so no partial clone is visible.
    const count = plan.count
    const maxWidth =
      count === 1 ? vw : Math.floor((vw - gap * (count - 1)) / count)
    const cap = plan.maxCard > 0 ? plan.maxCard : maxWidth
    const cw = Math.max(1, Math.min(cap, maxWidth))
    if (!Number.isFinite(cw) || cw <= 0) {
      cur.current.viewportWidth = 0
      cur.current.cardWidth = 0
      setRun(null)
      return
    }
    const effective = Math.min(count, realCount)
    const cc = realCount > effective ? effective : 0
    const step = cw + gap
    // Reset to the initial clone index on every (re)measure, incl. resize.
    cur.current.moving = false
    cur.current.viewportWidth = vw
    cur.current.realCount = realCount
    cur.current.visibleCount = effective
    cur.current.cloneCount = cc
    cur.current.cardWidth = cw
    cur.current.step = step
    cur.current.index = cc
    setRun({
      viewportWidth: vw,
      realCount,
      visibleCount: effective,
      cloneCount: cc,
      cardWidth: cw,
      step,
      index: cc,
      gap,
    })
  }, [realCount])

  /** Boundary reset without animation, re-enabling transition next paint. */
  const resetSmooth = useCallback(
    (target: number) => {
      const track = trackRef.current
      if (track) track.style.transition = "none"
      writeIndex(target)
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null
        const t = trackRef.current
        if (t) t.style.transition = cur.current.reduced ? "none" : TRANS
      })
    },
    [writeIndex],
  )

  /** After a move: drop the moving lock and handle atomic boundary wrap. */
  const afterMove = useCallback(() => {
    const s = cur.current
    s.moving = false
    if (s.realCount <= s.visibleCount || s.cardWidth <= 0) return
    let i = s.index
    if (i >= s.cloneCount + s.realCount) i = s.cloneCount // passed tail
    else if (i < s.cloneCount) i = s.cloneCount + s.realCount - 1 // before head
    if (i !== s.index) resetSmooth(i)
  }, [resetSmooth])

  const moveBy = useCallback(
    (dir: 1 | -1) => {
      const s = cur.current
      if (s.moving) return
      if (s.cardWidth <= 0 || s.realCount <= s.visibleCount) return
      s.moving = true
      writeIndex(s.index + dir)
      if (s.reduced) {
        // No transition event fires under reduced motion; complete next paint.
        if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
        rafRef.current = requestAnimationFrame(() => {
          rafRef.current = null
          afterMoveRef.current()
        })
      }
    },
    [writeIndex],
  )

  // Latest closures for mount-once effects.
  const measureRef = useRef(measure)
  const afterMoveRef = useRef(afterMove)
  const moveByRef = useRef(moveBy)
  const resetSmoothRef = useRef(resetSmooth)
  measureRef.current = measure
  afterMoveRef.current = afterMove
  moveByRef.current = moveBy
  resetSmoothRef.current = resetSmooth
// ---------- initial measurement + one ResizeObserver ----------
  useLayoutEffect(() => {
    if (!WINDOW_ENV) return
    const el = viewportRef.current
    if (!el) return
    const ro = new ResizeObserver(() => measureRef.current())
    ro.observe(el)
    measureRef.current()
    return () => ro.disconnect()
  }, [])

  // ---------- one atomic wrap handler (transform transitionend) ----------
  useEffect(() => {
    const track = trackRef.current
    if (!track) return
    const onEnd = (e: TransitionEvent) => {
      if (e.propertyName && e.propertyName !== "transform") return
      afterMoveRef.current()
    }
    track.addEventListener("transitionend", onEnd)
    return () => track.removeEventListener("transitionend", onEnd)
  }, [])

  // ---------- visibility / in-view (single observer) ----------
  useEffect(() => {
    if (!WINDOW_ENV) return
    const onVis = () => {
      cur.current.hidden = document.hidden
    }
    document.addEventListener("visibilitychange", onVis)
    let io: IntersectionObserver | null = null
    if (typeof IntersectionObserver !== "undefined" && viewportRef.current) {
      io = new IntersectionObserver(([entry]) => {
        cur.current.inView = entry.isIntersecting
      })
      io.observe(viewportRef.current)
    }
    return () => {
      document.removeEventListener("visibilitychange", onVis)
      io?.disconnect()
    }
  }, [])

  const reduced = WINDOW_ENV && prefersReducedMotion()
  useEffect(() => {
    cur.current.reduced = reduced
    const track = trackRef.current
    if (track) track.style.transition = reduced ? "none" : TRANS
  }, [reduced])

  // ---------- one autoplay interval, gated by refs ----------
  useEffect(() => {
    if (!WINDOW_ENV) return
    const id = window.setInterval(() => {
      const s = cur.current
      if (s.moving) return
      if (s.hidden) return
      if (!s.inView) return
      if (s.hover) return
      if (s.focus) return
      if (s.reduced) return
      if (s.cardWidth <= 0) return
      if (s.realCount <= s.visibleCount) return
      moveByRef.current(1)
    }, AUTOPLAY_MS)
    return () => window.clearInterval(id)
  }, [])

  // -----------------------------------------------------------------
  const looping =
    run !== null && run.realCount > run.visibleCount && run.cardWidth > 0
  const index = run ? run.index : 0
  const cloneCount = run ? run.cloneCount : 0
  const cardWidth = run ? run.cardWidth : 0
  const step = run ? run.step : 0
  const gap = run ? run.gap : GAP
  // Exact width of the inner clipping viewport = the just-full occupied row.
  const occupiedWidth = run
    ? run.visibleCount * run.cardWidth + (run.visibleCount - 1) * run.gap
    : 0
// stable sequence: [head clones][real][tail clones]
  const slots = useMemo<Slot[]>(() => {
    if (realCount === 0) return []
    if (!looping) {
      return products.map((node, i) => ({
        key: `real-${productIds[i] ?? i}`,
        node,
        clone: false,
      }))
    }
    const head: Slot[] = []
    const real: Slot[] = []
    const tail: Slot[] = []
    for (let s = 0; s < cloneCount; s++) {
      const hIdx = realCount - cloneCount + s
      head.push({
        key: `head-${productIds[hIdx] ?? hIdx}-${s}`,
        node: products[hIdx],
        clone: true,
      })
    }
    products.forEach((node, i) =>
      real.push({ key: `real-${productIds[i] ?? i}`, node, clone: false }),
    )
    for (let s = 0; s < cloneCount; s++) {
      tail.push({
        key: `tail-${productIds[s] ?? s}-${s}`,
        node: products[s],
        clone: true,
      })
    }
    return [...head, ...real, ...tail]
  }, [products, productIds, looping, cloneCount, realCount])

  // ---------- styles (deterministic, no max-content, no fake widths) ----------
  const trackStyle = useMemo<CSSProperties>(() => {
    const base: CSSProperties = {
      display: "flex",
      flexWrap: "nowrap",
      alignItems: "stretch",
      width: "auto",
      height: "auto",
      gap: `${gap}px`,
      direction: "ltr",
    }
    if (!looping) {
      return { ...base, justifyContent: "center", transform: "none", transition: "none" }
    }
    return {
      ...base,
      transform: `translate3d(${-index * step}px, 0px, 0px)`,
      transition: reduced ? "none" : TRANS,
      willChange: "transform",
    }
  }, [looping, index, step, reduced, gap])

  const cardStyle = useMemo<CSSProperties>(
    () =>
      cardWidth > 0
        ? {
            flex: `0 0 ${cardWidth}px`,
            width: `${cardWidth}px`,
            minWidth: 0,
            height: "auto",
            direction: "rtl",
          }
        : { width: "100%", minWidth: 0, height: "auto", direction: "rtl" },
    [cardWidth],
  )

  const showArrows = looping

  // Equal-card-height chain: track stretches, slide -> li -> card fill the
  // tallest natural row height (flex stretch only; no fixed/max-height).
  // Plus carousel-scoped visual compaction (Task A), using the shared card's
  // stable data-testid hooks so no shared card file is modified.
  const EQUAL_HEIGHT_CSS = `
.rp-slide{display:flex;align-items:stretch;}
.rp-slide > li{display:flex;flex-direction:column;width:100%;min-width:0;flex:1 1 auto;}
.rp-slide > li > .group{flex:1 1 auto;height:100%;}

/* A1 — title: 2-line clamp only (no height reservation). Line height 1.4.
   Equal height + identical CTA baseline come from the flex stretch and from
   the price/CTA block being pushed to the bottom (margin-top:auto below). */
.rp-slide > li > .group [data-testid="product-title"]{
  display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;
  line-height:1.4;
}

/* A2+A4 — price/CTA block to the bottom so CTA buttons align across cards
   even when title heights differ (1-line vs 2-line); tighten info-block rhythm. */
.rp-slide > li > .group > :last-child{margin-top:auto;gap:.375rem;}

/* A3 — image: object-contain (no crop possible); tighten 4:5 -> 1:1 scoped to
   the carousel only so the card gets shorter with zero image cropping.
   The 4:5 ratio sits on the Thumbnail's <Container> div — the direct child of
   the product-image-link anchor — so override that container's aspect.
   object-contain keeps the full silhouette, no crop. */
.rp-slide > li > .group a[data-testid="product-image-link"]{aspect-ratio:1/1;}
.rp-slide > li > .group a[data-testid="product-image-link"] > div{aspect-ratio:1/1;}
/* UI-M2 — below 420px cap the card image at 4/5 so the 1:1 box (which at a
   full ~358px single-column card would be ~358px tall) stops inflating the
   card and creating a dead white band. The 1:1 rule above still applies from
   420px up. */
@media (max-width: 419px) {
  .rp-slide > li > .group a[data-testid="product-image-link"],
  .rp-slide > li > .group a[data-testid="product-image-link"] > div { aspect-ratio: 4 / 5; }
}

/* A2 — original price + CTA margins tightened inside the carousel only. */
.rp-slide > li > .group [data-testid="original-price"]{margin-top:0;}
.rp-slide > li > .group [data-testid="add-to-cart-btn"],
.rp-slide > li > .group [data-testid="choose-options-btn"]{margin-top:.1rem;}

/* A4 — price+CTA row: never wrap, never overlap, stable RTL.
   The row is the last child of the info block (group > :last-child). */
.rp-slide > li > .group > :last-child > :last-child{
  flex-wrap:nowrap;align-items:center;min-width:0;
}
.rp-slide > li > .group [data-testid="price"]{white-space:nowrap;}
.rp-slide > li > .group > :last-child > :last-child > :first-child{
  min-width:0;flex:1 1 auto;
}
`

  return (
    <section dir="rtl" className="w-full">
      <style>{EQUAL_HEIGHT_CSS}</style>
      <div className="flex items-center gap-3" dir="ltr">
        {showArrows && (
          <button
            type="button"
            aria-label="بعدی"
            onClick={() => moveBy(1)}
            className="shrink-0 rounded-full border border-slate-200 bg-white p-2 text-[#1a2744] shadow-sm transition disabled:cursor-not-allowed disabled:opacity-40 hover:border-[#f47b20] hover:text-[#f47b20]"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}

        <div
          ref={viewportRef}
          dir="rtl"
          onMouseEnter={() => (cur.current.hover = true)}
          onMouseLeave={() => (cur.current.hover = false)}
          onFocus={() => (cur.current.focus = true)}
          onBlur={() => (cur.current.focus = false)}
          className="min-w-0 flex-1"
          style={{ position: "relative", width: "100%" }}
        >
          <div
            ref={clipRef}
            style={{
              width: `${occupiedWidth}px`,
              maxWidth: "100%",
              marginInline: "auto",
              overflow: "hidden",
            }}
          >
            <div ref={trackRef} style={trackStyle}>
              {slots.map((s) => (
                <div
                  key={s.key}
                  dir="rtl"
                  aria-hidden={s.clone ? true : undefined}
                  tabIndex={s.clone ? -1 : undefined}
                  className="rp-slide"
                  style={cardStyle}
                >
                  {s.node}
                </div>
              ))}
            </div>
          </div>
        </div>

        {showArrows && (
          <button
            type="button"
            aria-label="قبلی"
            onClick={() => moveBy(-1)}
            className="shrink-0 rounded-full border border-slate-200 bg-white p-2 text-[#1a2744] shadow-sm transition hover:border-[#f47b20] hover:text-[#f47b20]"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}
      </div>
    </section>
  )
}