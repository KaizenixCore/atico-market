import type { ComponentType } from "react"
import {
  Tv,
  WashingMachine,
  UtensilsCrossed,
  Microwave,
  GlassWater,
  Refrigerator,
  ChefHat,
  CupSoda,
  Headphones,
  LayoutGrid,
} from "lucide-react"

/**
 * Shared, deterministic category visual language (icons + accents) used by both
 * the C3.5a-v3 CategoryCardGrid and the C4.2 QuickCategoryRail so the storefront
 * keeps one coherent hierarchy look without duplicating logic.
 * Server-safe — pure, no client state, no external images.
 */

export type IconComponent = ComponentType<{ className?: string }>
export type Accent = { bg: string; text: string }

/** Static class strings (Tailwind-safe). */
export const ACCENTS: Record<string, Accent[]> = {
  violet: [{ bg: "bg-violet-500/10", text: "text-violet-600" }],
  indigo: [{ bg: "bg-indigo-500/10", text: "text-indigo-600" }],
  blue: [{ bg: "bg-blue-500/10", text: "text-blue-600" }],
  sky: [{ bg: "bg-sky-500/10", text: "text-sky-600" }],
  cyan: [{ bg: "bg-cyan-500/10", text: "text-cyan-600" }],
  teal: [{ bg: "bg-teal-500/10", text: "text-teal-600" }],
  emerald: [{ bg: "bg-emerald-500/10", text: "text-emerald-600" }],
  amber: [{ bg: "bg-amber-500/10", text: "text-amber-600" }],
  orange: [{ bg: "bg-orange-500/10", text: "text-orange-600" }],
  rose: [{ bg: "bg-rose-500/10", text: "text-rose-600" }],
  slate: [{ bg: "bg-slate-500/10", text: "text-slate-600" }],
}

/** Family → (keyword hits) → icon + accent family. Deterministic, keyword-based. */
export type Family = { keys: string[]; Icon: IconComponent; accent: string }

export const FAMILIES: Family[] = [
  { keys: ["tv", "television", "oled", "qled", "mini-led"], Icon: Tv, accent: "violet" },
  { keys: ["washing", "washer"], Icon: WashingMachine, accent: "blue" },
  { keys: ["dishwasher", "dish"], Icon: UtensilsCrossed, accent: "amber" },
  { keys: ["microwave"], Icon: Microwave, accent: "emerald" },
  { keys: ["dispenser", "water-", "beverage", "drink"], Icon: GlassWater, accent: "sky" },
  { keys: ["refrigerator", "fridge", "freezer"], Icon: Refrigerator, accent: "cyan" },
  { keys: ["air-fryer", "fryer", "cooking"], Icon: ChefHat, accent: "orange" },
  { keys: ["blender", "processor", "kitchen"], Icon: CupSoda, accent: "amber" },
  { keys: ["audio", "headphone", "speaker"], Icon: Headphones, accent: "rose" },
]

export function findFamily(handle: string): Family {
  const lower = (handle || "").toLowerCase()
  for (const f of FAMILIES) if (f.keys.some((k) => lower.includes(k))) return f
  return { keys: [], Icon: LayoutGrid, accent: "slate" }
}

export function pickAccent(list: Accent[], handle: string): Accent {
  let sum = 0
  for (let i = 0; i < handle.length; i++) sum += handle.charCodeAt(i)
  return list[sum % list.length]
}