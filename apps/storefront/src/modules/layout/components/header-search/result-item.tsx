"use client"

import Image from "next/image"
import React from "react"

import { formatPrice } from "@lib/util/fa-num"
import { normalizeSearch } from "@lib/util/normalize-search"
import LocalizedClientLink from "@modules/common/components/localized-client-link"

export interface SuggestPrice {
  amount: number
  currency: string
}

/**
 * G50 — هایلایت بخش مچ‌شدهٔ عبارت در عنوان.
 * تطبیق واژه‌به‌واژه روی شکل نرمال‌شدهٔ هر واژه انجام می‌شود (بدون regex و
 * backreference روی متن RTL). اگر طول نرمال‌شده با متن اصلی یکی نبود
 * (مثلاً وجود اعراب)، کل واژه هایلایت می‌شود تا ایندکس جابه‌جا نشود.
 */
export function highlightTitle(title: string, query: string): React.ReactNode {
  const terms = normalizeSearch(query)
    .split(" ")
    .filter((t) => t.length >= 2)
  if (!terms.length) return title

  return title.split(/(\s+)/).map((chunk, i) => {
    if (!chunk.trim()) return <span key={`sp-${i}`}>{chunk}</span>
    const norm = normalizeSearch(chunk)
    for (const term of terms) {
      const idx = norm.indexOf(term)
      if (idx < 0) continue
      if (norm.length !== chunk.length) {
        return (
          <mark key={`hit-${i}`} className="rounded bg-amber-100 px-0.5 text-inherit">
            {chunk}
          </mark>
        )
      }
      return (
        <span key={`part-${i}`}>
          {chunk.slice(0, idx)}
          <mark className="rounded bg-amber-100 px-0.5 text-inherit">
            {chunk.slice(idx, idx + term.length)}
          </mark>
          {chunk.slice(idx + term.length)}
        </span>
      )
    }
    return <span key={`w-${i}`}>{chunk}</span>
  })
}

/**
 * یک آیتم دراپ‌داون جستجو: تصویر ۴۴×۴۴ + عنوان یک‌خطی + قیمت اختیاری.
 * آیتم خودش لینک است و نقش option لیست‌باکس را می‌گیرد (الگوی combobox).
 */
export default function ResultItem({
  id,
  href,
  title,
  thumbnail,
  price,
  query,
  active,
  onHover,
  onSelect,
  meta,
}: {
  id: string
  href: string
  title: string
  thumbnail: string | null
  price?: SuggestPrice | null
  query: string
  active: boolean
  onHover: () => void
  onSelect: () => void
  meta?: string | null
}) {
  return (
    <LocalizedClientLink
      href={href}
      id={id}
      role="option"
      aria-selected={active}
      onMouseEnter={onHover}
      onClick={onSelect}
      className={`flex items-center gap-3 px-3 py-2 transition-colors duration-100 ${
        active ? "bg-orange-50" : "bg-transparent"
      }`}
    >
      <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-slate-100 bg-slate-50">
        {thumbnail ? (
          <Image
            src={thumbnail}
            alt={title}
            width={44}
            height={44}
            sizes="44px"
            className="h-11 w-11 object-cover"
          />
        ) : (
          <span className="grid h-11 w-11 place-items-center text-slate-300">
            <svg
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="3" y="3" width="18" height="18" rx="3" />
              <circle cx="9" cy="9" r="2" />
              <path d="m21 15-4.5-4.5L7 20" />
            </svg>
          </span>
        )}
      </span>

      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium leading-6 text-slate-700">
          {highlightTitle(title, query)}
        </span>
        {meta ? (
          <span className="mt-0.5 block truncate text-[11px] text-slate-400">{meta}</span>
        ) : null}
      </span>

      {price ? (
        <span className="shrink-0 text-[12px] font-bold text-orange-600">
          {formatPrice(price.amount, price.currency)}
        </span>
      ) : null}
    </LocalizedClientLink>
  )
}
