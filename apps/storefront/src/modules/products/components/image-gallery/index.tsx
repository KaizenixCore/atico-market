"use client"

import { HttpTypes } from "@medusajs/types"
import { useMemo, useState } from "react"
import {
  USE_REFERENCE_FIXTURE,
  REFERENCE_PRODUCT,
} from "@modules/products/data/pdp-reference-fixture"
import { toPersianDigits } from "@lib/util/fa-num"
import { resolveMediaUrl } from "@lib/public-urls"

type ImageGalleryProps = {
  images: HttpTypes.StoreProductImage[]
  product?: HttpTypes.StoreProduct
}

/** ── Reference gallery (fixture) ── */
import { Play } from "lucide-react"

function ReferenceGallery() {
  const data = REFERENCE_PRODUCT
  const [activeIndex, setActiveIndex] = useState(0)

  const thumbClass = (isActive: boolean) =>
    [
      "h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-white transition-all duration-200",
      isActive
        ? "ring-2 ring-[#f47b20] ring-offset-1"
        : "ring-1 ring-black/5 hover:ring-[#f47b20]/40",
    ].join(" ")

  return (
    <div className="flex gap-3" dir="rtl">
      {/* Thumbnails - Vertical Right Column */}
      {data.images.length > 1 && (
        <div className="flex w-16 flex-col gap-3 overflow-y-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {data.images.map((img, index) => (
            <button
              key={img}
              type="button"
              onClick={() => setActiveIndex(index)}
              className={thumbClass(index === activeIndex)}
              aria-label={`انتخاب تصویر ${index + 1}`}
            >
              <div className="relative h-full w-full">
                <img
                  src={img}
                  alt={`تصویر کوچک ${index + 1}`}
                  className="h-full w-full object-contain"
                  loading="lazy"
                />
                {/* Video indicator on the first image as a demo */}
                {index === 0 && data.hasVideo && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/10">
                    <Play className="h-4 w-4 fill-white text-white" />
                  </div>
                )}
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Main image - Left Column */}
      <div className="relative flex-1 overflow-hidden rounded-xl shadow-sm ring-1 ring-black/5 bg-white">
        <div className="flex aspect-[4/3] items-center justify-center p-4 max-h-[420px]">
          <img
            src={data.images[activeIndex]}
            alt={data.title}
            className="max-h-full max-w-full object-contain transition-transform duration-300 ease-out hover:scale-[1.02]"
            loading="eager"
          />
        </div>
        <div className="pointer-events-none absolute inset-0 rounded-xl ring-1 ring-inset ring-black/[0.03]" />
        {/* Counter badge */}
        <span className="pointer-events-none absolute left-3 top-3 z-10 rounded-full bg-white/80 px-2.5 py-0.5 text-[10px] font-bold text-slate-500 shadow-sm backdrop-blur-sm">
          {toPersianDigits(activeIndex + 1)} / {toPersianDigits(data.images.length)}
        </span>
      </div>
    </div>
  )
}

/** ── Real data gallery (Reference vertical-thumb layout with real images) ── */
function RealGallery({ images }: ImageGalleryProps) {
  const safeImages = useMemo(() => {
    // G62-DEV-MEDIA — URLهای نسبی /static/... را به origin بک‌اند متصل کن
    // تا مرورگر آن‌ها را از storefront (بدون پروکسی /static) درخواست نکند.
    return (images || [])
      .filter((img) => !!img?.url)
      .map((img) => ({ ...img, url: resolveMediaUrl(img.url) }))
  }, [images])

  const [activeIndex, setActiveIndex] = useState(0)

  const thumbClass = (isActive: boolean) =>
    [
      "h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-white transition-all duration-200",
      isActive
        ? "ring-2 ring-[#f47b20] ring-offset-1"
        : "ring-1 ring-black/5 hover:ring-[#f47b20]/40",
    ].join(" ")

  if (!safeImages.length) {
    return (
      <div className="flex aspect-square w-full items-center justify-center rounded-xl bg-slate-50">
        <p className="text-xs font-semibold text-slate-400">تصویری ثبت نشده</p>
      </div>
    )
  }

  return (
    <div className="flex gap-3" dir="rtl">
      {/* Thumbnails - Vertical Right Column (Reference style) */}
      {safeImages.length > 1 && (
        <div className="flex w-16 flex-col gap-3 overflow-y-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {safeImages.map((image, index) => (
            <button
              key={image.id || image.url || index}
              type="button"
              onClick={() => setActiveIndex(index)}
              className={thumbClass(index === activeIndex)}
              aria-label={`انتخاب تصویر ${index + 1}`}
            >
              <div className="relative h-full w-full">
                <img
                  src={image.url}
                  alt={`تصویر کوچک ${index + 1}`}
                  className="h-full w-full object-contain"
                  loading="lazy"
                />
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Main image - Left Column */}
      <div className="relative flex-1 overflow-hidden rounded-xl shadow-sm ring-1 ring-black/5 bg-white">
        <div className="flex aspect-[4/3] items-center justify-center p-4 max-h-[420px]">
          <img
            src={safeImages[activeIndex].url}
            alt={`تصویر محصول ${activeIndex + 1}`}
            className="max-h-full max-w-full object-contain transition-transform duration-300 ease-out hover:scale-[1.02]"
            loading="eager"
          />
        </div>
        <div className="pointer-events-none absolute inset-0 rounded-xl ring-1 ring-inset ring-black/[0.03]" />
        {/* Counter badge */}
        <span className="pointer-events-none absolute left-3 top-3 z-10 rounded-full bg-white/80 px-2.5 py-0.5 text-[10px] font-bold text-slate-500 shadow-sm backdrop-blur-sm">
          {toPersianDigits(activeIndex + 1)} / {toPersianDigits(safeImages.length)}
        </span>
      </div>
    </div>
  )
}

const ImageGallery = ({ images, product }: ImageGalleryProps) => {
  if (USE_REFERENCE_FIXTURE) return <ReferenceGallery />
  return <RealGallery images={images} product={product} />
}

export default ImageGallery