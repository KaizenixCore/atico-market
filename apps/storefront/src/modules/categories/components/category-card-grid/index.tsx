import type { HttpTypes } from "@medusajs/types"
import { ArrowRight } from "lucide-react"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import CategoryRailCard from "../category-card"
import CategoryRailControl from "../category-rail/control"

/**
 * Category Card Rail (C3.5a-v3) — Compact centered category cards with meaningful icons.
 * Server Component — no client-side JavaScript.
 * Deterministic icon + accent mapping via category handle keywords.
 * No external images, no client-side JS, no fake images.
 */

type CategoryType = HttpTypes.StoreProductCategory

type CategoryCardGridProps = {
  /** Heading — "زیرمجموعه‌ها" for a direct-children rail; "دسته‌های مرتبط" for a leaf context rail. */
  title: string
  /** Cards to render — direct children, or the parent's direct children as siblings. */
  categories: CategoryType[]
  /** When set (leaf context), the matching card renders as the active, non-navigating item. */
  currentId?: string
  /** When set (leaf context), render a compact "بازگشت به {name}" control. */
  parentBack?: { name: string; handle: string }
}

export default function CategoryCardGrid({
  title,
  categories,
  currentId,
  parentBack,
}: CategoryCardGridProps) {
  if (!categories || categories.length === 0) return null

  return (
    <>
      {/* Compact parent-back control — leaf context only */}
      {parentBack && (
        <div className="mb-3 text-center small:hidden">
          <LocalizedClientLink
            href={`/categories/${parentBack.handle}`}
            aria-label={`بازگشت به ${parentBack.name}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-semibold text-slate-600 transition-colors duration-150 hover:border-primary-400/70 hover:bg-white hover:text-primary-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500 motion-reduce:transition-none"
            data-testid="category-parent-back"
          >
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            <span>بازگشت به {parentBack.name}</span>
          </LocalizedClientLink>
        </div>
      )}

      <CategoryRailControl title={title}>
        {/* Single row, never wraps; content-sized so the client scroller measures overflow */}
        <ul
          data-rail-scroll
          role="list"
          className="flex w-max flex-nowrap items-stretch gap-2.5 shrink-0"
        >
          {categories.map((c) => (
            <CategoryRailCard key={c.id} category={c} currentId={currentId} />
          ))}
        </ul>
      </CategoryRailControl>
    </>
  )
}