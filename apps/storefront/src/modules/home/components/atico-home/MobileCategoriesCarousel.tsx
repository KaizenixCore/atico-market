"use client"

import { useEffect, useRef, useState } from "react"
import { Swiper, SwiperSlide } from "swiper/react"
import { Autoplay } from "swiper/modules"
import "swiper/css"
import { CardImage, CardShell, type MobileCard } from "./category-card-parts"

/**
 * G35-Fix2 — mobile-only auto-playing category carousel.
 *
 * Why a separate client component: `/` is a Server Component (it fetches the CMS
 * showcase + the live taxonomy tree), so the Swiper instance must live in its own
 * `"use client"` island. The data is plain JSON (id/handle/name/image/count) and
 * is passed straight down — no fetching happens on the client.
 *
 * Decisions (kept deliberately low-risk):
 *   • Safe option chosen for the hero card: it is NOT pinned above the carousel.
 *     Below `lg` the "دسته‌بندی محصولات" block is a single showcase, so hero and
 *     grid cards are identical squares inside the carousel — no card is bigger,
 *     which removes the old `h-[130px]` squeezed grid entirely.
 *   • Swiper (11.2.10, ALREADY a declared storefront dependency — same library the
 *     other home carousels use) ⇒ nothing new was installed.
 *   • desktop is untouched: this component renders only below the `lg` breakpoint
 *     and the desktop grid keeps its own markup.
 *   • autoplay ~3s, infinite `loop`, `pauseOnMouseEnter` + touch pause so the user
 *     can always read a card, and `prefers-reduced-motion` disables autoplay.
 *   • `slidesPerView: 2.2` ⇒ the next card peeks in, so the row reads as a slider.
 *   • images use `cover` + `object-position: center` (matches the storefront card
 *     and the admin live preview).
 */

/** Breakpoint of the mobile layout (the desktop grid takes over at `lg` = 1024px). */
const DESKTOP_MIN_WIDTH = 1024

/** Autoplay cadence — "~۳ ثانیه هر اسلاید" from the task. */
const AUTOPLAY_DELAY = 3000

type Props = {
  /** all cards, hero first — identical square cards on mobile */
  cards: MobileCard[]
}

export default function MobileCategoriesCarousel({ cards }: Props) {
  // Autoplay is enabled only inside the mobile viewport: resizing to desktop
  // unmounts the Swiper (see the `hidden`/`lg:hidden` wrapper), and this state
  // makes sure the timer never runs when it is not visible.
  const [isMobile, setIsMobile] = useState(false)
  const [autoplayOn, setAutoplayOn] = useState(true)
  const [touchPaused, setTouchPaused] = useState(false)
  // Imperative handle: Swiper's autoplay is started/stopped from an effect instead of
  // relying on the `autoplay` prop changing (a prop flip does not always restart the
  // timer, which is why the first version never moved).
  const swiperRef = useRef<any>(null)

  // Autoplay runs only inside the mobile viewport, never under prefers-reduced-motion,
  // and is temporarily suspended while the user is touching a slide. Declared BEFORE
  // the effects because it is their dependency.
  const autoplayActive = isMobile && autoplayOn && !touchPaused

  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${DESKTOP_MIN_WIDTH - 1}px)`)
    const sync = () => setIsMobile(mq.matches)
    sync()
    mq.addEventListener("change", sync)

    // prefers-reduced-motion ⇒ no autoplay (swipe still works)
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)")
    const syncMotion = () => setAutoplayOn(!motion.matches)
    syncMotion()
    motion.addEventListener("change", syncMotion)

    return () => {
      mq.removeEventListener("change", sync)
      motion.removeEventListener("change", syncMotion)
    }
  }, [])

  // Imperative autoplay control — mounting/starting the timer here is what actually
  // gets the carousel moving (flipping the `autoplay` prop alone did not).
  useEffect(() => {
    const s = swiperRef.current
    if (!s?.autoplay) return
    if (autoplayActive) s.autoplay.start()
    else s.autoplay.stop()
  }, [autoplayActive])

  if (cards.length === 0) return null

  // Loop needs more slides than the visible count; with fewer cards the track is
  // already fully on screen, so an infinite loop would be a no-op (or jittery).
  const loop = cards.length > 3

  return (
    <div
      className="py-3"
      onTouchStart={() => setTouchPaused(true)}
      onTouchEnd={() => setTouchPaused(false)}
      onTouchCancel={() => setTouchPaused(false)}
    >
      <Swiper
        dir="rtl"
        modules={[Autoplay]}
        onSwiper={(s) => {
          swiperRef.current = s
          // RTL track origin is recalculated from the rtl translate (no-op when rtl).
          s.changeLanguageDirection?.("rtl")
          // Effective switch: only run inside the mobile viewport (the instance also
          // exists on desktop where the wrapper is CSS-hidden).
          if (autoplayActive) s.autoplay?.start()
        }}
        slidesPerView={2.2}
        spaceBetween={12}
        loop={loop}
        loopAdditionalSlides={1}
        watchSlidesProgress
        autoplay={{ delay: AUTOPLAY_DELAY, disableOnInteraction: false, pauseOnMouseEnter: true, stopOnLastSlide: false }}
        centeredSlides={false}
        grabCursor
        // G35-Fix4 — anti-FOUC: قبل از initialize شدن Swiper (SSR/اولین درد پیکسل),
        // `.swiper-slide` استایل پیش‌فرض `width:100%` دارد و کارت `w-full aspect-square`
        // به مربع بزرگ (اندازه‌گیری‌شده: ۲۸۶×۲۸۶ در ۳۹۰px) می‌شود و بعد از hydration باگ
        // به ۱۲۳ جمع می‌شود (فلش گزارش‌شده). این قانون، عرضِ اسلاید را برای حالت گذرا
        // به مقدار نهاییِ موبایل (۱۲۳) می‌بندد؛ بعد از init، Swiper عرض را به‌صورت inline
        // اعمال می‌کند که اولویت آن از کلاس CSS بالاتر است ⇒ اندازهٔ نهایی کاملاً بدون
        // تغییر می‌ماند (برخلاف max-width که نهاییِ ۲۷۰px را در تبلت خفه می‌کرد).
        className="!px-4 !overflow-hidden [&_.swiper-slide]:w-[123px]"
      >
        {cards.map((cat) => (
          <SwiperSlide key={cat.id}>
            <CardShell
              href={cat.handle ? `/categories/${cat.handle}` : null}
              // Square card, identical for EVERY card (hero included): the CMS art is
              // 220×300 portrait, so `cover` crops its edges to a clean square instead
              // of the old squeezed 137×130 grid cell.
              // `block` is REQUIRED: a bare <a> is display:inline inside a
              // block-level Swiper slide, and then `w-full`/`aspect-square` collapse to
              // 0×0 (measured: card 0x0 while the slide was 123px wide).
              className="relative block rounded-xl overflow-hidden group bg-gray-50 w-full aspect-square"
            >
              <CardImage image={cat.mobileImage || cat.image} alt={cat.name} sizes="45vw" fit="cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/15 to-transparent" />
              <div className="absolute bottom-0 right-0 left-0 p-3 text-white">
                <p className="font-semibold text-sm">{cat.name}</p>
                <p className="text-[11px] text-white/80">{cat.count ? `${cat.count} محصول` : ''}</p>
              </div>
            </CardShell>
          </SwiperSlide>
        ))}
      </Swiper>
    </div>
  )
}
