import Link from "next/link";
import Image from "next/image";
import type { ReactNode } from "react";

/**
 * G35-Fix2 — presentational pieces of a home "دسته‌بندی محصولات" card.
 *
 * Why this file exists: the mobile view now needs an interactive client island
 * (Swiper) for the auto-playing carousel, while `CategoriesSection` stays a
 * Server Component that fetches the CMS showcase + the live taxonomy tree. If the
 * island imported these helpers straight from `CategoriesSection.tsx`, the whole
 * server module (and its `@lib/data/*` / `next/headers` chain) would be dragged
 * into the client bundle. Keeping the markup here means both the desktop grid and
 * the mobile carousel render the EXACT same card, with zero server imports.
 */

/** G35-Fix2 — plain, serialisable shape for the mobile carousel (no dates/instances). */
export interface MobileCard {
  id: string
  name: string
  handle: string
  image: string | null
  /** G35-Fix3 — optional mobile-art URL; the carousel falls back to `image` when absent. */
  mobileImage?: string | null
  count?: string
}

/** G18b — a card is a link when it has a handle, otherwise a plain panel. Never `/categories/` or `/categories/undefined`. */
export function CardShell({
  href,
  className,
  children,
}: {
  href: string | null
  className: string
  children: ReactNode
}) {
  if (href) {
    return (
      <Link href={href} className={className}>
        {children}
      </Link>
    )
  }
  return (
    <div className={className} role="group">
      {children}
    </div>
  )
}

/**
 * G18b — shared card image. A CMS URL renders normally; when the owner gave no
 * image (or the URL is unusable) the card shows a clean gradient panel instead:
 * no broken-image icon, no spinner, no onError loop, no new assets.
 *
 * G35-Fix2 — `fit` is explicit per card position:
 *   • hero card (220×300) → `contain` (its ratio matches the stored 220×300 art,
 *     so nothing is cropped and no grey letterbox appears);
 *   • grid / mobile carousel cards → `cover` (the box is a fixed-height banner
 *     whose ratio never matches the source art; cover fills it edge-to-edge
 *     instead of leaving big grey bars. Edge crops are intentional here.)
 */
export function CardImage({
  image,
  alt,
  sizes,
  fit = "cover",
}: {
  image: string | null
  alt: string
  sizes: string
  fit?: "contain" | "cover"
}) {
  if (!image) {
    return (
      <div
        aria-hidden
        className="absolute inset-0 bg-gradient-to-br from-[#243b63] via-[#1a2744] to-[#f47b20]/70"
      />
    )
  }
  return (
    <Image
      src={image}
      alt={alt}
      fill
      // G35-Fix / G35-Fix2 — باکس‌ها همان ابعاد ثابت قبلی را دارند (کارت شاخص
      // ۲۲۰×۳۰۰، گرید دسکتاپ h-[145px]، موبایل/کاروسل مربع). فیت هر کارت بر اساس
      // موقعیتش تعیین می‌شود: شاخص `contain` (نسبت ۲۲۰×۳۰۰ با عکس ذخیره‌شده match
      // است ⇒ بدون برش و بدون نوار خاکستری) و گرید/کاروسل `cover` (کل باکس پر می‌شود
      // و فقط کمی از لبه‌ها بریده می‌شود — که پذیرفته‌شده است).
      className={`${fit === "contain" ? "object-contain" : "object-cover"} object-center group-hover:scale-105 transition-transform duration-300 opacity-90`}
      sizes={sizes}
    />
  )
}
