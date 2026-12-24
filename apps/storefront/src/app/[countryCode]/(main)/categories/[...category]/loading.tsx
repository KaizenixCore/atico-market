/**
 * G54-C — category route skeleton.
 *
 * Streams while the category segment loads (client navigations included).
 * Geometry mirrors the real page 1:1: same outer `content-container` / `py-6`
 * flex shell, same breadcrumb row, same category rail, and the listing's own
 * `flex flex-col small:flex-row gap-6 py-4` + `aside w-60` + the exact product
 * grid `grid-cols-2 small:grid-cols-3 medium:grid-cols-4 gap-x-6 gap-y-8`.
 * Grey boxes reuse the same pulse/bg tokens the listing already uses for its
 * own in-page loading state, so arrival causes no layout shift and no colour
 * change. No text, no spinner, no overlay — the header stays interactive.
 */
export default function CategoryLoading() {
  const cards = Array.from({ length: 8 })
  return (
    <div
      className="flex flex-col small:flex-row small:items-start py-6 content-container"
      aria-busy="true"
      aria-live="polite"
    >
      <div className="w-full">
        {/* Breadcrumb row (same height as the real <Breadcrumb>) */}
        <div className="flex items-center gap-2">
          <span className="h-4 w-28 animate-pulse rounded bg-slate-200" />
          <span className="h-4 w-16 animate-pulse rounded bg-slate-200" />
          <span className="h-4 w-20 animate-pulse rounded bg-slate-200" />
        </div>

        {/* Category rail (CategoryCardGrid) */}
        <div className="mt-4 mb-4 flex flex-wrap gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="flex items-center gap-2 rounded-xl border border-slate-100 bg-white p-2"
            >
              <span className="h-12 w-12 animate-pulse rounded-lg bg-slate-200" />
              <span className="h-4 w-16 animate-pulse rounded bg-slate-200" />
            </div>
          ))}
        </div>

        {/* Listing shell — identical to ProductListingPage's outer flex */}
        <div className="flex flex-col small:flex-row small:items-start gap-6 py-4">
          {/* Filter sidebar (desktop only, same w-60 + card chrome) */}
          <aside className="hidden small:block small:w-60 flex-shrink-0 rounded-xl border border-slate-100 bg-white p-4">
            <span className="block h-4 w-24 animate-pulse rounded bg-slate-200" />
            <span className="mt-3 block h-3 w-14 animate-pulse rounded bg-slate-200" />
            {Array.from({ length: 6 }).map((_, i) => (
              <span
                key={i}
                className="mt-3 block h-4 w-full animate-pulse rounded bg-slate-200"
              />
            ))}
          </aside>

          {/* Results column */}
          <div className="w-full min-w-0">
            {/* Sort/count bar */}
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-white p-3">
              <span className="h-4 w-24 animate-pulse rounded bg-slate-200" />
              <span className="h-9 w-40 animate-pulse rounded-xl bg-slate-200" />
            </div>

            {/* Product grid — same columns and gaps as the real <ul> */}
            <ul className="grid grid-cols-2 w-full small:grid-cols-3 medium:grid-cols-4 gap-x-6 gap-y-8">
              {cards.map((_, i) => (
                <li
                  key={i}
                  className="flex flex-col rounded-2xl border border-slate-100 bg-white p-3"
                >
                  <span className="h-[160px] w-full animate-pulse rounded-xl bg-slate-200" />
                  <span className="mt-3 h-4 w-full animate-pulse rounded bg-slate-200" />
                  <span className="mt-2 h-4 w-2/3 animate-pulse rounded bg-slate-200" />
                  <span className="mt-3 h-5 w-24 animate-pulse rounded bg-slate-200" />
                  <span className="mt-3 h-10 w-full animate-pulse rounded-xl bg-slate-200" />
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  )
}
