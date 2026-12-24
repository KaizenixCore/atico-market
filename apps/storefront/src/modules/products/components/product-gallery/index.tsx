"use client"

import { HttpTypes } from "@medusajs/types"
import { useMemo, useState, useCallback, useRef, useEffect } from "react"
import {
  USE_REFERENCE_FIXTURE,
  REFERENCE_PRODUCT,
} from "@modules/products/data/pdp-reference-fixture"
import { toPersianDigits } from "@lib/util/fa-num"
import { Dialog, DialogPanel } from "@headlessui/react"
import { X, ChevronLeft, ChevronRight, ZoomIn, Play, ExternalLink, PlayCircle } from "lucide-react"
import { Swiper, SwiperSlide } from "swiper/react"
import { Navigation, Pagination } from "swiper/modules"
import "swiper/css"
import "swiper/css/navigation"
import "swiper/css/pagination"
import { parseVideoUrl } from "@lib/util/video"
import { resolveMediaUrl } from "@lib/public-urls"
import { resolveProductBadge } from "@lib/badge"
import { ProductRibbon } from "../../../../components/ProductRibbon"

/** Toggle inline video play in main gallery area (default: off — click opens modal) */
const ENABLE_INLINE_VIDEO_PLAY = false

/* ── Digikala-style blurred video cover ──────────────── */
function VideoCover({ poster, compact, className }: { poster?: string; compact?: boolean; className?: string }) {
  const btnSize = compact ? "h-7 w-7" : "h-16 w-16"
  const iconSize = compact ? "h-3 w-3" : "h-8 w-8"
  return (
    <div className={"group relative w-full h-full flex items-center justify-center overflow-hidden cursor-pointer" + (className ? " " + className : "")}>
      {/* L1: Blurred backdrop */}
      {poster && (
        <img
          src={poster}
          alt=""
          className="absolute inset-0 w-full h-full object-cover scale-125 blur-2xl opacity-70 select-none pointer-events-none"
          aria-hidden
          loading="lazy"
        />
      )}
      {/* L2: Crisp subject */}
      {poster && (
        <img
          src={poster}
          alt=""
          className="absolute inset-0 w-full h-full object-contain select-none pointer-events-none"
          loading="lazy"
        />
      )}
      {/* L3: Scrim gradient */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-black/10 to-black/30" />
      {/* L4: Play button */}
      <div className={"relative z-10 rounded-full bg-white/20 backdrop-blur-md ring-1 ring-white/40 shadow-xl shadow-black/30 flex items-center justify-center transition-transform duration-300 ease-out group-hover:scale-110 " + btnSize}
        style={{ transform: 'translateX(2px)' }}>
        <svg className={iconSize + " text-white ml-0.5"} fill="currentColor" viewBox="0 0 24 24">
          <path d="M8 5v14l11-7z" />
        </svg>
      </div>
      {/* L5: Badge (full variant only) */}
      {!compact && (
        <span className="absolute top-2 right-2 z-10 bg-black/55 backdrop-blur-sm text-white text-xs rounded-full px-2.5 py-1 select-none">
          ویدیو
        </span>
      )}
    </div>
  )
}

/* ── Media item type (image or video) ──────────────────────── */
type MediaItem = {
  type: "image"
  url: string
  id?: string
} | {
  type: "video"
  url: string
  platform: "youtube" | "aparat" | "upload" | "iframe"
  videoId?: string
  embedUrl?: string
  aspectRatio?: number
  poster?: string
  displayTitle: string
}

type ImageGalleryProps = {
  images: HttpTypes.StoreProductImage[]
  product?: HttpTypes.StoreProduct
}

/* ── Helper: build media items from product data ──────────── */
function buildMediaItems(
  images: HttpTypes.StoreProductImage[],
  product?: HttpTypes.StoreProduct
): MediaItem[] {
  const result: MediaItem[] = []

  // Add images first
  // G62-DEV-MEDIA — URLهای نسبی /static/... را به origin بک‌اند متصل کن
  // تا مرورگر آن‌ها را از storefront درخواست نکند (storefront /static را
  // پروکسی نمی‌کند → 404).
  for (const img of images || []) {
    if (img?.url) {
      result.push({ type: "image", url: resolveMediaUrl(img.url), id: img.id })
    }
  }

  // Add videos from metadata (appended after images)
  const metadata = product?.metadata as Record<string, unknown> | undefined
  const rawVideos = metadata?.videos
  if (Array.isArray(rawVideos)) {
    for (const v of rawVideos) {
      if (typeof v === "object" && v !== null && "url" in v) {
        const videoType = String((v as any).type || "youtube")
        const videoUrl = String(v.url)

        if (videoType === "upload") {
          // Direct file upload — no parsing needed
          const posterUrl = product?.thumbnail || (images?.[0]?.url) || undefined
          result.push({
            type: "video",
            url: videoUrl,
            platform: "upload",
            poster: posterUrl,
            displayTitle: "ویدیو • آپلود شده",
          })
        } else {
          // YouTube or Aparat — parse the URL/embed
          const parsed = parseVideoUrl(videoUrl)
          if (parsed) {
            const posterUrl = product?.thumbnail || (images?.[0]?.url) || undefined
          result.push({
              type: "video",
              url: "#video",
              platform: parsed.platform,
              videoId: parsed.videoId,
              embedUrl: parsed.embedUrl,
              aspectRatio: parsed.aspectRatio,
              poster: posterUrl,
              displayTitle: parsed.displayTitle,
            })
          }
        }
      }
    }
  }

  return result
}

/* ──────────────────────────────────────────────
   Zoom lens component (desktop only)
   ────────────────────────────────────────────── */
function ZoomLens({
  src,
  alt,
  isMobile,
}: {
  src: string
  alt: string
  isMobile: boolean
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)
  const [lensPos, setLensPos] = useState({ x: 0, y: 0 })
  const [showLens, setShowLens] = useState(false)
  const [bgPos, setBgPos] = useState("0% 0%")
  const [imgBox, setImgBox] = useState<{ left: number; top: number; width: number; height: number } | null>(null)

  /** G38 — the rect the photo ACTUALLY occupies inside the box: `object-contain`
      letterboxes, so the element rect (the box) is NOT the image rect. Zoom math
      must use this rect, otherwise the magnified layer drifts off the photo. */
  const measureImgBox = useCallback(() => {
    const c = containerRef.current
    const im = imgRef.current
    if (!c || !im) return null
    const cw = c.clientWidth
    const ch = c.clientHeight
    const iw = im.naturalWidth || cw
    const ih = im.naturalHeight || ch
    if (!cw || !ch || !iw || !ih) return null
    const scale = Math.min(cw / iw, ch / ih)
    const width = iw * scale
    const height = ih * scale
    return { left: (cw - width) / 2, top: (ch - height) / 2, width, height }
  }, [])

  /** G38 — CSS `url()` MUST be quoted: the catalogue stores file names with a raw
      space (`.../Untitled design.png`) and `url(...Untitled design.png)` is an
      invalid declaration that the CSSOM silently DROPS — the zoom layer then
      painted nothing at all (which is why the lens looked empty/white). Embedded
      whitespace is normalised and `"` escaped so any file name survives. */
  const zoomBg = useMemo(() => {
    const clean = (src || "")
      .split("\n")
      .join("")
      .split("\r")
      .join("")
      .split("\t")
      .join("")
      .split(" ")
      .join("%20")
      .split('"')
      .join("%22")
    return clean ? `url("${clean}")` : undefined
  }, [src])

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!containerRef.current || isMobile) return
      const rect = containerRef.current.getBoundingClientRect()
      const x = e.clientX - rect.left
      const y = e.clientY - rect.top
      setLensPos({ x, y })
      const box = measureImgBox()
      if (box && box.width > 0 && box.height > 0) {
        const px = Math.min(Math.max((x - box.left) / box.width, 0), 1)
        const py = Math.min(Math.max((y - box.top) / box.height, 0), 1)
        setBgPos(`${px * 100}% ${py * 100}%`)
      } else {
        setBgPos(`${(x / rect.width) * 100}% ${(y / rect.height) * 100}%`)
      }
    },
    [isMobile, measureImgBox]
  )

  useEffect(() => {
    const update = () => setImgBox(measureImgBox())
    update()
    window.addEventListener("resize", update)
    return () => window.removeEventListener("resize", update)
  }, [measureImgBox, src])

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full cursor-crosshair overflow-hidden"
      onMouseMove={handleMouseMove}
      onMouseEnter={() => !isMobile && setShowLens(true)}
      onMouseLeave={() => setShowLens(false)}
    >
      {/* Base image */}
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        className="h-full w-full object-contain select-none transition-transform duration-300 ease-out"
        draggable={false}
        onLoad={() => setImgBox(measureImgBox())}
      />

      {/* Zoom lens overlay */}
      {showLens && !isMobile && (
        <>
          {/* Zoomed result — G38: anchored to the RENDERED image rect (the
              letterboxed area of `object-contain`), NOT to the whole box, so the
              250% background stays glued to the photo pixel under the cursor. */}
          {imgBox && zoomBg && (
            <div
              className="pointer-events-none absolute z-10 bg-no-repeat"
              style={{
                left: imgBox.left,
                top: imgBox.top,
                width: imgBox.width,
                height: imgBox.height,
                backgroundImage: zoomBg,
                backgroundSize: "250%",
                backgroundPosition: bgPos,
              }}
            />
          )}
          {/* Lens indicator — stays ABOVE the zoom layer (z-20 > z-10) so the
              circle is the magnifier window and the 9999px shadow dims the rest. */}
          <div
            className="pointer-events-none absolute z-20 border-2 border-[#f47b20]/60 bg-white/10 backdrop-blur-[1px] rounded-full"
            style={{
              width: 120,
              height: 120,
              left: lensPos.x - 60,
              top: lensPos.y - 60,
              boxShadow: "0 0 0 9999px rgba(0,0,0,0.3)",
            }}
          />
        </>
      )}
    </div>
  )
}

/* ──────────────────────────────────────────────
   Fullscreen Modal
   ────────────────────────────────────────────── */
function FullscreenModal({
  mediaItems,
  activeIndex,
  onClose,
  onPrev,
  onNext,
}: {
  mediaItems: MediaItem[]
  activeIndex: number
  onClose: () => void
  onPrev: () => void
  onNext: () => void
}) {
  const current = mediaItems[activeIndex]
  const [iframeLoaded, setIframeLoaded] = useState(false)
  const [iframeTimedOut, setIframeTimedOut] = useState(false)
  const iframeTimedOutRef = useRef(false)

  // Reset iframe state when index changes
  useEffect(() => {
    setIframeLoaded(false)
    setIframeTimedOut(false)
    iframeTimedOutRef.current = false
  }, [activeIndex])

  return (
    <Dialog open onClose={onClose} className="relative z-50">
      {/* Backdrop */}
      <div className="fixed inset-0 bg-black/90 backdrop-blur-sm" aria-hidden="true" />

      {/* Full-screen panel */}
      <div className="fixed inset-0 flex items-center justify-center p-2 md:p-6">
        <DialogPanel className="relative flex h-full w-full max-w-5xl flex-col items-center justify-center">
          {/* Close button */}
          <button
            type="button"
            onClick={onClose}
            className="absolute right-2 top-2 z-30 flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white/70 backdrop-blur-sm transition-colors hover:bg-white/20 hover:text-white"
            aria-label="بستن"
          >
            <X className="h-5 w-5" />
          </button>

          {/* Counter */}
          <span className="absolute left-4 top-4 z-30 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-white/80 backdrop-blur-sm">
            {toPersianDigits(activeIndex + 1)} / {toPersianDigits(mediaItems.length)}
          </span>

          {/* Prev / Next arrows */}
          {mediaItems.length > 1 && (
            <>
              <button
                type="button"
                onClick={onPrev}
                className="absolute right-4 top-1/2 z-30 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white/70 backdrop-blur-sm transition-colors hover:bg-white/20 hover:text-white"
                aria-label="قبلی"
              >
                <ChevronRight className="h-6 w-6" />
              </button>
              <button
                type="button"
                onClick={onNext}
                className="absolute left-4 top-1/2 z-30 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white/70 backdrop-blur-sm transition-colors hover:bg-white/20 hover:text-white"
                aria-label="بعدی"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>
            </>
          )}

          {/* Content: Image or Video */}
          {current?.type === "video" ? (
            <div className="flex h-full w-full items-center justify-center px-16">
              {current.platform === "upload" ? (
                /* Native video player for uploaded files */
                <video
                  controls
                  preload="none"
                  className="max-h-full max-w-full rounded-xl"
                  
                >
                  <source src={current.url} type="video/mp4" />
                  مرورگر شما از پخش ویدیو پشتیبانی نمی‌کند
                </video>
              ) : (
                /* YouTube / Aparat embed */
                <div className="relative w-full max-w-4xl rounded-xl overflow-hidden bg-black"
                  style={{ paddingBottom: `${current.aspectRatio || 56.25}%` }}>
                  {iframeLoaded ? (
                    <div className="absolute inset-0">
                      {iframeTimedOut ? (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black p-6 text-center">
                          <p className="text-sm font-medium text-white/80">پخش ویدیو در حال حاضر ممکن نیست.</p>
                          <p className="text-xs text-white/50">ممکن است دسترسی به سرویس ویدیو محدود شده باشد.</p>
                          <div className="flex gap-3 mt-1">
                            <a
                              href={current.platform === "youtube" ? `https://www.youtube.com/watch?v=${current.videoId}` : current.embedUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded-full bg-white/20 px-4 py-2 text-xs font-medium text-white backdrop-blur-sm transition-colors hover:bg-white/30"
                            >
                              باز کردن در {current.platform === "youtube" ? "یوتیوب" : "آپارات"}
                            </a>
                            <button
                              type="button"
                              onClick={() => { setIframeLoaded(false); setIframeTimedOut(false); iframeTimedOutRef.current = false; setTimeout(() => setIframeLoaded(true), 100); }}
                              className="rounded-full bg-white/20 px-4 py-2 text-xs font-medium text-white backdrop-blur-sm transition-colors hover:bg-white/30"
                            >
                              تلاش دوباره
                            </button>
                          </div>
                        </div>
                      ) : (
                        <iframe
                          src={current.embedUrl + (current.platform === "youtube" ? "&autoplay=1" : current.platform === "aparat" ? "&autoplay=true" : "")}
                          title={current.displayTitle}
                          className="absolute inset-0 h-full w-full"
                          allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
                          allowFullScreen
                          referrerPolicy="strict-origin-when-cross-origin"
                          loading="lazy"
                          onLoad={() => { iframeTimedOutRef.current = false; setIframeTimedOut(false); }}
                        />
                      )}
                    </div>
                  ) : (
                    <div className="absolute inset-0 cursor-pointer" onClick={() => { setIframeLoaded(true); iframeTimedOutRef.current = false; setIframeTimedOut(false); setTimeout(() => { if (!iframeTimedOutRef.current) setIframeTimedOut(true); }, 8000); }}>
                      <VideoCover poster={current.poster} className="h-full w-full" />
                    </div>
                  )}

                </div>
              )}
            </div>
          ) : (
            <div className="flex h-full w-full items-center justify-center px-16">
              <img
                src={current?.url}
                alt={`تصویر ${activeIndex + 1}`}
                className="max-h-full max-w-full object-contain"
              />
            </div>
          )}
        </DialogPanel>
      </div>
    </Dialog>
  )
}

/* ──────────────────────────────────────────────
   Thumbnail strip (horizontal scroll)
   ────────────────────────────────────────────── */
function ThumbnailStrip({
  mediaItems,
  activeIndex,
  onSelect,
}: {
  mediaItems: MediaItem[]
  activeIndex: number
  onSelect: (index: number) => void
}) {
  const swiperRef = useRef<any>(null)

  const goPrev = useCallback(() => {
    const s = swiperRef.current
    if (!s || s.destroyed) return
    if (s.isBeginning) s.slideTo(s.slides.length - 1, 300)
    else s.slidePrev(300)
  }, [])

  const goNext = useCallback(() => {
    const s = swiperRef.current
    if (!s || s.destroyed) return
    if (s.isEnd) s.slideTo(0, 300)
    else s.slideNext(300)
  }, [])

  const thumbClass = (isActive: boolean) =>
    [
      "relative h-16 w-16 overflow-hidden rounded-xl transition-all duration-200",
      "cursor-pointer select-none",
      isActive
        ? "ring-2 ring-orange-500 ring-offset-1 opacity-100"
        : "opacity-60 hover:opacity-100",
    ].join(" ")

  return (
    <div className="group relative mt-2 shrink-0">
      {/* Prev button */}
      <button
        type="button"
        onClick={goPrev}
        className="absolute right-0 top-1/2 -translate-y-1/2 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-white shadow-md border border-slate-200 opacity-0 group-hover:opacity-100 transition-opacity duration-200 hover:bg-slate-50 hover:shadow-lg"
        aria-label="Previous thumbnails"
      >
        <ChevronRight className="h-4 w-4 text-slate-600" />
      </button>

      <Swiper
        modules={[Navigation]}
        slidesPerView="auto"
        spaceBetween={8}
        rewind={true}
        speed={200}
        slidesPerGroupAuto={true}
        slidesOffsetBefore={8}
        slidesOffsetAfter={8}
        onSwiper={(swiper) => { swiperRef.current = swiper }}
        dir="rtl"
        className="w-full !p-1.5 [&_.swiper-slide]:!w-auto"
      >
        {mediaItems.map((media, index) => (
          <SwiperSlide key={media.type === "image" ? (media.id || media.url || index) : `video-${index}`}>
            <button
              type="button"
              onClick={() => onSelect(index)}
              className={thumbClass(index === activeIndex)}
              aria-label={`انتخاب ${media.type === "video" ? "ویدیو" : "تصویر"} ${index + 1}`}
            >
              <div className="relative h-16 w-16">
                {media.type === "video" ? (
                  <VideoCover compact poster={media.poster} className="h-full w-full" />
                ) : (
                  <img
                    src={media.url}
                    alt={`تصویر کوچک ${index + 1}`}
                    className="h-full w-full object-contain p-0.5"
                    loading="lazy"
                  />
                )}
              </div>
            </button>
          </SwiperSlide>
        ))}
      </Swiper>

      {/* Next button */}
      <button
        type="button"
        onClick={goNext}
        className="absolute left-0 top-1/2 -translate-y-1/2 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-white shadow-md border border-slate-200 opacity-0 group-hover:opacity-100 transition-opacity duration-200 hover:bg-slate-50 hover:shadow-lg"
        aria-label="Next thumbnails"
      >
        <ChevronLeft className="h-4 w-4 text-slate-600" />
      </button>
    </div>
  )
}

/* ──────────────────────────────────────────────
   Mobile Swiper (swipeable on touch devices)
   ────────────────────────────────────────────── */
function MobileSwiper({
  mediaItems,
  activeIndex,
  onSlideChange,
  onOpenModal,
}: {
  mediaItems: MediaItem[]
  activeIndex: number
  onSlideChange: (index: number) => void
  onOpenModal: () => void
}) {
  return (
    <div className="relative">
      <Swiper
        modules={[Navigation, Pagination]}
        spaceBetween={0}
        slidesPerView={1}
        initialSlide={activeIndex}
        onSlideChange={(swiper) => onSlideChange(swiper.activeIndex)}
        pagination={{ clickable: true, dynamicBullets: true }}
        navigation={false}
        dir="rtl"
        className="w-full"
      >
        {mediaItems.map((media, index) => (
          <SwiperSlide key={media.type === "image" ? (media.id || media.url || index) : `video-${index}`}>
            <div
              className="flex aspect-[4/5] items-center justify-center max-h-[420px] cursor-pointer"
              onClick={onOpenModal}
            >
              {media.type === "video" ? (
                <VideoCover poster={media.poster} className="h-full w-full" />
              ) : (
                <img
                  src={media.url}
                  alt={`تصویر ${index + 1}`}
                  className="h-full w-full object-contain select-none"
                  draggable={false}
                />
              )}
            </div>
          </SwiperSlide>
        ))}
      </Swiper>
    </div>
  )
}

/* ──────────────────────────────────────────────
   Gallery layout (shared between Reference & Real)
   ────────────────────────────────────────────── */
function GalleryLayout({
  mediaItems,
  activeIndex,
  isMobile,
  isModalOpen,
  onSelect,
  onOpenModal,
  onCloseModal,
  onPrev,
  onNext,
  title,
  inlinePlayIndex,
  setInlinePlayIndex,
  badge,
}: {
  mediaItems: MediaItem[]
  activeIndex: number
  isMobile: boolean
  isModalOpen: boolean
  onSelect: (index: number) => void
  onOpenModal: () => void
  onCloseModal: () => void
  onPrev: () => void
  onNext: () => void
  title: string
  inlinePlayIndex: number | null
  setInlinePlayIndex: (i: number | null) => void
  badge: { key: string; label: string; color: string } | null
}) {
  const current = mediaItems[activeIndex]

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-white" dir="rtl">
      {/* Main media area — G36-K: takes its height from the grid row (h-full /
          flex-1), NOT from a fixed aspect ratio, so the gallery column is always
          EXACTLY as tall as the info column. On mobile the columns stack, so the
          box needs its OWN height (`min-h-[320px]`) — released from md up where
          the row dictates it. The image stays `object-contain` (see ZoomLens):
          it letterboxes when the box ratio ≠ the image ratio but is NEVER
          cropped or stretched. */}
      <div className="relative w-full flex-1 min-h-[320px] md:min-h-[340px] overflow-hidden">
        {/* Product badge (ribbon) — top-right, RTL */}
        <ProductRibbon badge={badge} />
        {isMobile ? (
          <MobileSwiper
            mediaItems={mediaItems}
            activeIndex={activeIndex}
            onSlideChange={onSelect}
            onOpenModal={onOpenModal}
          />
        ) : current?.type === "video" ? (
          <div className="relative w-full h-full">
            {ENABLE_INLINE_VIDEO_PLAY && inlinePlayIndex === activeIndex ? (
              <div className="relative w-full h-full bg-black overflow-hidden">
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="w-full max-w-full max-h-full" style={{ aspectRatio: current.aspectRatio || 16/9 }}>
                    <iframe
                      src={current.embedUrl + (current.platform === "youtube" ? "&autoplay=1" : current.platform === "aparat" ? "&autoplay=true" : "")}
                      title={current.displayTitle}
                      className="w-full h-full"
                      allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
                      allowFullScreen
                      referrerPolicy="strict-origin-when-cross-origin"
                      loading="lazy"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="w-full h-full cursor-pointer" onClick={onOpenModal}>
                <VideoCover poster={current.poster} className="h-full w-full" />
              </div>
            )}
            {/* Expand button */}
            <button
              type="button"
              onClick={onOpenModal}
              className="absolute left-3 top-3 z-10 flex items-center gap-1.5 rounded-full bg-black/40 backdrop-blur-sm px-2.5 py-1.5 text-[10px] font-bold text-white transition-colors hover:bg-black/60"
              aria-label="تمام‌صفحه"
            >
              <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4"/></svg>
              <span>تمام‌صفحه</span>
            </button>
          </div>
        ) : (
          <div className="absolute inset-0">
            <ZoomLens
              src={current?.url || ""}
              alt={title}
              isMobile={isMobile}
            />
          </div>
        )}

        {/* Click to expand button (desktop) */}
        {!isMobile && (
          <button
            type="button"
            onClick={onOpenModal}
            className="pointer-events-auto absolute left-3 top-3 z-10 flex items-center gap-1.5 rounded-full bg-black/40 backdrop-blur-sm px-2.5 py-1.5 text-[10px] font-bold text-white transition-colors hover:bg-black/60"
            aria-label="بزرگ‌نمایی"
          >
            <ZoomIn className="h-3 w-3" />
            <span>بزرگ‌نمایی</span>
          </button>
        )}
      </div>

      {/* Thumbnails (desktop only) */}
      {!isMobile && mediaItems.length > 1 && (
        <ThumbnailStrip
          mediaItems={mediaItems}
          activeIndex={activeIndex}
          onSelect={onSelect}
        />
      )}

      {/* Fullscreen modal */}
      {isModalOpen && (
        <FullscreenModal
          mediaItems={mediaItems}
          activeIndex={activeIndex}
          onClose={onCloseModal}
          onPrev={onPrev}
          onNext={onNext}
        />
      )}
    </div>
  )
}

/* ──────────────────────────────────────────────
   useGalleryState hook (shared logic)
   ────────────────────────────────────────────── */
function useGalleryState(mediaItems: MediaItem[]) {
  const [activeIndex, setActiveIndex] = useState(0)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isMobile, setIsMobile] = useState(false)
  const [inlinePlayIndex, setInlinePlayIndex] = useState<number | null>(null)

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 640)
    check()
    window.addEventListener("resize", check)
    return () => window.removeEventListener("resize", check)
  }, [])

  const handlePrev = useCallback(() => {
    setInlinePlayIndex(null)
    setActiveIndex((prev) => (prev === 0 ? mediaItems.length - 1 : prev - 1))
  }, [mediaItems.length])

  const handleNext = useCallback(() => {
    setInlinePlayIndex(null)
    setActiveIndex((prev) => (prev === mediaItems.length - 1 ? 0 : prev + 1))
  }, [mediaItems.length])

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (!isModalOpen) return
      if (e.key === "ArrowRight") handlePrev()
      if (e.key === "ArrowLeft") handleNext()
    },
    [isModalOpen, handlePrev, handleNext]
  )

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [handleKeyDown])

  return {
    activeIndex,
    isModalOpen,
    isMobile,
    setActiveIndex,
    setIsModalOpen,
    inlinePlayIndex,
    setInlinePlayIndex,
    handlePrev,
    handleNext,
  }
}

/* ──────────────────────────────────────────────
   Reference Gallery (fixture)
   ────────────────────────────────────────────── */
function ReferenceGallery() {
  const data = REFERENCE_PRODUCT
  const mediaItems = useMemo(() => {
    const items: MediaItem[] = data.images.map((url) => ({ type: "image" as const, url, id: url }))
    // Add videos from fixture
    if (data.videoUrls?.length) {
      for (const v of data.videoUrls) {
        const parsed = parseVideoUrl(v.url)
        if (parsed) {
          items.push({
            type: "video",
            url: "#video",
            platform: parsed.platform,
            videoId: parsed.videoId,
            embedUrl: parsed.embedUrl,
            aspectRatio: parsed.aspectRatio,
            poster: data.images?.[0],
            displayTitle: parsed.displayTitle,
          })
        }
      }
    }
    return items
  }, [data.images, data.videoUrls])

  const {
    activeIndex,
    isModalOpen,
    isMobile,
    setActiveIndex,
    setIsModalOpen,
    inlinePlayIndex,
    setInlinePlayIndex,
    handlePrev,
    handleNext,
  } = useGalleryState(mediaItems)

  if (!mediaItems.length) {
    return (
      <div className="flex aspect-square w-full items-center justify-center rounded-2xl bg-slate-50">
        <p className="text-xs font-semibold text-slate-400">تصویری ثبت نشده</p>
      </div>
    )
  }

  return (
    <GalleryLayout
      mediaItems={mediaItems}
      activeIndex={activeIndex}
      isMobile={isMobile}
      isModalOpen={isModalOpen}
      onSelect={setActiveIndex}
      onOpenModal={() => setIsModalOpen(true)}
      onCloseModal={() => setIsModalOpen(false)}
      onPrev={handlePrev}
      onNext={handleNext}
      title={data.title}
      inlinePlayIndex={inlinePlayIndex}
      setInlinePlayIndex={setInlinePlayIndex}
      badge={null}
    />
  )
}

/* ──────────────────────────────────────────────
   Real Gallery (real Medusa data)
   ────────────────────────────────────────────── */
function RealGallery({ images, product }: ImageGalleryProps) {
  const mediaItems = useMemo(() => {
    return buildMediaItems(images || [], product)
  }, [images, product])

  const {
    activeIndex,
    isModalOpen,
    isMobile,
    setActiveIndex,
    setIsModalOpen,
    inlinePlayIndex,
    setInlinePlayIndex,
    handlePrev,
    handleNext,
  } = useGalleryState(mediaItems)

  // Resolve the product badge (manual / auto / none) from product.metadata.badge
  const badge = resolveProductBadge(product)

  if (!mediaItems.length) {
    return (
      <div className="flex aspect-square w-full items-center justify-center rounded-2xl bg-slate-50">
        <p className="text-xs font-semibold text-slate-400">تصویری ثبت نشده</p>
      </div>
    )
  }

  return (
    <GalleryLayout
      mediaItems={mediaItems}
      activeIndex={activeIndex}
      isMobile={isMobile}
      isModalOpen={isModalOpen}
      onSelect={setActiveIndex}
      onOpenModal={() => setIsModalOpen(true)}
      onCloseModal={() => setIsModalOpen(false)}
      onPrev={handlePrev}
      onNext={handleNext}
      title={`تصویر محصول ${activeIndex + 1}`}
      inlinePlayIndex={inlinePlayIndex}
      setInlinePlayIndex={setInlinePlayIndex}
      badge={badge}
    />
  )
}

/* ──────────────────────────────────────────────
   Exported component
   ────────────────────────────────────────────── */
const ProductGallery = ({ images, product }: ImageGalleryProps) => {
  if (USE_REFERENCE_FIXTURE) return <ReferenceGallery />
  return <RealGallery images={images} product={product} />
}

export default ProductGallery