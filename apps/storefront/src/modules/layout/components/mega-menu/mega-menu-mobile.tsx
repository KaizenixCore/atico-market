"use client"

import { useState } from "react"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import { HttpTypes } from "@medusajs/types"
import { CategoryIcon } from "./category-icon"

type MegaMenuMobileProps = {
  categories: HttpTypes.StoreProductCategory[]
}

/**
 * مگامنوی موبایل — به صورت Accordion (کلیک برای باز/بسته شدن)
 * هر دسته‌بندی اصلی قابل کلیک است و زیردسته‌هایش باز می‌شود.
 */
export function MegaMenuMobile({ categories }: MegaMenuMobileProps) {
  const [openParentId, setOpenParentId] = useState<string | null>(null)

  // فیلتر: فقط active + non-internal + مرتب بر اساس rank
  // استفاده از any-cast چون StoreProductCategory در تایپ‌های عمومی مدوسا
  // فیلدهای is_active, is_internal, rank را ندارد اما API آن‌ها را برمی‌گرداند
  const visibleCategories = (categories as any[])
    .filter((c: any) => c.is_active !== false && c.is_internal !== true)
    .sort((a: any, b: any) => (a.rank ?? 0) - (b.rank ?? 0))

  const toggleParent = (id: string) => {
    setOpenParentId((prev) => (prev === id ? null : id))
  }

  return (
    <div className="py-2">
      {/* هدر */}
      <div className="mb-3 px-4 py-2">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
          دسته‌بندی کالاها
        </span>
      </div>

      <div className="space-y-0.5 px-3">
        {visibleCategories.slice(0, 12).map((cat) => {
          const isOpen = openParentId === cat.id
          const hasChildren =
            cat.category_children && cat.category_children.length > 0

          return (
            <div key={cat.id} className="overflow-hidden rounded-xl">
              {/* ردیف دسته‌بندی اصلی */}
              <button
                onClick={() => {
                  if (hasChildren) {
                    toggleParent(cat.id)
                  } else {
                    window.location.href = `/categories/${cat.handle}`
                  }
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-right text-sm transition-all ${
                  isOpen
                    ? "bg-orange-50 text-orange-700"
                    : "text-slate-700 hover:bg-slate-50"
                }`}
              >
                <CategoryIcon metadata={cat.metadata} name={cat.name} handle={cat.handle} size={18} />
                <span className="flex-1 font-medium">{cat.name}</span>
                {hasChildren && (
                  <svg
                    className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                      isOpen ? "rotate-180 text-orange-500" : ""
                    }`}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                )}
              </button>

              {/* زیردسته‌ها (Accordion) */}
              <div
                className={`overflow-hidden transition-all duration-300 ease-in-out ${
                  isOpen ? "max-h-[500px] opacity-100" : "max-h-0 opacity-0"
                }`}
              >
                {hasChildren && (
                  <div className="mr-6 space-y-0.5 border-r-2 border-orange-100 pr-3 pb-2 pt-1">
                    {cat.category_children
                      ?.filter(
                        (child: any) =>
                          child.is_active !== false &&
                          child.is_internal !== true
                      )
                      .sort(
                        (a: any, b: any) => (a.rank ?? 0) - (b.rank ?? 0)
                      )
                      .map((child: any) => (
                        <LocalizedClientLink
                          key={child.id}
                          href={`/categories/${child.handle}`}
                          className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-slate-600 transition-all hover:bg-orange-50 hover:text-orange-600"
                        >
                          <CategoryIcon metadata={child.metadata} name={child.name} handle={child.handle} size={16} />
                          <span>{child.name}</span>
                        </LocalizedClientLink>
                      ))}

                    {/* لینک مشاهده همه */}
                    <LocalizedClientLink
                      href={`/categories/${cat.handle}`}
                      className="mt-1 flex items-center gap-1.5 rounded-lg bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-500 transition-all hover:bg-orange-50 hover:text-orange-600"
                    >
                      <span>همه محصولات {cat.name}</span>
                      <svg
                        className="w-3 h-3"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M5 12h14M12 5l7 7-7 7" />
                      </svg>
                    </LocalizedClientLink>
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>

      {/* لینک همه محصولات */}
      <div className="mt-4 border-t border-slate-100 px-3 pt-4">
        <LocalizedClientLink
          href="/store"
          className="flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white transition-all hover:bg-orange-500"
        >
          <svg
            className="w-4 h-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
            <line x1="3" y1="6" x2="21" y2="6" />
            <path d="M16 10a4 4 0 0 1-8 0" />
          </svg>
          <span>مشاهده همه محصولات</span>
        </LocalizedClientLink>
      </div>
    </div>
  )
}