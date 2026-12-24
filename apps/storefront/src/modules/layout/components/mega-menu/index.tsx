"use client"

import { useState, useRef, useEffect, useCallback } from "react"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import { HttpTypes } from "@medusajs/types"
import { Package } from "lucide-react"
import { CategoryIcon } from "./category-icon"
import { getTopLevelCategories, getVisibleChildren, CategoryNode } from "@lib/util/categories"

type MegaMenuProps = {
  categories: HttpTypes.StoreProductCategory[]
}

/**
 * مگامنوی دسکتاپ — با هاور باز می‌شود (delay 150ms)
 * و زیردسته‌های هر دسته را در یک پنل دو ستونه نمایش می‌دهد.
 */
export function MegaMenu({ categories }: MegaMenuProps) {
  const [activeParentId, setActiveParentId] = useState<string | null>(null)
  const [isVisible, setIsVisible] = useState(false)
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  // G18 — پسپردازش درخت دسته از هلپر مشترک (همین ترتیب/فیلتر دسکتاپ و موبایل).
  const visibleCategories = getTopLevelCategories(categories as CategoryNode[])

  const handleMouseEnter = useCallback((id: string) => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current)
    hoverTimer.current = setTimeout(() => {
      setActiveParentId(id)
      setIsVisible(true)
    }, 150)
  }, [])

  const handleMouseLeave = useCallback(() => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current)
    hoverTimer.current = setTimeout(() => {
      setActiveParentId(null)
      setIsVisible(false)
    }, 200)
  }, [])

  // بستن مگامنو با کلیک بیرون
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setActiveParentId(null)
        setIsVisible(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  // پاکسازی تایمر در زمان unmount
  useEffect(() => {
    return () => {
      if (hoverTimer.current) clearTimeout(hoverTimer.current)
    }
  }, [])

  const activeCategory = visibleCategories.find((c) => c.id === activeParentId)
  // G18 — زیردستههای دستهٔ فعال هم از هلپر مشترک (فیلتر + مرتبسازی قطعی)
  const activeChildren = getVisibleChildren(activeCategory as CategoryNode)

  return (
    <div
      ref={menuRef}
      className="group/mega relative"
      onMouseLeave={handleMouseLeave}
    >
      {/* دکمه مگامنو */}
      <button
        onMouseEnter={() => {
          if (visibleCategories.length > 0) {
            handleMouseEnter(visibleCategories[0].id)
          }
        }}
        className="flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white transition-all duration-200 hover:bg-orange-500 hover:shadow-lg hover:shadow-orange-500/20"
      >
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="3" y1="6" x2="21" y2="6" />
          <line x1="3" y1="12" x2="21" y2="12" />
          <line x1="3" y1="18" x2="21" y2="18" />
        </svg>
        <span>دسته‌بندی کالاها</span>
        <svg className={`w-3.5 h-3.5 text-white/60 transition-transform duration-200 ${isVisible ? "rotate-180" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {/* پنل مگامنو */}
      <div
        className={`absolute right-0 top-full z-50 mt-1 w-[820px] origin-top-right transition-all duration-200 ${
          isVisible
            ? "visible translate-y-0 opacity-100"
            : "invisible translate-y-2 opacity-0"
        }`}
        onMouseEnter={() => {
          if (hoverTimer.current) clearTimeout(hoverTimer.current)
        }}
      >
        <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-2xl shadow-slate-900/10">
          <div className="flex">
            {/* ── ستون سمت راست: لیست دسته‌بندی‌های اصلی ── */}
            <div className="w-64 shrink-0 border-l border-slate-100 bg-slate-50/50 p-3">
              <div className="mb-2 px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                دسته‌بندی‌ها
              </div>
              <div className="space-y-0.5">
                {visibleCategories.map((cat) => {
                  const isActive = cat.id === activeParentId
                  const hasChildren = getVisibleChildren(cat as CategoryNode).length > 0
                  return (
                    <button
                      key={cat.id}
                      onMouseEnter={() => handleMouseEnter(cat.id)}
                      onClick={() => {
                        // روی دسکتاپ کلیک = رفتن به صفحه دسته
                        window.location.href = `/categories/${cat.handle}`
                      }}
                      className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-right text-sm transition-all duration-150 ${
                        isActive
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-600 hover:bg-white/60 hover:text-slate-900"
                      }`}
                    >
                      <CategoryIcon metadata={cat.metadata} name={cat.name} handle={cat.handle} size={18} />
                      <span className="flex-1 font-medium">{cat.name}</span>
                      {hasChildren && (
                        <svg className={`w-3.5 h-3.5 text-slate-300 transition-transform duration-150 ${isActive ? "rotate-180 text-orange-400" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="6 9 12 15 18 9" />
                        </svg>
                      )}
                    </button>
                  )
                })}
              </div>

              {/* لینک مشاهده همه */}
              <LocalizedClientLink
                href="/store"
                className="mt-3 flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-600 transition-all hover:border-orange-200 hover:bg-orange-50 hover:text-orange-600"
              >
                <span>مشاهده همه محصولات</span>
                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12h14M12 5l7 7-7 7" />
                </svg>
              </LocalizedClientLink>
            </div>

            {/* ── ستون وسط: زیردسته‌های دسته انتخاب‌شده ── */}
            <div className="flex-1 p-5">
              {activeCategory ? (
                <div>
                  {/* هدر دسته فعال */}
                  <div className="mb-4 flex items-center gap-3">
                    <CategoryIcon metadata={activeCategory.metadata} name={activeCategory.name} handle={activeCategory.handle} size={24} />
                    <div>
                      <LocalizedClientLink
                        href={`/categories/${activeCategory.handle}`}
                        className="text-base font-bold text-slate-900 transition-colors hover:text-orange-600"
                      >
                        {activeCategory.name}
                      </LocalizedClientLink>
                      {activeCategory.description && (
                        <p className="mt-0.5 text-xs text-slate-400 line-clamp-1">
                          {activeCategory.description}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* زیردسته‌ها */}
                  {activeChildren.length > 0 ? (
                    <div className="grid grid-cols-2 gap-x-6 gap-y-3">
                      {activeChildren.map((child: any) => (
                          <LocalizedClientLink
                            key={child.id}
                            href={`/categories/${child.handle}`}
                            className="group/child flex items-center gap-2.5 rounded-xl px-3 py-2 transition-all hover:bg-orange-50"
                          >
                            <CategoryIcon metadata={child.metadata} name={child.name} handle={child.handle} size={16} />
                            <div>
                              <span className="text-sm font-medium text-slate-700 transition-colors group-hover/child:text-orange-600">
                                {child.name}
                              </span>
                              {getVisibleChildren(child as CategoryNode).length > 0 && (
                                  <span className="mr-1 text-[10px] text-slate-400">
                                    {getVisibleChildren(child as CategoryNode).length}
                                  </span>
                                )}
                            </div>
                          </LocalizedClientLink>
                        ))}
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center rounded-xl bg-slate-50 py-8 text-center">
                      <div className="opacity-30">
                        <CategoryIcon metadata={activeCategory.metadata} name={activeCategory.name} handle={activeCategory.handle} size={32} />
                      </div>
                      <p className="mt-2 text-xs text-slate-400">
                        زیردسته‌ای برای این دسته وجود ندارد
                      </p>
                      <LocalizedClientLink
                        href={`/categories/${activeCategory.handle}`}
                        className="mt-3 rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-orange-500"
                      >
                        مشاهده محصولات {activeCategory.name}
                      </LocalizedClientLink>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <Package className="w-10 h-10 text-slate-300" strokeWidth={1} />
                  <p className="mt-3 text-sm text-slate-400">
                    روی یک دسته‌بندی هاور کنید
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}