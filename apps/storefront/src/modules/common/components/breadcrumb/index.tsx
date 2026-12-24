import LocalizedClientLink from "../localized-client-link"

export type BreadcrumbItem = { label: string; href?: string }

/**
 * Shared breadcrumb (Server Component).
 *
 * - items with an href → LocalizedClientLink
 * - the LAST item is always a plain <span aria-current="page"> (href ignored)
 * - empty / single-item input → null (render nothing)
 * - semantic <nav> > <ol> > <li>, optional RTL-friendly chevron separator
 * - className mirrors the existing category-page breadcrumb so swapping it in
 *   later changes nothing visually.
 *
 * separator: "none" (default, gap-only — matches current category page) | "chevron"
 */
export default function Breadcrumb({
  items,
  className,
  separator = "none",
}: {
  items: BreadcrumbItem[]
  className?: string
  separator?: "none" | "chevron"
}) {
  if (!items || items.length < 2) return null

  const lastIndex = items.length - 1

  return (
    <nav
      aria-label="مسیر ناوبری"
      className={
        className ??
        "flex items-center flex-wrap gap-x-1 text-sm text-slate-500 mb-4"
      }
    >
      <ol className="flex flex-wrap items-center gap-x-1">
        {items.map((item, i) => {
          const isLast = i === lastIndex
          return (
            <li key={i} className="flex items-center gap-x-1">
              {isLast ? (
                <span aria-current="page" className="font-bold text-slate-800">
                  {item.label}
                </span>
              ) : item.href ? (
                <LocalizedClientLink
                  href={item.href}
                  className="hover:text-orange-600"
                >
                  {item.label}
                </LocalizedClientLink>
              ) : (
                <span>{item.label}</span>
              )}
              {!isLast && separator === "chevron" && (
                <span aria-hidden="true" className="select-none text-slate-300">
                  ‹
                </span>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
