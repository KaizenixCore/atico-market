import React from "react"

export interface ProductRibbonProps {
  /**
   * The badge to render. When null, nothing is rendered (no ribbon).
   */
  badge: { key: string; label: string; color: string } | null
  className?: string
  /**
   * Size variant. "md" is the default (product gallery / detail page).
   * "sm" is a compact variant for small product cards in listings.
   */
  size?: "sm" | "md"
}

const PRESET_KEYS = ["sale", "new", "bestseller", "trending"]

/** Preset gradient classes (main color → ~15% darker), matching the admin. */
const PRESET_GRADIENTS: Record<string, string> = {
  sale: "linear-gradient(135deg, #ef4444, #dc2626)",
  new: "linear-gradient(135deg, #22c55e, #16a34a)",
  bestseller: "linear-gradient(135deg, #f59e0b, #d97706)",
  trending: "linear-gradient(135deg, #8b5cf6, #7c3aed)",
}

/**
 * Darken a "#rrggbb" hex color by the given percentage (0–100).
 * Falls back to the original color on any parse failure.
 */
function darken(hex: string, percent: number): string {
  const match = /^#?([0-9a-fA-F]{6})$/.exec(hex)
  if (!match) return hex
  const num = parseInt(match[1], 16)
  const factor = 1 - percent / 100
  const r = Math.max(0, Math.min(255, Math.round(((num >> 16) & 0xff) * factor)))
  const g = Math.max(0, Math.min(255, Math.round(((num >> 8) & 0xff) * factor)))
  const b = Math.max(0, Math.min(255, Math.round((num & 0xff) * factor)))
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`
}

/** Tiny inline icon shown before the label — no icon library, no bundle cost. */
function BadgeIcon({ type }: { type: string }) {
  if (type === "sale") return <span className="text-[10px] leading-none">٪</span>
  if (type === "new")
    return (
      <span className="h-[5px] w-[5px] rounded-full bg-white/95 animate-badge-dot-pulse" />
    )
  if (type === "bestseller") return <span className="text-[10px] leading-none">★</span>
  if (type === "trending") return <span className="text-[10px] leading-none">↗</span>
  return null
}

/**
 * Product Ribbon — a premium badge pinned to the top-RIGHT corner of the
 * product image (RTL-friendly). Tailwind-based storefront copy of the admin
 * ribbon (Phase B design), with no cross-app imports.
 */
export function ProductRibbon({ badge, className, size = "md" }: ProductRibbonProps) {
  if (!badge) return null

  const isPreset = PRESET_KEYS.includes(badge.key)
  const background = isPreset
    ? PRESET_GRADIENTS[badge.key]
    : `linear-gradient(135deg, ${badge.color}, ${darken(badge.color, 15)})`

  const isSm = size === "sm"

  return (
    <span
      className={
        "absolute top-2 right-2 z-10 inline-flex max-w-[40%] items-center gap-1 " +
        "rounded-tl-md rounded-tr-md rounded-bl-2xl " +
        (isSm ? "px-2 py-0.5 text-[9px]" : "px-2.5 py-1 text-[11px]") +
        " font-bold tracking-wide text-white " +
        "shadow-[0_2px_8px_rgba(0,0,0,0.18),0_1px_2px_rgba(0,0,0,0.1)] " +
        "backdrop-blur-sm border border-white/20 " +
        "animate-badge-in hover:scale-105 transition-transform " +
        (className || "")
      }
      style={{ background, textShadow: "0 1px 1px rgba(0,0,0,0.15)" }}
    >
      <BadgeIcon type={badge.key} />
      <span
        className={
          "overflow-hidden text-ellipsis whitespace-nowrap " +
          (isSm ? "max-w-[80px]" : "max-w-[110px]")
        }
      >
        {badge.label}
      </span>
    </span>
  )
}
