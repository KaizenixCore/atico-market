import type { HttpTypes } from "@medusajs/types"
import CategoryRailCard from "../category-card"
import CategoryRailControl from "../category-rail/control"

/**
 * Quick Category Rail (C4.2/S1-R1) — compact, server-rendered root-category rail
 * for the Store listing page. Single-row horizontal rail (never wraps) with
 * native overflow + scroll-snap; the client CategoryRailControl owns the heading
 * row, measured centering and the prev/next arrows.
 * Server Component for cards/links — progressive enhancement only.
 */
export default function QuickCategoryRail({
  categories,
}: {
  categories: HttpTypes.StoreProductCategory[]
}) {
  if (!categories || categories.length === 0) return null

  return (
    <CategoryRailControl title="دسته‌بندی‌های فروشگاه">
      {/* Single row, never wraps; content-sized so the client scroller measures overflow */}
      <ul
        data-rail-scroll
        role="list"
        data-testid="quick-category-rail"
        className="flex w-max flex-nowrap items-stretch gap-2.5 shrink-0"
      >
        {categories.map((c) => (
          <CategoryRailCard key={c.id} category={c} />
        ))}
      </ul>
    </CategoryRailControl>
  )
}