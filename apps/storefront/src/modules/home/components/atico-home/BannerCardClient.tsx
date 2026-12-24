"use client"

import { useState } from "react"
import Link from "next/link"
import NextImage from "next/image"
import PlaceholderImage from "@modules/common/icons/placeholder-image"
import type { CmsInspiringBannerItem } from "@lib/data/content"

/**
 * G12 — Inspiring Banners card: the ENTIRE banner image is the clickable link.
 * Full-brightness image exactly as uploaded — no scrim, no title/subtitle,
 * no button overlay. Missing/broken image degrades to the neutral placeholder
 * (the banner never blanks).
 */
export function BannerCardClient({
  item,
  aspectClass,
  sizes,
}: {
  item: CmsInspiringBannerItem
  aspectClass: string
  sizes: string
}) {
  const [imageBroken, setImageBroken] = useState(false)
  const hasImage = !!item.image?.url && !imageBroken
  const href = item.cta?.href?.trim() || ""
  const newTab = !!item.cta?.newTab
  const alt = item.image?.alt?.trim() || ""

  // G14 — the box comes from the caller (one shared constant) so the grid card
  // and the carousel slide can never diverge; `box-border` + `max-w-full` keep
  // Swiper's computed slide width from ever spilling out of the container.
  const cardCls = `group relative block w-full max-w-full box-border overflow-hidden rounded-2xl bg-slate-100 ${aspectClass}`

  const inner = hasImage ? (
    <NextImage
      src={item.image.url}
      alt={alt}
      fill
      sizes={sizes}
      loading="lazy" // G15 — below-the-fold section: never priority
      className="object-cover transition-transform duration-300 group-hover:scale-105"
      onError={() => setImageBroken(true)}
    />
  ) : (
    <div className="absolute inset-0 flex items-center justify-center bg-slate-100">
      <PlaceholderImage size="44" className="text-slate-300" />
    </div>
  )

  if (!href) {
    return (
      <div dir="rtl" className={cardCls}>
        {inner}
      </div>
    )
  }

  return (
    <Link
      href={href}
      target={newTab ? "_blank" : undefined}
      rel={newTab ? "noopener noreferrer" : undefined}
      aria-label={alt || href}
      dir="rtl"
      className={cardCls}
    >
      {inner}
    </Link>
  )
}
