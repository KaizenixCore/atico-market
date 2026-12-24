"use client"

import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useCallback, useEffect, useMemo, useState } from "react"
import ProductCardBody from "@modules/products/components/product-preview/product-card-body"
import { HttpTypes } from "@medusajs/types"
import { legacyToE3 } from "@lib/store/store/url-adapter"
import FilterSection from "@modules/store/components/filters/filter-section"
import PriceFilter from "@modules/store/components/filters/price-filter"
import { PriceRange, priceRangeAria } from "@modules/store/components/price-range"
import type { ReactNode } from "react"
import { SlidersHorizontal, X } from "lucide-react"
import { getPublicBackendUrl } from "@lib/public-urls"

type FacetValue = { id: string; value: string; count: number }
type FacetAttr = { id: string; name: string; values: FacetValue[] }
type Facets = {
  price_range: { min: number; max: number } | null
  brands: { value: string; count: number }[]
  attributes: FacetAttr[]
}

export type ListingScope =
  | { type: "all"; handle?: never }
  | { type: "category" | "brand"; handle?: string }

export default function ProductListingPage({
  scope = { type: "all" },
  title = "همه محصولات",
  description,
  region,
  initialTotal = 0,
}: {
  scope?: ListingScope
  title?: string
  description?: string
  region: HttpTypes.StoreRegion
  initialTotal?: number
}) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const [facets, setFacets] = useState<Facets | null>(null)
  const [products, setProducts] = useState<HttpTypes.StoreProduct[] | null>(null)
  const [total, setTotal] = useState(initialTotal ?? 0)
  const [loading, setLoading] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [hasMountedRef] = useState({ current: false })
  useEffect(() => {
    hasMountedRef.current = true
  }, [hasMountedRef])
  // refetchِ واقعی بعد از mount — در اولین رندر (سرور و کلاینت یکسان) اسکلتون نمایش داده نمی‌شود
  const isRefetching = loading && hasMountedRef.current
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    brand: true,
    price: true,
    attrs: true,
    toggles: true,
  })

  // قفل اسکرول body + بستن با Esc وقتی bottom-sheet باز است
  useEffect(() => {
    if (!drawerOpen) return
    document.body.style.overflow = "hidden"
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawerOpen(false)
    window.addEventListener("keydown", onKey)
    return () => {
      document.body.style.overflow = ""
      window.removeEventListener("keydown", onKey)
    }
  }, [drawerOpen])

  // ── C3.3: آکاردئون‌های per-attribute + سرچ داخلی client-side + localStorage ──
  const attrStateKey = `filter-accordion-state:${scope.type === "category" ? scope.handle ?? "all" : "all"}`
  const [attrOpen, setAttrOpen] = useState<Record<string, boolean>>({})
  const [attrSearch, setAttrSearch] = useState<Record<string, string>>({})

  // پیش‌فرض: attribute‌های دارای فیلتر فعال باز، بقیه بسته؛ سپس overlay از localStorage
  const attrIdsKey = facets?.attributes?.map((a) => a.id).join(",") ?? ""
  useEffect(() => {
    if (!facets?.attributes) return
    const defaults: Record<string, boolean> = {}
    facets.attributes.forEach((a) => {
      defaults[a.id] = a.values.some((v) => attrs.includes(v.id))
    })
    let saved: Record<string, boolean> | null = null
    try {
      const raw = window.localStorage.getItem(attrStateKey)
      if (raw) saved = JSON.parse(raw) as Record<string, boolean>
    } catch {
      saved = null
    }
    const merged: Record<string, boolean> = {}
    Object.keys(defaults).forEach((id) => {
      merged[id] = saved && typeof saved[id] === "boolean" ? saved[id] : defaults[id]
    })
    setAttrOpen(merged)
    setAttrSearch({})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attrIdsKey, attrStateKey])

  const toggleAttr = (id: string) => {
    const next = { ...attrOpen, [id]: !attrOpen[id] }
    setAttrOpen(next)
    try {
      window.localStorage.setItem(attrStateKey, JSON.stringify(next))
    } catch {
      /* localStorage در دسترس نیست — پیش‌فرض کافی است */
    }
  }
  const setAttrSearchValue = (id: string, q: string) =>
    setAttrSearch((prev) => ({ ...prev, [id]: q }))

  // ── Canonical E3 state via the url adapter (legacy links still understood) ──
  const e3 = legacyToE3(searchParams)
  const sort = (e3.sort as string) || "newest"
  const brandList = e3.brand ?? []
  const priceMin = e3.min_price ?? ""
  const priceMax = e3.max_price ?? ""
  const inStock = e3.in_stock === "true"
  const onSale = e3.on_sale === "true"

  // Selected attribute value IDs (comma-separated)
  const attrs = (e3.attrs ?? "").split(",").filter(Boolean)

  // G50 — جستجوی زندهٔ هدر: پارامتر q روی همین لیستینگ فیلتر می‌شود (سرور و کلاینت، یک منبع).
  // نرمال‌سازی نهایی سمت بکاند انجام می‌شود؛ اینجا فقط trim می‌کنیم تا رشتهٔ خالی ارسال نشود.
  const qFilter = (searchParams.get("q") || "").trim()

  // ── Clamped display price: only source for box/chip/tooltip — از اولین رندر درست است؛
  //    effect فقط URL را تمیز می‌کند (جلوگیری از flash عدد خام). ──
  const displayPrice = useMemo(() => {
    const range = facets?.price_range
    if (!range) return { min: priceMin, max: priceMax }
    const clampNum = (v: number) => Math.min(Math.max(v, range.min), range.max)
    let lo = priceMin ? parseInt(priceMin, 10) || null : null
    let hi = priceMax ? parseInt(priceMax, 10) || null : null
    if (lo !== null && hi !== null && lo > hi) lo = hi // min ≤ max
    const nLo = lo === null ? null : clampNum(lo)
    const nHi = hi === null ? null : clampNum(hi)
    const fLo = nLo === null || nHi === null ? nLo : Math.min(nLo, nHi)
    const fHi = nHi === null || nLo === null ? nHi : Math.max(nLo, nHi)
    return { min: fLo === null ? "" : String(fLo), max: fHi === null ? "" : String(fHi) }
  }, [facets?.price_range, priceMin, priceMax])

  // ── Pagination (existing URL keys: page; per_page added for the toolbar) ──
  const pageRaw = e3.page
  const page = pageRaw && /^\d+$/.test(pageRaw) ? Math.max(1, parseInt(pageRaw, 10)) : 1
  const perPageRaw = e3.per_page
  const perPage = perPageRaw === "24" || perPageRaw === "48" ? parseInt(perPageRaw, 10) : 12
  const totalPages = Math.max(1, Math.ceil(total / perPage))

  // Persian digit helper for counts / ranges
  const faDigits = (n: number | string) => String(n).replace(/[0-9]/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)])

  const backendUrl = getPublicBackendUrl()

  // ── Load facets (client) — scope-aware: category scope → category_handle,
  //     brand scope → brand=<name> (facets treats it as a conjunctive filter,
  //     which correctly scopes price/attribute counts to the brand) ──
  useEffect(() => {
    const apiKey = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY || ""
    let url = `${backendUrl}/store/facets`
    if (scope.type === "category" && scope.handle) {
      url += `?category_handle=${encodeURIComponent(scope.handle)}`
    } else if (scope.type === "brand" && scope.handle) {
      url += `?brand=${encodeURIComponent(scope.handle)}`
    }
    fetch(url, {
      headers: { "x-publishable-api-key": apiKey },
    })
      .then((r) => r.json())
      .then((d) => setFacets(d))
      .catch(() => setFacets(null))
  }, [scope, backendUrl])

  // ── تمیزکاری/نرمال‌سازی URL وقتی پارامتر قیمت خارج از بازه است (نمایش از displayPrice است) ──
  useEffect(() => {
    if (displayPrice.min === priceMin && displayPrice.max === priceMax) return
    const params = new URLSearchParams(searchParams)
    if (displayPrice.min) params.set("price_min", displayPrice.min)
    else params.delete("price_min")
    if (displayPrice.max) params.set("price_max", displayPrice.max)
    else params.delete("price_max")
    params.delete("page") // تغییر مؤثر فیلتر → بازگشت به صفحهٔ ۱
    router.replace(`${pathname}?${params.toString()}`, { scroll: false })
  }, [displayPrice.min, displayPrice.max, priceMin, priceMax])

  // ── Load filtered products when filters change (categoryId optional) ──
  useEffect(() => {
    let cancelled = false
    setLoading(true)
    const apiKey = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY || ""
    const params = new URLSearchParams({ sort })
    if (scope.type === "category" && scope.handle) params.set("category_handle", scope.handle)
    // G34 — brand scope: the listing is pre-locked to one brand (metadata.name)
    if (scope.type === "brand" && scope.handle) params.set("brand", scope.handle)
    if (brandList.length) params.set("brand", brandList.join(","))
    if (displayPrice.min) params.set("price_min", displayPrice.min)
    if (displayPrice.max) params.set("price_max", displayPrice.max)
    if (attrs.length) params.set("attrs", attrs.join(","))
    if (inStock) params.set("in_stock", "true")
    if (onSale) params.set("on_sale", "true")
    // G50 — q در همان درخواست فیلترها می‌رود (قیمت/مرتب‌سازی/صفحه حفظ می‌شوند)
    if (qFilter) params.set("q", qFilter)
    // pagination
    params.set("limit", String(perPage))
    params.set("offset", String((page - 1) * perPage))

    fetch(`${backendUrl}/store/filtered-products?${params}`, {
      headers: { "x-publishable-api-key": apiKey },
    })
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return
        setProducts(d.products || [])
        setTotal(typeof d.count === "number" ? d.count : 0)
      })
      .catch(() => {
        if (!cancelled) setProducts([])
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [scope, sort, brandList.join(","), displayPrice.min, displayPrice.max, attrs.join(","), inStock, onSale, page, perPage, qFilter])

  const updateParam = (name: string, value: string) => {
    const params = new URLSearchParams(searchParams)
    if (value) params.set(name, value)
    else params.delete(name)
    params.delete("page") // any filter/sort/per-page change resets to page 1
    router.push(`${pathname}?${params.toString()}`)
  }

  const setPage = (n: number) => {
    const params = new URLSearchParams(searchParams)
    if (n > 1) params.set("page", String(n))
    else params.delete("page")
    router.push(`${pathname}?${params.toString()}`, { scroll: false })
  }

  const setPerPage = (n: number) => {
    const params = new URLSearchParams(searchParams)
    if (n !== 12) params.set("per_page", String(n))
    else params.delete("per_page")
    params.delete("page")
    router.push(`${pathname}?${params.toString()}`)
  }

  const toggleParam = (name: string, item: string) => {
    if (name === "attrs") {
      const next = attrs.includes(item)
        ? attrs.filter((a) => a !== item)
        : [...attrs, item]
      updateParam("attrs", next.join(","))
    } else {
      const next = brandList.includes(item)
        ? brandList.filter((x) => x !== item)
        : [...brandList, item]
      updateParam(name, next.join(","))
    }
  }

  // حذف یک مقدار از چندمقداری (attrs / nullable brand). اگر آخرین بود،
  // کل پارامتر از URL حذف می‌شود (پارامتر خالی نمی‌ماند) و page به ۱ ریست.
  const removeListValue = (name: string, value: string, current: string[]) => {
    const next = current.filter((v) => v !== value)
    updateParam(name, next.join(","))
  }

  const removePrice = () => {
    const params = new URLSearchParams(searchParams)
    params.delete("price_min")
    params.delete("price_max")
    params.delete("page")
    router.push(`${pathname}?${params.toString()}`)
  }

  // از PriceFilter (اسلایدر dual-range / باکس‌ها و بعداً پری‌ست) — هر باند "" یعنی آزاد
  const commitPrice = (min: string, max: string) => {
    const params = new URLSearchParams(searchParams)
    if (min) params.set("price_min", min)
    else params.delete("price_min")
    if (max) params.set("price_max", max)
    else params.delete("price_max")
    params.delete("page")
    router.push(`${pathname}?${params.toString()}`)
  }

  // «حذف همه» فقط پارامترهای فیلتر را پاک می‌کند؛ مسیر (اسکوپ دسته)، sort و q (جستجوی هدر) حفظ می‌شود.
  const clearAll = () => {
    const params = new URLSearchParams(searchParams)
    params.delete("brand")
    params.delete("attrs")
    params.delete("price_min")
    params.delete("price_max")
    params.delete("in_stock")
    params.delete("on_sale")
    params.delete("page")
    router.push(`${pathname}?${params.toString()}`)
  }

  // ── چیپ‌های فیلتر فعال (بالای گرید) ──
  const attrValueLabel = new Map<string, string>()
  facets?.attributes?.forEach((a) =>
    a.values.forEach((v) => attrValueLabel.set(v.id, v.value))
  )
  const priceMinNum = displayPrice.min ? Number(displayPrice.min) : null
  const priceMaxNum = displayPrice.max ? Number(displayPrice.max) : null

  const chips: { key: string; label: ReactNode; ariaLabel: string; onRemove: () => void }[] = []
  brandList.forEach((b) =>
    chips.push({
      key: `brand-${b}`,
      label: b,
      ariaLabel: b,
      onRemove: () => removeListValue("brand", b, brandList),
    })
  )
  attrs.forEach((id) =>
    chips.push({
      key: `attr-${id}`,
      label: attrValueLabel.get(id) ?? id,
      ariaLabel: attrValueLabel.get(id) ?? id,
      onRemove: () => removeListValue("attrs", id, attrs),
    })
  )
  if (priceMinNum != null || priceMaxNum != null)
    chips.push({
      key: "price",
      label: <PriceRange min={priceMinNum} max={priceMaxNum} />,
      ariaLabel: priceRangeAria(priceMinNum, priceMaxNum),
      onRemove: removePrice,
    })
  if (inStock)
    chips.push({ key: "in_stock", label: "فقط کالاهای موجود", ariaLabel: "فقط کالاهای موجود", onRemove: () => updateParam("in_stock", "") })
  if (onSale)
    chips.push({ key: "on_sale", label: "فقط کالاهای تخفیف‌دار", ariaLabel: "فقط کالاهای تخفیف‌دار", onRemove: () => updateParam("on_sale", "") })
  // G50 — چیپ عبارت جستجو (از هدر زنده)؛ حذف آن فقط q را پاک می‌کند
  if (qFilter)
    chips.push({
      key: "q",
      label: `جستجو: ${qFilter}`,
      ariaLabel: qFilter,
      onRemove: () => updateParam("q", ""),
    })
  const activeFilterCount = chips.length

  return (
    <div className="flex flex-col small:flex-row small:items-start gap-6 py-4">
      {/* backdrop (mobile bottom-sheet only) */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 small:hidden"
          onClick={() => setDrawerOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* ── Sidebar (desktop) or bottom-sheet (mobile) — same single component ── */}
      <aside
        role="dialog"
        aria-modal={drawerOpen}
        aria-label="فیلترها"
        className={
          drawerOpen
            ? "fixed inset-x-0 bottom-0 z-50 flex max-h-[85vh] w-full flex-col rounded-t-2xl border border-slate-200 bg-white p-4 pb-[env(safe-area-inset-bottom,0px)] small:hidden"
            : "hidden small:block small:sticky small:top-[var(--header-h)] small:max-h-[calc(100vh-var(--header-h))] small:overflow-y-auto small:overscroll-contain small:w-60 flex-shrink-0 bg-white rounded-xl border border-slate-100 p-4"
        }
      >
        {/* drag handle (mobile) */}
        <div className="small:hidden mx-auto mb-2 h-1.5 w-10 rounded-full bg-slate-200" />

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain small:overflow-visible pb-2">
        <div className="mb-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-800">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
              </svg>
              فیلتر محصولات
            </h2>
            <button
              onClick={() => setDrawerOpen(false)}
              className="small:hidden text-slate-400 hover:text-slate-600"
              aria-label="بستن"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {activeFilterCount > 0 && (
            <div className="mt-3 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                فیلتر فعال: {faDigits(activeFilterCount)}
              </span>
              <button
                onClick={clearAll}
                className="text-xs font-bold text-rose-500 hover:text-rose-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-500"
              >
                حذف همه
              </button>
            </div>
          )}
          {/* شمارندهٔ زندهٔ نتایج (C3.4) — ساختارِ DOM در اولین رندر سرور/کلاینت یک‌است (بدون mismatch) */}
          <div className="mt-3 text-[11px] font-medium text-slate-500" data-testid="sidebar-count">
            {isRefetching ? (
              <span className="inline-block h-3 w-14 animate-pulse rounded bg-slate-200 align-middle" />
            ) : (
              <>
                {faDigits(total)} محصول
              </>
            )}
          </div>
        </div>

        {/* هر بخش به‌صورت Collapsible/Accordion با شورون */}
        {/* Brands — only when scoped to a CATEGORY (counts are category-scoped; on a
            brand page the current brand IS the lock, so the facet is pointless) */}
        {scope.type === "category" && facets?.brands && facets.brands.length > 0 && (
          <FilterSection
            title="برند"
            open={openSections.brand}
            onToggle={() => setOpenSections((s) => ({ ...s, brand: !s.brand }))}
            bodyId="filter-brand"
          >
            {facets.brands.map((b) => (
              <label key={b.value} className="flex items-center gap-2 py-1 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={brandList.includes(b.value)}
                  onChange={() => toggleParam("brand", b.value)}
                  className="accent-orange-500"
                />
                <span className="text-slate-700">{b.value}</span>
                <span className="text-xs text-slate-400">({b.count})</span>
              </label>
            ))}
          </FilterSection>
        )}

        {/* Price (min/max inputs) */}
        {facets?.price_range && (
          <FilterSection
            title="بازه قیمت (تومان)"
            open={openSections.price}
            onToggle={() => setOpenSections((s) => ({ ...s, price: !s.price }))}
            bodyId="filter-price"
          >
            <PriceFilter
              key={`${facets.price_range.min}-${facets.price_range.max}`}
              urlMin={displayPrice.min}
              urlMax={displayPrice.max}
              facetMin={facets.price_range.min}
              facetMax={facets.price_range.max}
              onCommit={commitPrice}
            />
          </FilterSection>
        )}

        {/* ── Attributes: هر attribute یک آکاردئون مستقل + سرچ داخلی client-side (C3.3) ── */}
        {scope.type !== "all" && facets?.attributes && facets.attributes.length > 0 && (
          <div className="mb-5">
            <h3 className="text-xs font-bold text-slate-700 mb-2">ویژگی‌ها</h3>
            {facets.attributes.map((attr) => {
              const q = (attrSearch[attr.id] ?? "").trim().toLowerCase()
              const values = q
                ? attr.values.filter(
                    (v) => v.value.toLowerCase().includes(q) || v.value.includes(q)
                  )
                : attr.values
              return (
                <div key={attr.id} className="mb-3">
                  <FilterSection
                    title={attr.name}
                    open={!!attrOpen[attr.id]}
                    onToggle={() => toggleAttr(attr.id)}
                    bodyId={`filter-attr-${attr.id}`}
                  >
                    {attr.values.length > 6 && (
                      <input
                        type="text"
                        value={attrSearch[attr.id] ?? ""}
                        onChange={(e) => setAttrSearchValue(attr.id, e.target.value)}
                        placeholder={`جستجو در ${attr.name}...`}
                        aria-label={`جستجو در ${attr.name}`}
                        className="mb-2 w-full rounded-lg border border-slate-200 px-2 py-1 text-xs focus:border-primary-500 focus:outline-none"
                      />
                    )}
                    {values.length === 0 && (
                      <p className="py-1 text-[11px] text-slate-400">گزینه‌ای یافت نشد</p>
                    )}
                    {values.map((v) => (
                      <label key={v.id} className="flex items-center gap-2 py-1 text-sm cursor-pointer">
                        <input
                          type="checkbox"
                          checked={attrs.includes(v.id)}
                          onChange={() => toggleParam("attrs", v.id)}
                          className="accent-orange-500 flex-shrink-0"
                        />
                        <span className="text-slate-700">{v.value}</span>
                        <span className="text-xs text-slate-400">({v.count})</span>
                      </label>
                    ))}
                  </FilterSection>
                </div>
              )
            })}
          </div>
        )}

        {/* Toggles: فقط موجود / فقط تخفیف‌دار */}
        <div className="mb-5">
          <h3 className="text-xs font-bold text-slate-700 mb-2">فیلترهای سریع</h3>
          <div className="flex flex-col gap-2">
            <label className="flex items-center justify-between text-sm cursor-pointer">
              <span className="text-slate-700">فقط کالاهای موجود</span>
              <input
                type="checkbox"
                checked={inStock}
                onChange={(e) => updateParam("in_stock", e.target.checked ? "true" : "")}
                className="accent-orange-500 scale-110"
              />
            </label>
            <label className="flex items-center justify-between text-sm cursor-pointer">
              <span className="text-slate-700">فقط کالاهای تخفیف‌دار</span>
              <input
                type="checkbox"
                checked={onSale}
                onChange={(e) => updateParam("on_sale", e.target.checked ? "true" : "")}
                className="accent-orange-500 scale-110"
              />
            </label>
          </div>
        </div>

        </div>

        {/* Footer CTA (mobile only) — sticky کف drawer، بیرون اسکرول؛ پس‌زمینهٔ solid + safe-area */}
        <div
          className="small:hidden shrink-0 border-t border-slate-100 bg-white pt-3 mt-3"
          style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
        >
          <button
            onClick={() => setDrawerOpen(false)}
            disabled={loading || total === 0}
            data-testid="mobile-filter-cta"
            className="w-full py-2.5 rounded-xl bg-primary-500 text-white text-sm font-bold shadow-md shadow-primary-500/25 hover:bg-primary-600 transition disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? (
              <span className="inline-flex items-center justify-center gap-2">
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                در حال به‌روزرسانی...
              </span>
            ) : total === 0 ? (
              "محصولی یافت نشد"
            ) : (
              <>نمایش {faDigits(total)} محصول</>
            )}
          </button>
          {(brandList.length > 0 || attrs.length > 0 || displayPrice.min || displayPrice.max || inStock || onSale || sort !== "created_at") && (
            <button
              onClick={clearAll}
              className="w-full py-2 text-xs font-bold text-rose-500 hover:text-rose-600 mt-2"
            >
              حذف همه فیلترها ✕
            </button>
          )}
        </div>
      </aside>

      {/* ── Product grid ── */}
      <div className="w-full">
        <div className="flex items-center justify-between mb-4">
          <h1 data-testid="store-page-title" className="text-2xl font-bold text-slate-800">
            {title}
          </h1>
          {description && <p className="text-sm text-slate-500 mt-1">{description}</p>}
        </div>

        {/* ── Toolbar: count + sort + per-page + prev/next (RTL) ── */}
        {!loading && products !== null && total > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5 rounded-xl border border-slate-100 bg-white p-3" dir="rtl">
            <div
              className="text-sm text-slate-600"
              data-testid="toolbar-count"
              role="status"
              aria-live="polite"
            >
              {`نمایش ${faDigits(Math.min((page - 1) * perPage + 1, total))} تا ${faDigits(Math.min(page * perPage, total))} از ${faDigits(total)} محصول`}
            </div>
            <div className="flex items-center gap-2 text-sm">
              <select
                value={sort}
                onChange={(e) => updateParam("sortBy", e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700"
                aria-label="مرتب‌سازی"
              >
                <option value="newest">جدیدترین</option>
                <option value="best_sellers">پرفروش‌ترین</option>
                <option value="price_asc">ارزان‌ترین</option>
                <option value="price_desc">گران‌ترین</option>
              </select>
              <select
                value={perPage}
                onChange={(e) => setPerPage(Number(e.target.value))}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700"
                aria-label="تعداد در صفحه"
              >
                <option value={12}>۱۲</option>
                <option value={24}>۲۴</option>
                <option value={48}>۴۸</option>
              </select>
              <button
                onClick={() => setPage(page - 1)}
                disabled={page <= 1}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:text-orange-600 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                قبلی
              </button>
              <span className="text-xs text-slate-500">{faDigits(page)}</span>
              <button
                onClick={() => setPage(page + 1)}
                disabled={page >= totalPages}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:text-orange-600 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                بعدی
              </button>
            </div>
          </div>
        )}

        {/* ── Active filter chips row (above grid); hidden when nothing active ── */}
        {chips.length > 0 && (
          <div className="mb-4 flex flex-wrap items-center gap-2" dir="rtl">
            {chips.map((c) => (
              <span
                key={c.key}
                className="inline-flex items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-2.5 py-1 text-xs font-semibold text-slate-800 transition-colors duration-150 hover:bg-orange-100 motion-reduce:transition-none"
              >
                                {c.label}
                <button
                  onClick={c.onRemove}
                  aria-label={`حذف فیلتر ${c.ariaLabel}`}
                  className="text-slate-400 hover:text-rose-500 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-rose-500"
                >
                  ✕
                </button>
              </span>
            ))}
            <button
              onClick={clearAll}
              className="text-xs font-bold text-rose-500 hover:text-rose-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-500"
            >
              حذف همه
            </button>
          </div>
        )}

        {loading || products === null ? (
          <div
            role="status"
            aria-live="polite"
            className="py-8 motion-safe:animate-pulse"
          >
            <span className="sr-only">در حال بارگذاری</span>
            <div className="grid grid-cols-2 w-full small:grid-cols-3 medium:grid-cols-4 gap-x-6 gap-y-8">
              {Array.from({ length: 8 }, (_, i) => (
                <div
                  key={i}
                  className="aspect-square rounded-xl bg-slate-100"
                  aria-hidden="true"
                />
              ))}
            </div>
          </div>
        ) : products.length === 0 ? (
          <div role="status" aria-live="polite" className="py-10 text-center">
            <p className="text-slate-500 mb-4">محصولی با این فیلترها یافت نشد.</p>
            <button
              onClick={clearAll}
              className="px-4 py-2 rounded-xl bg-orange-500 text-white text-sm font-bold shadow-md shadow-orange-500/25 hover:bg-orange-600 transition"
            >
              پاک کردن فیلترها
            </button>
          </div>
        ) : (
          <ul className="grid grid-cols-2 w-full small:grid-cols-3 medium:grid-cols-4 gap-x-6 gap-y-8" data-testid="products-list">
            {products.map((p) => (
              <li key={p.id}>
                <ProductCardBody product={p} />
              </li>
            ))}
          </ul>
        )}

        {/* ── Pagination footer (url-driven) ── */}
        {!loading && total > perPage && (
          <div className="mt-8 flex flex-wrap items-center justify-center gap-2" dir="rtl">
            <button
              onClick={() => setPage(page - 1)}
              disabled={page <= 1}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600 hover:text-orange-600 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              قبلی
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter((p) => p === 1 || p === totalPages || Math.abs(p - page) <= 1)
              .reduce<number[]>((acc, p) => {
                if (acc.length > 0 && acc[acc.length - 1] !== p - 1) acc.push(-1)
                acc.push(p)
                return acc
              }, [])
              .map((p, idx) =>
                p === -1 ? (
                  <span key={`e${idx}`} className="text-xs text-slate-400">
                    …
                  </span>
                ) : (
                  <button
                    key={p}
                    onClick={() => setPage(p)}
                    aria-current={p === page ? "page" : undefined}
                    className={
                      "rounded-lg px-2.5 py-1 text-xs " +
                      (p === page
                        ? "bg-orange-500 text-white font-bold"
                        : "text-slate-600 hover:bg-orange-50")
                    }
                  >
                    {faDigits(p)}
                  </button>
                )
              )}
            <button
              onClick={() => setPage(page + 1)}
              disabled={page >= totalPages}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600 hover:text-orange-600 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              بعدی
            </button>
          </div>
        )}
      </div>

      {/* ── FAB موبایل: دکمهٔ شناور «فیلتر» بالای نوار پایین، سمت چپ ── */}
      <button
        onClick={() => setDrawerOpen(true)}
        aria-label={activeFilterCount ? `فیلترها (${faDigits(activeFilterCount)} فیلتر فعال)` : "فیلترها"}
        className="small:hidden fixed bottom-[calc(env(safe-area-inset-bottom,0px)+84px)] left-4 z-30 flex items-center gap-2 rounded-full bg-primary-500 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-primary-500/30 transition hover:bg-primary-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500"
      >
        <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
        <span>فیلترها</span>
        {activeFilterCount > 0 && (
          <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-white px-1 text-[11px] font-black text-primary-600">
            {faDigits(activeFilterCount)}
          </span>
        )}
      </button>
    </div>
  )
}