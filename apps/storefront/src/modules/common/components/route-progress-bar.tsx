"use client"

import { useEffect, useRef } from "react"
import { usePathname } from "next/navigation"

/**
 * G54-C — Digikala-style route transition indicator (top bar).
 *
 * WHY IT IS IMPERATIVE: the App Router dispatches navigation as a React
 * transition, so a setState from the same click can commit AFTER the route has
 * already landed (measured: arrival at 305 ms, state update afterwards) — the
 * bar would then appear *after* the page. Toggling classes on a stable 3px
 * element paints in the click's own frame and costs nothing while idle.
 *
 * WHY IT DOES NOT PATCH history.pushState: Next 15.5 calls pushState through a
 * reference captured before hydration, so a late patch is bypassed (verified:
 * the call happens but not through the patched function). Instead:
 *   • Trigger A — the Navigation API (`window.navigation`, Chrome/Edge):
 *     `navigate` fires for the router's same-document pushState navigations and
 *     for back/forward; `replace`/`reload` are ignored so search-param-only
 *     updates (sort/filter/URL normalisation) never flick the bar.
 *   • Trigger B — capture-phase click on internal links (covers browsers without
 *     the Navigation API). Filters: left button, no modifier keys, same origin,
 *     no target=_blank/download, and the destination must actually differ.
 *
 * COMPLETION: `usePathname()` advances only when the new segment commits, so the
 * pathname effect = arrival → the bar fills and fades out.
 *
 * GUARDS: no loader on the initial load (nothing navigates); a 1.5 s
 * "did the URL actually change?" check discards a click that did not navigate;
 * a trailing pushState within 300 ms of an arrival is ignored; a 6 s cap bounds
 * a cancelled navigation. Never in layout flow (fixed, 3 px, pointer-events:
 * none, aria-hidden, opacity 0 while idle) → cannot shift or block anything.
 */
export default function RouteProgressBar() {
  const barRef = useRef<HTMLDivElement | null>(null)
  const pathname = usePathname()
  const prevPath = useRef(pathname)
  const landedAt = useRef(0)
  const timers = useRef<{
    hide?: ReturnType<typeof setTimeout>
    cap?: ReturnType<typeof setTimeout>
    verify?: ReturnType<typeof setTimeout>
  }>({})

  const finish = () => {
    const el = barRef.current
    if (!el) return
    landedAt.current = Date.now()
    if (timers.current.cap) clearTimeout(timers.current.cap)
    if (timers.current.verify) clearTimeout(timers.current.verify)
    el.classList.remove("atico-route-bar--start")
    el.classList.add("atico-route-bar--done")
    if (timers.current.hide) clearTimeout(timers.current.hide)
    timers.current.hide = setTimeout(
      () => barRef.current?.classList.add("atico-route-bar--hidden"),
      480
    )
  }

  const show = () => {
    const el = barRef.current
    if (!el) return
    // Ignore a trailing pushState right after landing on a page.
    if (Date.now() - landedAt.current < 300) return
    if (timers.current.hide) clearTimeout(timers.current.hide)
    if (timers.current.cap) clearTimeout(timers.current.cap)
    if (timers.current.verify) clearTimeout(timers.current.verify)
    el.classList.remove(
      "atico-route-bar--done",
      "atico-route-bar--hidden",
      "atico-route-bar--start"
    )
    void el.offsetWidth // restart the grow animation
    el.classList.add("atico-route-bar--start")
    // If the address never changed, the click was not a navigation (or the
    // router cancelled it) → stop pretending something is loading.
    const at = `${location.pathname}${location.search}`
    timers.current.verify = setTimeout(() => {
      if (`${location.pathname}${location.search}` === at) finish()
    }, 1500)
    timers.current.cap = setTimeout(finish, 6000)
  }

  // Arrival — the committed route.
  useEffect(() => {
    if (prevPath.current === pathname) return
    prevPath.current = pathname
    finish()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])

  // Departure — navigation triggers.
  useEffect(() => {
    /* eslint-disable @typescript-eslint/no-explicit-any */
    const nav = (window as any).navigation
    const onNavigate = (e: any) => {
      const type = e?.navigationType
      if (type === "push" || type === "traverse") show()
    }
    nav?.addEventListener?.("navigate", onNavigate)

    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const anchor = (e.target as Element | null)?.closest?.("a")
      if (!anchor) return
      const target = anchor.getAttribute("target")
      if (target && target !== "_self") return
      if (anchor.hasAttribute("download")) return
      const href = anchor.getAttribute("href")
      if (!href || href.startsWith("#")) return
      let url: URL
      try {
        url = new URL(href, location.href)
      } catch {
        return
      }
      if (url.origin !== location.origin) return
      if (url.pathname === location.pathname && url.search === location.search) return
      show()
    }
    document.addEventListener("click", onClick, true)

    const onPop = () => show()
    window.addEventListener("popstate", onPop)

    return () => {
      nav?.removeEventListener?.("navigate", onNavigate)
      document.removeEventListener("click", onClick, true)
      window.removeEventListener("popstate", onPop)
      if (timers.current.hide) clearTimeout(timers.current.hide)
      if (timers.current.cap) clearTimeout(timers.current.cap)
      if (timers.current.verify) clearTimeout(timers.current.verify)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div
      ref={barRef}
      aria-hidden="true"
      className="atico-route-bar atico-route-bar--hidden"
    />
  )
}
