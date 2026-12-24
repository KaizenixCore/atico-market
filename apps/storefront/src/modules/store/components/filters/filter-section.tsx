"use client"

import { ChevronDown } from "lucide-react"
import type { ReactNode } from "react"

/**
 * Shared collapsible filter section (accordion) used across the filter sidebar.
 *
 * - CSS-only animation (grid-template-rows 0fr → 1fr, ~200ms ease-out), no libs.
 * - Rotating chevron (rotate-180 when open), disabled under prefers-reduced-motion.
 * - a11y: aria-expanded + aria-controls on the trigger, focus-visible ring.
 */
export default function FilterSection({
  title,
  open,
  onToggle,
  bodyId,
  children,
}: {
  title: string
  open: boolean
  onToggle: () => void
  bodyId: string
  children: ReactNode
}) {
  return (
    <div className="mb-5">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={onToggle}
        className="flex w-full items-center justify-between text-xs font-bold text-slate-700 mb-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500"
      >
        <span>{title}</span>
        <ChevronDown
          aria-hidden="true"
          className={
            "h-3 w-3 text-slate-400 transition-transform duration-200 ease-out motion-reduce:transition-none " +
            (open ? "rotate-180" : "")
          }
        />
      </button>
      <div
        id={bodyId}
        className="grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none"
        style={{ gridTemplateRows: open ? "1fr" : "0fr" }}
      >
        <div className="min-h-0 overflow-hidden">{children}</div>
      </div>
    </div>
  )
}
