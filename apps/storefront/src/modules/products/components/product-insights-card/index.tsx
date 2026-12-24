"use client"

import { HttpTypes } from "@medusajs/types"
import {
  StrengthsWeaknessesBody,
  hasStrengthsWeaknesses,
} from "@modules/products/components/strengths-weaknesses-card"
import {
  FeaturesBody,
  hasFeatures,
} from "@modules/products/components/features-card"

type ProductInsightsCardProps = {
  product?: HttpTypes.StoreProduct
}

/**
 * G43 — the right column keeps ONE outer frame (the "shell") and now holds two
 * visually separate inner sections, both using the standard inner-section skin
 * `rounded-xl border border-gray-100 bg-gray-50/60 p-3` and separated by the
 * frame's own `gap-3`:
 *   section 1 → نقاط قوت | نقاط ضعف   (1 col on mobile, 2 cols from md,
 *                                       at most 5 items per list)
 *   section 2 → ویژگی‌های اصلی        (flex-1 → absorbs the leftover height)
 *
 * The old hand-made `h-px bg-slate-100` divider between the two sections is
 * gone. The frame is `h-full flex flex-col gap-3`, so the card matches the
 * purchase card height (the row uses items-stretch) and any slack is spread
 * INSIDE the frames via the `flex-1` last section.
 *
 * Both bodies are IMPORTED frameless from their own files (never copied), so
 * the standalone StrengthsWeaknessesCard / FeaturesCard stay intact for other
 * callers. Returns null when the product has neither section: the template's
 * g40ShowRightCol logic then renders the purchase card full width.
 */
export default function ProductInsightsCard({ product }: ProductInsightsCardProps) {
  const hasSW = hasStrengthsWeaknesses(product)
  const hasFeaturesData = hasFeatures(product)

  if (!hasSW && !hasFeaturesData) return null

  return (
    <div
      className="flex h-full flex-col gap-3 rounded-2xl border border-gray-100 bg-white p-3 md:p-3.5 shadow-sm"
      dir="rtl"
      data-testid="product-insights-card"
    >
      {hasSW && (
        <section
          className="rounded-xl border border-gray-100 bg-gray-50/60 p-3"
          data-testid="insights-section-sw"
        >
          {/* 1 col on mobile, 2 cols from md. The imported body renders the
              «نقاط قوت | نقاط ضعف» blocks itself, so it is kept full width
              (`md:[&>*]:col-span-full`) and the ≥6th item of every list inside
              the section is capped at 5 items (`.slice(0, 5)` equivalent). */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:[&>*]:col-span-full [&_li:nth-child(n+6)]:hidden">
            <StrengthsWeaknessesBody product={product} />
          </div>
        </section>
      )}

      {hasFeaturesData && (
        <section
          className="flex-1 rounded-xl border border-gray-100 bg-gray-50/60 p-3"
          data-testid="insights-section-features"
        >
          <FeaturesBody product={product} />
        </section>
      )}
    </div>
  )
}
