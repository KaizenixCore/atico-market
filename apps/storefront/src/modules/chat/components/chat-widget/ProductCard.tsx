"use client"

import React, { useState } from "react"

/** یک آیتم کارت محصول — تولیدش由 کد بک‌اند (نه AI). */
export interface ProductCardItem {
  title: string
  price_toman: number
  image: string | null
  url: string | null
  reason: string
  badge: string | null
}

/** چірهٔ دلیل — حداکثر ۲ مورد اول از متن دلیل (جدا‌کننده «و» یا ») tomada می‌شود. */
function reasonChips(reason: string): string[] {
  return reason
    .split(/[،,]| و /)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 2)
}

export function ProductCard({ item, style }: { item: ProductCardItem; style?: React.CSSProperties }) {
  const [imgFailed, setImgFailed] = useState(false)
  const showImage = Boolean(item.image) && !imgFailed
  const chips = item.reason ? reasonChips(item.reason) : []

  return (
    <div
      dir="rtl"
      className="flex gap-3 w-full max-w-sm rounded-2xl border border-[#F0E8DC] bg-white shadow-[0_2px_12px_rgba(0,0,0,0.05)] p-3 hover:shadow-md transition-shadow duration-200 ease-out"
      style={style}
    >
      {/* عکس سمت راست (RTL) — ۷۲×۷۲ */}
      <div className="shrink-0 flex h-[72px] w-[72px] items-center justify-center rounded-2xl bg-[#FAF6F0] p-1">
        {showImage ? (
          <img
            src={item.image ?? ""}
            alt=""
            width={72}
            height={72}
            className="h-[72px] w-[72px] rounded-2xl object-contain"
            onError={() => setImgFailed(true)}
          />
        ) : null}
        {!showImage && <span className="text-[26px]">🧴</span>}
      </div>
      {/* اطلاعات سمت چپ */}
      <div className="flex-1 min-w-0 flex flex-col gap-1.5">
        {item.badge ? (
          <span className="shrink-0 inline-flex items-center gap-0.5 rounded-full bg-[#FDF0CA] border border-[#F5D37A] px-2 py-0.5 text-[11px] font-medium text-[#92400E]">
            {item.badge}
          </span>
        ) : null}
        <h3
          style={{
            WebkitLineClamp: 2,
            WebkitBoxOrient: "vertical",
            display: "-webkit-box",
            overflow: "hidden",
          }}
          className="text-[#2B2B2B] font-bold text-[13px] leading-6 line-clamp-2 mb-0"
        >
          {item.title}
        </h3>
        {chips.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {chips.map((chip, i) => (
              <span
                key={i}
                className="rounded-full bg-[#FFF3E8] text-[#C2570C] text-[11px] px-2 py-0.5 font-medium"
              >
                {chip}
              </span>
            ))}
          </div>
        ) : null}
        <div className="mt-0.5 flex items-baseline gap-1">
          {item.price_toman > 0 ? (
            <>
              <span className="text-[#2B2B2B] text-[15px] font-extrabold">
                {item.price_toman.toLocaleString("fa-IR")}
              </span>
              <span className="text-[#6B7280] text-[11px]">تومان</span>
            </>
          ) : (
            <span className="text-[#6B7280] text-[11px]">قیمت ثبت نشده</span>
          )}
        </div>
        {item.url ? (
          <a
            href={item.url}
            target="_self"
            rel="noopener noreferrer"
            aria-label={`مشاهده و خرید ${item.title}`}
            className="mt-1 block min-h-[36px] h-9 w-full items-center justify-center rounded-xl bg-gradient-to-l from-[#F97316] to-[#EA580C] border border-transparent px-3 text-center text-[13px] font-bold text-white transition-transform duration-150 ease-out active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316]/40"
          >
            مشاهده و خرید ←
          </a>
        ) : (
          <button
            disabled
            className="mt-1 block min-h-[36px] h-9 w-full items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F3F4F6] px-3 text-center text-[13px] font-bold text-[#9CA3AF] cursor-not-allowed"
          >
            مشاهده و خرید ←
          </button>
        )}
      </div>
    </div>
  )
}

export function ProductCards({ items }: { items: ProductCardItem[] }) {
  return (
    <div className="flex flex-col gap-2 w-full">
      {items.map((item, i) => (
        <ProductCard
          key={String(i) + "|" + item.title}
          item={item}
          style={{ animationDelay: `${i * 80}ms` }}
        />
      ))}
      <style>{`
        @keyframes aticoCardEnter {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  )
}
