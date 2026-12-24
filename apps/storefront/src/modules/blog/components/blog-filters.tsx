"use client"

import { useEffect, useState } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Search, X } from "lucide-react"

/**
 * G48 — archive filter bar (search + sort) as a thin client widget.
 *
 * Every filter lives in the URL (shareable & indexable). The search input is
 * debounced 400ms then pushed to the router; both fields preserve every other
 * existing query param (category, page reset). The category chips are plain
 * <a> links rendered by the server view (no JS needed).
 */
export function BlogFilters({
  initialQ,
  initialSort,
  count,
}: {
  initialQ: string
  initialSort: "newest" | "oldest"
  count: number
}) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const router = useRouter()

  const [qInput, setQInput] = useState(initialQ)

  const pushParams = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams.toString())
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    if (next.get("q")) next.delete("page")
    router.replace(`${pathname}?${next.toString()}`)
  }

  // Debounce 400ms — the spec's exact value.
  useEffect(() => {
    const t = setTimeout(() => {
      const live = new URLSearchParams(searchParams.toString()).get("q") || ""
      if (qInput.trim() !== live) {
        pushParams({ q: qInput.trim() || null })
      }
    }, 400)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qInput])

  return (
    <div className="flex flex-col sm:flex-row gap-2.5 items-stretch" data-testid="blog-filters">
      <div className="relative flex-1 min-w-0">
        <Search className="h-4 w-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
        <input
          value={qInput}
          onChange={(e) => setQInput(e.target.value)}
          placeholder="جستجو در مقالات..."
          aria-label="جستجو در مقالات"
          data-testid="blog-search"
          className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-9 pl-4 text-sm text-slate-800 placeholder:text-slate-400 focus:ring-2 focus:border-indigo-400 focus:ring-indigo-500/20 outline-none"
        />
        {qInput && (
          <button
            onClick={() => {
              setQInput("")
              pushParams({ q: null })
            }}
            aria-label="پاک‌کردن جستجو"
            className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <select
        value={initialSort}
        onChange={(e) => pushParams({ sort: e.target.value, page: null })}
        aria-label="مرتب‌سازی"
        data-testid="blog-sort"
        className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-700 cursor-pointer outline-none focus:ring-2 focus:border-indigo-400 focus:ring-indigo-500/20"
      >
        <option value="newest">جدیدترین</option>
        <option value="oldest">قدیمی‌ترین</option>
      </select>

      <span className="hidden md:inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600 whitespace-nowrap">
        {count} مقاله
      </span>
    </div>
  )
}