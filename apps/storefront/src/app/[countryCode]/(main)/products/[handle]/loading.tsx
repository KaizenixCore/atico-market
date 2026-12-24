/**
 * G54-C — product (PDP) route skeleton.
 *
 * Streams while the product segment loads. Mirrors the real template's outer
 * geometry exactly: same `<main>` surface, same `content-container py-4 md:py-6`,
 * same `flex flex-col gap-3 md:gap-4` rhythm, the same 12-column row
 * (`col-span-5` gallery / `col-span-7` info) and the same card chrome
 * (rounded-xl/md:rounded-2xl, border-slate-200, white). Grey boxes use the
 * pulse/bg tokens already used elsewhere on this page, so arrival shifts
 * nothing. No text, no spinner, no overlay — the header stays interactive.
 */
export default function ProductLoading() {
  const related = Array.from({ length: 4 })
  return (
    <main
      dir="rtl"
      className="min-h-screen bg-[#f8f5ef] pb-4 md:pb-4 lg:pb-0"
      aria-busy="true"
      aria-live="polite"
    >
      <section className="content-container py-4 md:py-6">
        <div className="flex flex-col gap-3 md:gap-4">
          {/* Breadcrumb row */}
          <div className="flex items-center gap-2">
            <span className="h-4 w-16 animate-pulse rounded bg-slate-200" />
            <span className="h-4 w-24 animate-pulse rounded bg-slate-200" />
            <span className="h-4 w-32 animate-pulse rounded bg-slate-200" />
          </div>

          {/* Row 1 — gallery (5/12) + product info (7/12) */}
          <div className="grid grid-cols-1 md:grid-cols-12 items-stretch gap-3 md:gap-4">
            <div className="col-span-full flex h-full min-h-0 flex-col md:col-span-5">
              <aside className="flex h-full w-full min-h-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white p-3 shadow-sm md:rounded-2xl md:border-gray-100">
                <span className="h-[320px] w-full animate-pulse rounded-xl bg-slate-200 md:h-[420px]" />
                <div className="mt-3 flex gap-2">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <span
                      key={i}
                      className="h-14 w-14 animate-pulse rounded-lg bg-slate-200"
                    />
                  ))}
                </div>
              </aside>
            </div>

            <div className="col-span-full md:col-span-7">
              <div className="flex h-full flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 md:rounded-2xl">
                <span className="h-5 w-3/4 animate-pulse rounded bg-slate-200" />
                <span className="h-5 w-1/2 animate-pulse rounded bg-slate-200" />
                <span className="h-3 w-32 animate-pulse rounded bg-slate-200" />
                <span className="mt-1 h-8 w-40 animate-pulse rounded bg-slate-200" />
                <span className="h-11 w-full animate-pulse rounded-xl bg-slate-200" />
                <div className="mt-1 grid grid-cols-3 gap-2">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <span
                      key={i}
                      className="h-14 animate-pulse rounded-xl bg-slate-200"
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Row 2 — purchase card (5/12) + insights card (7/12) */}
          <div className="grid grid-cols-1 md:grid-cols-12 items-stretch gap-3 md:gap-4">
            <div className="col-span-full md:col-span-5">
              <div className="rounded-xl border border-slate-200 bg-white p-4 md:rounded-2xl">
                <span className="block h-4 w-28 animate-pulse rounded bg-slate-200" />
                <span className="mt-3 block h-10 w-full animate-pulse rounded-xl bg-slate-200" />
                <span className="mt-3 block h-4 w-3/4 animate-pulse rounded bg-slate-200" />
              </div>
            </div>
            <div className="col-span-full md:col-span-7">
              <div className="rounded-xl border border-slate-200 bg-white p-4 md:rounded-2xl">
                <span className="block h-4 w-32 animate-pulse rounded bg-slate-200" />
                {Array.from({ length: 4 }).map((_, i) => (
                  <span
                    key={i}
                    className="mt-3 block h-4 w-full animate-pulse rounded bg-slate-200"
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Specifications tabs */}
          <div className="flex gap-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <span
                key={i}
                className="h-10 w-28 animate-pulse rounded-xl bg-slate-200"
              />
            ))}
          </div>

          {/* Related products row — same grid contract as the listings */}
          <ul className="grid grid-cols-2 w-full small:grid-cols-3 medium:grid-cols-4 gap-x-6 gap-y-8">
            {related.map((_, i) => (
              <li
                key={i}
                className="flex flex-col rounded-2xl border border-slate-100 bg-white p-3"
              >
                <span className="h-[160px] w-full animate-pulse rounded-xl bg-slate-200" />
                <span className="mt-3 h-4 w-full animate-pulse rounded bg-slate-200" />
                <span className="mt-2 h-5 w-24 animate-pulse rounded bg-slate-200" />
              </li>
            ))}
          </ul>
        </div>
      </section>
    </main>
  )
}
