"use client"

import { RefObject, useEffect, useRef, useState } from "react"
import { FocusEvent as ReactFocusEvent, KeyboardEvent as ReactKeyboardEvent } from "react"
import { usePathname } from "next/navigation"

export type UseHoverIntentOptions = {
  /** hover-open delay after the pointer enters the wrapper (default 80ms). */
  openDelay?: number
  /** close delay after the pointer leaves the wrapper (default 160ms). */
  closeDelay?: number
  /** how long the panel stays MOUNTED after closing so the exit transition can
   *  animate (default 125ms). While mounted-but-leaving the panel is still
   *  hit-testable, so re-entering aborts the close. */
  leaveMountMs?: number
  /** close on route/pathname change (default true). */
  closeOnPathnameChange?: boolean
  /** the trigger element; used to return focus after Escape closes. */
  triggerRef?: RefObject<HTMLElement>
  onOpen?: () => void
  onClose?: () => void
}

export type HoverIntent = {
  /** single source of truth — is the panel visibly open/expanded. */
  open: boolean
  /** is the panel mounted & interactive (stays true through the exit animation). */
  showPanel: boolean
  /** is the panel in the exit-animation phase. */
  leaving: boolean
  /** is the pointer currently inside the wrapper. */
  hovered: boolean
  /** the wrapper element ref — bind `ref` AND `bindWrapper` on the element that
   *  contains BOTH the trigger and the panel. */
  containerRef: RefObject<HTMLDivElement>
  bindWrapper: {
    onMouseEnter: () => void
    onMouseLeave: () => void
    onPointerEnter: () => void
    onPointerLeave: () => void
  }
  /** immediate open (click/touch/auto-open while hovering). */
  openNow: () => void
  /** immediate close (Escape, blur, route change, outside tap, authoritative hover-off). */
  closeNow: () => void
  /** open now, then auto-close after durationMs UNLESS the pointer is inside the
   *  wrapper at that moment (used by the cart's add-to-cart feedback). Any hover
   *  enter/leave replaces this timer, so an explicit hover-off always wins. */
  openTransient: (durationMs: number) => void
  handleTriggerClick: () => void
  handleTriggerKeyDown: (e: ReactKeyboardEvent<HTMLElement>) => void
  handleTriggerFocus: (e: ReactFocusEvent<HTMLElement>) => void
  /** register an additional element that counts as "inside" for outside-tap
   *  detection (e.g. a portal-mounted mobile sheet). */
  registerExtraContain: (ref: RefObject<HTMLDivElement>) => void
}

/**
 * Shared hover-intent logic, extracted from the account/user menu (HEADER-UI-5..10)
 * so the cart popover behaves IDENTICALLY (HEADER-UI-11).
 *
 * Guarantees:
 *  - ONE open state, ONE pending timer: every event clears the pending action of
 *    the opposite direction before scheduling its own, so orphan timers are
 *    impossible and an explicit hover-off always wins over a stale open/auto-open.
 *  - enter/leave/pointer events are bound on the WRAPPER that contains both the
 *    trigger and the panel, so trigger→gap→panel travel never closes the panel.
 *  - re-entering while the panel is in its exit-animation aborts the close.
 *  - closes on: Escape, Tab-out, window blur, route change, outside pointerdown.
 *  - unmount cleanup clears the single timer.
 *  - touch devices: hover is disabled, click toggles, outside tap closes.
 *  - keyboard: Enter/Space toggles, ArrowDown opens, focus-visible opens.
 */
export function useHoverIntent(options: UseHoverIntentOptions = {}): HoverIntent {
  const {
    openDelay = 80,
    closeDelay = 160,
    leaveMountMs = 125,
    closeOnPathnameChange = true,
    triggerRef,
    onOpen,
    onClose,
  } = options

  const containerRef = useRef<HTMLDivElement>(null)
  const extraContainRefs = useRef<RefObject<HTMLDivElement>[]>([])

  const [open, setOpen] = useState(false)
  const [showPanel, setShowPanel] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [hovered, setHovered] = useState(false)

  const openRef = useRef(false)
  const showRef = useRef(false)
  const hoveredRef = useRef(false)

  // ONE pending timer, ever. schedule() replaces the previous one.
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const schedule = (ms: number, fn: () => void) => {
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      timerRef.current = null
      try {
        fn()
      } catch {
        /* event handlers must never crash the page */
      }
    }, ms)
  }
  const cancel = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }

  useEffect(() => () => cancel(), [])

  const commitOpen = () => {
    setLeaving(false)
    setShowPanel(true)
    setOpen(true)
    openRef.current = true
    showRef.current = true
    try {
      onOpen?.()
    } catch {
      /* noop */
    }
  }

  const finishClose = () => {
    timerRef.current = null
    setLeaving(false)
    setShowPanel(false)
    setOpen(false)
    openRef.current = false
    showRef.current = false
    try {
      onClose?.()
    } catch {
      /* noop */
    }
  }

  const beginClose = () => {
    if (!showRef.current) return
    setLeaving(true)
    schedule(leaveMountMs, finishClose)
  }

  const openNow = () => {
    cancel()
    commitOpen()
  }

  const closeNow = () => {
    cancel()
    beginClose()
  }

  const openTransient = (durationMs: number) => {
    cancel()
    commitOpen()
    schedule(durationMs, () => {
      // An explicit hover-off (pointer not inside) outranks the transient.
      if (!hoveredRef.current) closeNow()
    })
  }

  const handleTriggerClick = () => {
    if (openRef.current) closeNow()
    else openNow()
  }

  const handleTriggerKeyDown = (e: ReactKeyboardEvent<HTMLElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault()
      if (openRef.current) closeNow()
      else openNow()
    } else if (e.key === "ArrowDown" && !openRef.current) {
      e.preventDefault()
      openNow()
    }
  }

  const handleTriggerFocus = (e: ReactFocusEvent<HTMLElement>) => {
    try {
      if (e.target && (e.target as Element).matches?.(":focus-visible")) openNow()
    } catch {
      /* focus-visible may be unsupported */
    }
  }

  // Touch devices: no hover-intent (click-to-toggle only). Desktop browsers get
  // hover-intent. Some runtimes ship a broken matchMedia returning `false` for
  // every query — only TRUST a positive response, otherwise fall back to the
  // well-established ontouchstart heuristic.
  const hoverIntent = (() => {
    if (typeof window === "undefined") return false
    if (typeof window.matchMedia === "function") {
      try {
        if (window.matchMedia("(hover: hover) and (pointer: fine)").matches === true)
          return true
      } catch {
        /* fall through to heuristic */
      }
    }
    return !("ontouchstart" in window)
  })()

  const scheduleOpen = () => {
    if (!hoverIntent) return
    setHovered(true)
    hoveredRef.current = true
    schedule(openDelay, commitOpen)
  }
  const scheduleClose = () => {
    if (!hoverIntent) return
    setHovered(false)
    hoveredRef.current = false
    schedule(closeDelay, beginClose)
  }

  const registerExtraContain = (ref: RefObject<HTMLDivElement>) => {
    extraContainRefs.current.push(ref)
  }

  // Route changes close the popover (both components, same hook).
  const pathname = usePathname()
  const prevPathname = useRef(pathname)
  useEffect(() => {
    if (!closeOnPathnameChange) return
    if (prevPathname.current !== pathname) {
      prevPathname.current = pathname
      closeNow()
    }
  }, [pathname, closeOnPathnameChange])

  // Escape closes + refocuses the trigger; Tab-out closes while open.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!openRef.current) return
      if (e.key === "Escape") {
        e.preventDefault()
        closeNow()
        triggerRef?.current?.focus()
        return
      }
      if (e.key === "Tab") {
        closeNow()
        return
      }
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [triggerRef])

  // Close when the window loses focus.
  useEffect(() => {
    const onBlur = () => closeNow()
    window.addEventListener("blur", onBlur)
    return () => window.removeEventListener("blur", onBlur)
  }, [])

  // Close on outside pointerdown (desktop + touch).
  useEffect(() => {
    const handlePointerDown = (event: PointerEvent | MouseEvent | TouchEvent) => {
      if (!showRef.current) return
      const target = event.target as Node
      if (containerRef.current?.contains(target)) return
      if (extraContainRefs.current.some((r) => r.current?.contains(target))) return
      closeNow()
    }
    document.addEventListener("pointerdown", handlePointerDown as EventListener)
    return () =>
      document.removeEventListener("pointerdown", handlePointerDown as EventListener)
  }, [])

  return {
    open,
    showPanel,
    leaving,
    hovered,
    containerRef,
    bindWrapper: {
      onMouseEnter: scheduleOpen,
      onMouseLeave: scheduleClose,
      onPointerEnter: scheduleOpen,
      onPointerLeave: scheduleClose,
    },
    openNow,
    closeNow,
    openTransient,
    handleTriggerClick,
    handleTriggerKeyDown,
    handleTriggerFocus,
    registerExtraContain,
  }
}

export default useHoverIntent
