"use client"

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useParams, usePathname, useRouter } from "next/navigation"

import { useDebouncedValue } from "@lib/hooks/use-debounced-value"
import { normalizeSearch } from "@lib/util/normalize-search"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import ResultItem, { type SuggestPrice } from "./result-item"

type Variant = "desktop" | "mobile"

interface SuggestProduct {
  id: string
  title: string
  handle: string
  thumbnail: string | null
  price: SuggestPrice | null
}
interface SuggestPost {
  id: string
  title: string
  handle: string
  thumbnail: string | null
  published_at: string | null
}
interface SuggestCategory {
  id: string
  name: string
  handle: string
  parent_id: string | null
}
interface SuggestResponse {
  q: string
  region_id: string | null
  products: SuggestProduct[]
  posts: SuggestPost[]
  categories: SuggestCategory[]
  totals: { products: number; posts: number }
}
interface FlatItem {
  id: string
  href: string
  kind: "product" | "category" | "post"
}

const MIN_QUERY = 2
const RECENT_KEY = "atico:recent-searches"
const RECENT_MAX = 5
const CACHE_MAX = 50
const DEFAULT_CC = process.env.NEXT_PUBLIC_DEFAULT_REGION || "ir"

/** کش مرورگر برای کوئری‌های اخیر — کلید `${qNorm}|${regionKey}` (سقف ۵۰، LRU ساده). */
const suggestCache = new Map<string, SuggestResponse>()

function cacheGet(key: string): SuggestResponse | undefined {
  const hit = suggestCache.get(key)
  if (!hit) return undefined
  suggestCache.delete(key)
  suggestCache.set(key, hit) // تازه‌سازی جایگاه LRU
  return hit
}

function cacheSet(key: string, value: SuggestResponse) {
  suggestCache.set(key, value)
  if (suggestCache.size > CACHE_MAX) {
    const oldest = suggestCache.keys().next().value
    if (oldest !== undefined) suggestCache.delete(oldest)
  }
}

function GroupHeader({ label }: { label: string }) {
  return (
    <div role="presentation" className="px-3 pb-1 pt-2 text-[11px] font-bold text-slate-400">
      {label}
    </div>
  )
}

function Skeleton() {
  return (
    <div className="space-y-2 px-3 py-2" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex items-center gap-3 motion-safe:animate-pulse">
          <span className="h-11 w-11 shrink-0 rounded-lg bg-slate-100" />
          <span className="min-w-0 flex-1">
            <span className="block h-3 w-2/3 rounded bg-slate-100" />
            <span className="mt-2 block h-2.5 w-1/3 rounded bg-slate-100" />
          </span>
        </div>
      ))}
    </div>
  )
}

function Panel({
  panelId,
  query,
  qNorm,
  loading,
  failed,
  data,
  flat,
  activeIndex,
  onHover,
  onPick,
  recents,
  onUseRecent,
  onRetry,
}: {
  panelId: string
  query: string
  qNorm: string
  loading: boolean
  failed: boolean
  data: SuggestResponse | null
  flat: FlatItem[]
  activeIndex: number
  onHover: (index: number) => void
  onPick: (index: number) => void
  recents: string[]
  onUseRecent: (value: string) => void
  onRetry: () => void
}) {
  if (loading) {
    return (
      <div id={panelId} role="listbox" aria-label="نتایج جستجو">
        <Skeleton />
      </div>
    )
  }

  if (failed) {
    return (
      <div className="px-4 py-6 text-center">
        <p className="text-[13px] font-medium text-slate-600">خطا در دریافت نتایج.</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-2 rounded-full border border-slate-200 px-3 py-1 text-[12px] font-bold text-orange-600 transition-colors hover:border-orange-300"
        >
          تلاش مجدد
        </button>
      </div>
    )
  }

  if (qNorm.length < MIN_QUERY) {
    return (
      <div className="px-3 py-3">
        {recents.length > 0 ? (
          <>
            <GroupHeader label="جستجوهای اخیر" />
            <div className="flex flex-wrap gap-2 px-1 pt-1">
              {recents.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onUseRecent(r)}
                  className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[12px] text-slate-600 transition-colors hover:border-orange-300 hover:text-orange-600"
                >
                  {r}
                </button>
              ))}
            </div>
          </>
        ) : (
          <p className="px-1 text-[12px] text-slate-400">برای جستجو حداقل ۲ کاراکتر وارد کنید.</p>
        )}
      </div>
    )
  }

  if (!data || flat.length === 0) {
    return (
      <div className="px-4 py-6 text-center">
        <p className="text-[13px] font-medium text-slate-600">
          نتیجه‌ای برای «{query}» پیدا نشد.
        </p>
        <LocalizedClientLink
          href="/store"
          className="mt-2 inline-block text-[12px] font-bold text-orange-600 hover:text-orange-700"
        >
          مشاهدهٔ همهٔ محصولات
        </LocalizedClientLink>
      </div>
    )
  }

  const optId = (i: number) => `${panelId}-opt-${i}`
  const productCount = data.products.length
  const categoryCount = data.categories.length
  const moreHref = `/store?q=${encodeURIComponent(query)}`

  return (
    <div id={panelId} role="listbox" aria-label="نتایج جستجو" className="py-1">
      {productCount > 0 && (
        <div role="group" aria-label="محصولات">
          <GroupHeader label="محصولات" />
          {data.products.map((p, i) => (
            <ResultItem
              key={p.id}
              id={optId(i)}
              href={`/products/${p.handle}`}
              title={p.title}
              thumbnail={p.thumbnail}
              price={p.price}
              query={query}
              active={activeIndex === i}
              onHover={() => onHover(i)}
              onSelect={() => onPick(i)}
            />
          ))}
        </div>
      )}

      {categoryCount > 0 && (
        <div role="group" aria-label="دسته‌ها">
          <GroupHeader label="دسته‌ها" />
          {data.categories.map((c, i) => (
            <ResultItem
              key={c.id}
              id={optId(productCount + i)}
              href={`/categories/${c.handle}`}
              title={c.name}
              thumbnail={null}
              price={null}
              query={query}
              active={activeIndex === productCount + i}
              onHover={() => onHover(productCount + i)}
              onSelect={() => onPick(productCount + i)}
            />
          ))}
        </div>
      )}

      {data.posts.length > 0 && (
        <div role="group" aria-label="مطالب وبلاگ">
          <GroupHeader label="مطالب وبلاگ" />
          {data.posts.map((p, i) => (
            <ResultItem
              key={p.id}
              id={optId(productCount + categoryCount + i)}
              href={`/blog/${p.handle}`}
              title={p.title}
              thumbnail={p.thumbnail}
              price={null}
              meta="مطلب وبلاگ"
              query={query}
              active={activeIndex === productCount + categoryCount + i}
              onHover={() => onHover(productCount + categoryCount + i)}
              onSelect={() => onPick(productCount + categoryCount + i)}
            />
          ))}
        </div>
      )}

      <div className="mt-1 border-t border-slate-100 px-3 py-2">
        <LocalizedClientLink
          href={moreHref}
          className="flex items-center justify-between gap-2 text-[12px] font-bold text-orange-600 hover:text-orange-700"
        >
          <span className="truncate">مشاهدهٔ همهٔ نتایج برای «{query}»</span>
          <svg
            className="h-3.5 w-3.5 shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
        </LocalizedClientLink>
      </div>
    </div>
  )
}

const DESKTOP_PILL =
  "flex h-10 lg:h-11 items-center rounded-full border border-gray-300 bg-slate-50 overflow-hidden transition-all duration-200 focus-within:border-orange-400 focus-within:bg-white focus-within:shadow-lg focus-within:shadow-orange-500/10 hover:border-gray-400"
const MOBILE_PILL =
  "flex h-11 items-center rounded-2xl border-2 border-slate-200 bg-slate-50 transition-all focus-within:border-orange-400 focus-within:bg-white"

/**
 * G50 — جستجوی زندهٔ هدر. یک منبع حقیقت برای دسکتاپ و موبایل.
 * Server Component باقی می‌ماند و این جزیرهٔ کلاینتی داخل هدر رندر می‌شود؛
 * حالت بسته پیکسل‌به‌پیکسل مثل فیلد قبلی است (همان کلاس‌ها/پلیس‌هولدر/آیکن/دکمهٔ مشکی)
 * تا ارتفاع هدر (--header-h) تغییر نکند.
 */
export default function HeaderSearch({
  variant = "desktop",
  countryCode,
  regionId,
}: {
  variant?: Variant
  countryCode?: string
  regionId?: string
}) {
  const params = useParams<{ countryCode?: string }>()
  const routeCc = typeof params?.countryCode === "string" ? params.countryCode : ""
  const cc = countryCode || routeCc || DEFAULT_CC
  // کلید ریجن: region_id صریح، وگرنه cc (خود Route Handler، cc را به ریجن resolve می‌کند).
  const regionKey = regionId || cc
  const isMobile = variant === "mobile"
  const panelId = `g50-search-${variant}`

  const router = useRouter()
  const pathname = usePathname()
  const rootRef = useRef<HTMLDivElement | null>(null)
  const inlineInputRef = useRef<HTMLInputElement | null>(null)
  const overlayInputRef = useRef<HTMLInputElement | null>(null)

  const [value, setValue] = useState("")
  const [open, setOpen] = useState(false)
  const [shown, setShown] = useState(false)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const [data, setData] = useState<SuggestResponse | null>(null)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [recents, setRecents] = useState<string[]>([])
  const [retryToken, setRetryToken] = useState(0)

  const debounced = useDebouncedValue(value, 300)
  const qNorm = useMemo(() => normalizeSearch(debounced), [debounced])
  const typedQuery = value.trim()

  // ── جستجوهای اخیر: فقط بعد از mount (بدون hydration mismatch) ──
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(RECENT_KEY)
      const parsed = raw ? JSON.parse(raw) : []
      if (Array.isArray(parsed)) {
        setRecents(parsed.filter((x) => typeof x === "string").slice(0, RECENT_MAX))
      }
    } catch {
      /* localStorage در دسترس نیست — بدون اخیرها ادامه می‌دهیم */
    }
  }, [])

  const persistRecent = useCallback((raw: string) => {
    const term = raw.trim()
    if (normalizeSearch(term).length < MIN_QUERY) return
    setRecents((prev) => {
      const termNorm = normalizeSearch(term)
      const next = [term, ...prev.filter((r) => normalizeSearch(r) !== termNorm)].slice(0, RECENT_MAX)
      try {
        window.localStorage.setItem(RECENT_KEY, JSON.stringify(next))
      } catch {
        /* ignore */
      }
      return next
    })
  }, [])

  // ── fetch: debounce ۳۰۰ms + AbortController + کش Map ──
  useEffect(() => {
    if (qNorm.length < MIN_QUERY) {
      setLoading(false)
      setFailed(false)
      setData(null)
      setActiveIndex(-1)
      return
    }

    const key = `${qNorm}|${regionKey}`
    const cached = cacheGet(key)
    if (cached) {
      setData(cached)
      setFailed(false)
      setLoading(false)
      setActiveIndex(-1)
      return
    }

    const controller = new AbortController()
    setLoading(true)
    setFailed(false)
    setActiveIndex(-1)

    const search = new URLSearchParams({ q: qNorm, limit: "5" })
    if (regionId) search.set("region_id", regionId)
    else search.set("cc", cc)

    fetch(`/api/search/suggest?${search.toString()}`, {
      signal: controller.signal,
      headers: { accept: "application/json" },
    })
      .then((r) => {
        if (!r.ok) throw new Error(`suggest-${r.status}`)
        return r.json()
      })
      .then((d: SuggestResponse) => {
        cacheSet(key, d)
        setData(d)
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return // درخواست قبلی کنسل شد
        setFailed(true)
        setLoading(false)
        setData(null)
      })

    return () => controller.abort()
  }, [qNorm, regionKey, regionId, cc, retryToken])

  // ── تغییر مسیر (route) → بستن ──
  useEffect(() => {
    setOpen(false)
    setActiveIndex(-1)
  }, [pathname])

  // ── کلیک بیرون → بستن ──
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false)
        setActiveIndex(-1)
      }
    }
    document.addEventListener("mousedown", onDown)
    return () => document.removeEventListener("mousedown", onDown)
  }, [open])

  // ── انیمیشن فقط opacity/transform (motion-reduce → بدون انیمیشن) ──
  useEffect(() => {
    if (!open) {
      setShown(false)
      return
    }
    const raf = requestAnimationFrame(() => setShown(true))
    return () => cancelAnimationFrame(raf)
  }, [open])

  // ── فوکوس ورودی داخل overlay موبایل ──
  useEffect(() => {
    if (open && isMobile) overlayInputRef.current?.focus()
  }, [open, isMobile])


  // ── لیست تخت (ترتیب DOM = ترتیب کیبورد) ──
  const flat = useMemo<FlatItem[]>(() => {
    if (!data) return []
    return [
      ...data.products.map((p) => ({
        id: p.id,
        href: `/products/${p.handle}`,
        kind: "product" as const,
      })),
      ...data.categories.map((c) => ({
        id: c.id,
        href: `/categories/${c.handle}`,
        kind: "category" as const,
      })),
      ...data.posts.map((p) => ({
        id: p.id,
        href: `/blog/${p.handle}`,
        kind: "post" as const,
      })),
    ]
  }, [data])

  useEffect(() => setActiveIndex(-1), [flat.length])

  const goToResults = useCallback(
    (term: string) => {
      const clean = term.trim()
      persistRecent(clean)
      if (!clean) router.push(`/${cc}/store`)
      else router.push(`/${cc}/store?q=${encodeURIComponent(clean)}`)
      setOpen(false)
      setActiveIndex(-1)
    },
    [cc, persistRecent, router]
  )

  const onPick = useCallback(
    (index: number) => {
      const item = flat[index]
      if (!item) return
      persistRecent(value)
      setOpen(false)
      setActiveIndex(-1)
    },
    [flat, persistRecent, value]
  )

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault()
      setOpen(true)
      if (flat.length) setActiveIndex((i) => (i + 1) % flat.length)
      return
    }
    if (e.key === "ArrowUp") {
      e.preventDefault()
      setOpen(true)
      if (flat.length) setActiveIndex((i) => (i <= 0 ? flat.length - 1 : i - 1))
      return
    }
    if (e.key === "Enter") {
      e.preventDefault()
      if (open && activeIndex >= 0 && flat[activeIndex]) {
        // Enter روی آیتم انتخاب‌شده → ناوبری به همان آیتم (href واقعی)
        onPick(activeIndex)
        router.push(`/${cc}${flat[activeIndex].href}`)
        return
      }
      goToResults(value)
      return
    }
    if (e.key === "Escape") {
      e.preventDefault()
      setOpen(false)
      setActiveIndex(-1)
    }
  }

  const onUseRecent = (term: string) => {
    setValue(term)
    setOpen(true)
  }

  const activeId = activeIndex >= 0 ? `${panelId}-opt-${activeIndex}` : undefined

  const ariaProps = {
    role: "combobox" as const,
    "aria-expanded": open,
    "aria-controls": panelId,
    "aria-autocomplete": "list" as const,
    "aria-label": isMobile ? "جستجوی محصول" : "جستجو بین هزاران کالا",
    "aria-activedescendant": activeId,
    autoComplete: "off",
  }

  const openClass = shown
    ? "opacity-100 translate-y-0"
    : "opacity-0 -translate-y-1 pointer-events-none"

  return (
    <div
      ref={rootRef}
      dir="rtl"
      lang="fa"
      className={isMobile ? "relative w-full" : "group/search relative w-full"}
    >
      {isMobile ? (
        <div className={MOBILE_PILL}>
          <div className="flex items-center px-3 text-slate-400">
            <svg
              className="w-4 h-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
          </div>
          <input
            ref={overlayInputRef}
            type="text"
            value={value}
            onChange={(e) => {
              setValue(e.target.value)
              setOpen(true)
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
            placeholder="جستجوی محصول..."
            className="h-full flex-1 bg-transparent text-sm text-slate-700 outline-none placeholder:text-slate-400"
            {...ariaProps}
          />
          <button
            type="button"
            aria-label="بستن جستجو"
            onClick={() => setOpen(false)}
            className={`px-3 text-slate-400 transition-opacity duration-150 ${open ? "opacity-100" : "hidden"}`}
          >
            <svg
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
      ) : (
        <div className={DESKTOP_PILL}>
          <div className="flex h-full items-center px-4 text-slate-400">
            <svg
              className="w-5 h-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
          </div>
          <input
            ref={inlineInputRef}
            type="text"
            value={value}
            onChange={(e) => {
              setValue(e.target.value)
              setOpen(true)
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
            placeholder="جستجو بین هزاران کالا..."
            className="h-full min-w-0 flex-1 border-0 bg-transparent px-1 text-sm text-slate-700 outline-none placeholder:text-slate-400"
            {...ariaProps}
          />
          <button
            type="button"
            onClick={() => goToResults(value)}
            aria-label="جستجو"
            className="self-stretch flex items-center gap-1.5 bg-slate-900 px-4 text-sm font-semibold text-white transition-colors duration-200 hover:bg-orange-500"
          >
            <span>جستجو</span>
            <svg
              className="w-3.5 h-3.5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M5 12h14M12 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      )}

      {open && (
        <div
          className={
            isMobile
              ? undefined
              : "g50-search-panel absolute left-0 right-0 top-full mt-2"
          }
        >
          <div
            className={`bg-white shadow-2xl shadow-slate-900/10 ring-1 ring-slate-900/5 transition-[opacity,transform] duration-150 ease-out motion-reduce:transition-none motion-reduce:transform-none ${openClass} ${
              isMobile
                ? "g50-search-panel--mobile fixed inset-x-0 top-[var(--header-h,147px)] max-h-[calc(100dvh-var(--header-h,147px))] overflow-y-auto overscroll-contain rounded-none"
                : "max-h-[420px] overflow-y-auto rounded-2xl"
            }`}
            style={isMobile ? { paddingBottom: "env(safe-area-inset-bottom)" } : undefined}
          >
            <Panel
              panelId={panelId}
              query={typedQuery || debounced}
              qNorm={qNorm}
              loading={loading}
              failed={failed}
              data={data}
              flat={flat}
              activeIndex={activeIndex}
              onHover={setActiveIndex}
              onPick={onPick}
              recents={recents}
              onUseRecent={onUseRecent}
              onRetry={() => setRetryToken((t) => t + 1)}
            />
          </div>
        </div>
      )}
    </div>
  )
}

