"use client"

import { useCallback, useEffect, useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import LocalizedClientLink from "@modules/common/components/localized-client-link"

type Slide = {
  id: number
  title: string
  subtitle: string
  cta1: { label: string; href: string }
  cta2?: { label: string; href: string }
  image: string
  overlay: string
}

const slides: Slide[] = [
  {
    id: 1,
    title: "خانه‌ای هوشمندتر، انتخابی مطمئن‌تر",
    subtitle: "مجموعه‌ای دست‌چین از لوازم خانگی اصیل\nبرای سبک زندگی امروز",
    cta1: { label: "مشاهده محصولات", href: "/store" },
    cta2: { label: "مشاهده دسته‌بندی‌ها", href: "/categories" },
    image: "/images/pexels/30-pexels-photo-7031761.jpeg",
    overlay: "from-[#10213f]/95 via-[#10213f]/60 to-[#10213f]/10",
  },
  {
    id: 2,
    title: "آشپزخانه‌ای برای لحظه‌های ماندگار",
    subtitle: "انتخابی زیبا، کاربردی و ماندگار برای آشپزخانه شما",
    cta1: { label: "مشاهده محصولات", href: "/store" },
    image: "/images/pexels/27-pexels-photo-7028113.jpeg",
    overlay: "from-[#10213f]/95 via-[#10213f]/60 to-[#10213f]/10",
  },
  {
    id: 3,
    title: "فناوری، آرامش و زیبایی در خانه",
    subtitle: "لوازم خانگی مدرن برای سبک زندگی امروز شما",
    cta1: { label: "مشاهده محصولات", href: "/store" },
    image: "/images/pexels/22-pexels-photo-6487954.jpeg",
    overlay: "from-[#10213f]/95 via-[#10213f]/60 to-[#10213f]/10",
  },
  {
    id: 4,
    title: "انتخاب مطمئن از برندهای معتبر",
    subtitle: "کیفیت اصیل، خرید امن و ارسال سریع از آتیکو مارکت",
    cta1: { label: "مشاهده فروشگاه", href: "/store" },
    image: "/images/pexels/31-pexels-photo-7031765.jpeg",
    overlay: "from-[#10213f]/95 via-[#10213f]/60 to-[#10213f]/10",
  },
]

export default function AticoHero() {
  const [current, setCurrent] = useState(0)
  const [isTransitioning, setIsTransitioning] = useState(false)

  const go = useCallback(
    (index: number) => {
      if (isTransitioning) return

      setIsTransitioning(true)
      setCurrent((index + slides.length) % slides.length)

      window.setTimeout(() => setIsTransitioning(false), 500)
    },
    [isTransitioning]
  )

  const previous = () => go(current - 1)
  const next = () => go(current + 1)

  useEffect(() => {
    const timer = window.setInterval(() => {
      go(current + 1)
    }, 5500)

    return () => window.clearInterval(timer)
  }, [current, go])

  const slide = slides[current]

  return (
    <section
      aria-label="پیشنهادهای ویژه آتیکو مارکت"
      className="w-full overflow-hidden"
    >
      <div className="hidden lg:block">
        <div className="relative h-[420px] w-full overflow-hidden xl:h-[480px]">
          <div
            className="absolute inset-0 bg-cover bg-center transition-opacity duration-500"
            style={{ backgroundImage: `url("${slide.image}")` }}
          />
          <div
            className={`absolute inset-0 bg-gradient-to-l ${slide.overlay}`}
          />

          <div className="content-container relative z-10 flex h-full items-center">
            <div className="max-w-xl">
              <h1 className="text-3xl font-black leading-tight text-white xl:text-4xl">
                {slide.title}
              </h1>

              <p className="mt-4 whitespace-pre-line text-base leading-8 text-white/85">
                {slide.subtitle}
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <LocalizedClientLink
                  href={slide.cta1.href}
                  className="rounded-lg bg-[#f47b20] px-6 py-3 text-sm font-black text-white shadow-lg shadow-orange-950/20 transition hover:bg-[#dc6813] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  {slide.cta1.label}
                </LocalizedClientLink>

                {slide.cta2 && (
                  <LocalizedClientLink
                    href={slide.cta2.href}
                    className="rounded-lg border border-white/80 px-6 py-3 text-sm font-black text-white transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  >
                    {slide.cta2.label}
                  </LocalizedClientLink>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={previous}
            aria-label="اسلاید قبلی"
            className="absolute right-4 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur-sm transition hover:bg-white/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <ChevronRight size={20} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={next}
            aria-label="اسلاید بعدی"
            className="absolute left-4 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur-sm transition hover:bg-white/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <ChevronLeft size={20} aria-hidden="true" />
          </button>

          <div className="absolute bottom-5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2">
            {slides.map((item, index) => (
              <button
                key={item.id}
                type="button"
                onClick={() => go(index)}
                aria-label={`نمایش اسلاید ${index + 1}`}
                aria-current={index === current ? "true" : undefined}
                className={`rounded-full transition-all duration-300 ${
                  index === current
                    ? "h-2 w-6 bg-[#f47b20]"
                    : "h-2 w-2 bg-white/50 hover:bg-white/80"
                }`}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="lg:hidden">
        <div className="relative mx-3 my-2 h-[280px] overflow-hidden rounded-xl sm:h-[340px]">
          <div
            className="absolute inset-0 bg-cover bg-center transition-opacity duration-500"
            style={{ backgroundImage: `url("${slide.image}")` }}
          />
          <div
            className={`absolute inset-0 bg-gradient-to-l ${slide.overlay}`}
          />

          <div className="absolute inset-0 z-10 flex items-center p-6">
            <div className="max-w-[70%]">
              <h1 className="text-xl font-black leading-tight text-white">
                {slide.title}
              </h1>

              <p className="mt-2 whitespace-pre-line text-xs leading-6 text-white/85">
                {slide.subtitle}
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <LocalizedClientLink
                  href={slide.cta1.href}
                  className="rounded-md bg-[#f47b20] px-4 py-2 text-xs font-black text-white transition hover:bg-[#dc6813]"
                >
                  {slide.cta1.label}
                </LocalizedClientLink>

                {slide.cta2 && (
                  <LocalizedClientLink
                    href={slide.cta2.href}
                    className="rounded-md border border-white/70 px-4 py-2 text-xs font-black text-white transition hover:bg-white/10"
                  >
                    {slide.cta2.label}
                  </LocalizedClientLink>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={previous}
            aria-label="اسلاید قبلی"
            className="absolute right-2 top-1/2 z-20 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/20 text-white transition hover:bg-white/40"
          >
            <ChevronRight size={16} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={next}
            aria-label="اسلاید بعدی"
            className="absolute left-2 top-1/2 z-20 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/20 text-white transition hover:bg-white/40"
          >
            <ChevronLeft size={16} aria-hidden="true" />
          </button>

          <div className="absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5">
            {slides.map((item, index) => (
              <button
                key={item.id}
                type="button"
                onClick={() => go(index)}
                aria-label={`نمایش اسلاید ${index + 1}`}
                aria-current={index === current ? "true" : undefined}
                className={`rounded-full transition-all duration-300 ${
                  index === current
                    ? "h-1.5 w-5 bg-[#f47b20]"
                    : "h-1.5 w-1.5 bg-white/50"
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
