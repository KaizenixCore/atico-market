import type { HttpTypes } from "@medusajs/types"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import { ACCENTS, findFamily, pickAccent } from "../lib/category-visual"

/**
 * S1-R1 — shared single category card (server) used by both rails.
 * Borderless & lightweight: no outer border, no heavy shadow, no large panel.
 * Focus-visible ring appears only during keyboard focus.
 * Deterministic icon + accent via the shared category-visual helpers.
 */
export default function CategoryRailCard({
  category,
  currentId,
}: {
  category: HttpTypes.StoreProductCategory
  currentId?: string
}) {
  const isCurrent = currentId !== undefined && category.id === currentId
  const family = findFamily(category.handle || category.id)
  const accent = pickAccent(ACCENTS[family.accent], category.handle || category.id)

  const shell =
    "group flex h-full w-full flex-col items-center rounded-2xl p-2.5 small:p-3 transition-[transform,background-color,color] duration-150 ease-out motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500"

  return (
    <li className="w-[112px] shrink-0 snap-start small:w-[140px]">
      {isCurrent ? (
        /* Active item — non-navigating content (no pointless same-page navigation).
           Borderless: light brand-tint bg + restrained bottom accent bar (RTL-left),
           never a thick outer ring/border. */
        <div
          aria-current="page"
          data-testid="category-card-current"
          className={`${shell} relative bg-primary-50`}
        >
          <div
            className={`mx-auto flex h-9 w-9 items-center justify-center rounded-xl ${accent.bg} ring-1 ring-primary-500/25`}
          >
            <family.Icon className={`h-5 w-5 ${accent.text}`} aria-hidden="true" />
          </div>
          <p className="mt-1.5 line-clamp-2 min-h-[2rem] text-center text-[12px] font-semibold leading-[1.45] text-primary-800 small:text-[13px]">
            {category.name}
          </p>
          <span
            aria-hidden="true"
            className="absolute inset-x-3 bottom-1.5 h-0.5 rounded-full bg-gradient-to-r from-[#f47b20] to-[#e06b15]"
          />
        </div>
      ) : (
        <LocalizedClientLink
          href={`/categories/${category.handle}`}
          data-testid="category-card"
          className={`${shell} hover:-translate-y-0.5 hover:bg-primary-50/60`}
        >
          <div
            className={`mx-auto flex h-9 w-9 items-center justify-center rounded-xl ${accent.bg}`}
          >
            <family.Icon className={`h-5 w-5 ${accent.text}`} aria-hidden="true" />
          </div>
          <p className="mt-1.5 line-clamp-2 min-h-[2rem] text-center text-[12px] font-semibold leading-[1.45] text-slate-800 transition-colors duration-150 group-hover:text-primary-700 motion-reduce:transition-none small:text-[13px]">
            {category.name}
          </p>
        </LocalizedClientLink>
      )}
    </li>
  )
}