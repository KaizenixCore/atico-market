"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { CmsHeroSlide } from "@lib/data/content";

// G12 — Fallback slides (E1): current live-site images. Used only when the CMS
// returns nothing or the request fails; the homepage must never break.
const fallbackSlides: CmsHeroSlide[] = [
  {
    id: "1",
    cta1: { href: "/store", newTab: false },
    image: { url: "/images/pexels/30-pexels-photo-7031761.jpeg", alt: "خانه هوشمند" },
  },
  {
    id: "2",
    cta1: { href: "/categories/kitchen", newTab: false },
    image: { url: "/images/pexels/27-pexels-photo-7028113.jpeg", alt: "آشپزخانه" },
  },
  {
    id: "3",
    cta1: { href: "/categories/smart-home", newTab: false },
    image: { url: "/images/pexels/22-pexels-photo-6487954.jpeg", alt: "خانه هوشمند" },
  },
  {
    id: "4",
    cta1: { href: "/brands", newTab: false },
    image: { url: "/images/pexels/31-pexels-photo-7031765.jpeg", alt: "برندهای معتبر" },
  },
];

export default function HeroSlider({ slides: cmsSlides }: { slides?: CmsHeroSlide[] }) {
  // E1: if CMS provided usable slides, use them; otherwise the exact fallback.
  const slides = cmsSlides && cmsSlides.length > 0 ? cmsSlides : fallbackSlides;

  const [current, setCurrent] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [broken, setBroken] = useState<Record<string, boolean>>({});

  const go = useCallback(
    (index: number) => {
      if (isTransitioning) return;
      setIsTransitioning(true);
      setCurrent((index + slides.length) % slides.length);
      setTimeout(() => setIsTransitioning(false), 500);
    },
    [isTransitioning, slides.length]
  );

  const prev = () => go(current - 1);
  const next = () => go(current + 1);

  useEffect(() => {
    const timer = setInterval(() => go(current + 1), 5000);
    return () => clearInterval(timer);
  }, [current, go]);

  const slide = slides[current];
  // G12 — the whole slide image is the link (single link field = cta1.href).
  const href = slide.cta1?.href?.trim() || "";
  const newTab = !!slide.cta1?.newTab;
  const alt = slide.image?.alt?.trim() || "";
  const desktopSrc = slide.image?.url ?? "";
  const mobileSrc = slide.image?.mobileUrl ?? desktopSrc;
  const markBroken = useCallback(
    (id: string) => setBroken((prev) => (prev[id] ? prev : { ...prev, [id]: true })),
    []
  );
  const renderHeroImage = (src: string, mobile: boolean) => {
    if (!src || broken[slide.id]) return <div className="absolute inset-0 bg-slate-200" />;
    return (
      <Image
        src={src}
        alt={alt}
        fill
        priority={!mobile}
        sizes="100vw"
        className="absolute inset-0 object-cover transition-all duration-700"
        onError={() => markBroken(slide.id)}
      />
    );
  };
  const heroLink = (mobile: boolean) =>
    href ? (
      <Link
        href={href}
        target={newTab ? "_blank" : undefined}
        rel={newTab ? "noopener noreferrer" : undefined}
        aria-label={alt || href}
        className="absolute inset-0 z-0 block"
      >
        {renderHeroImage(mobile ? mobileSrc : desktopSrc, mobile)}
      </Link>
    ) : (
      renderHeroImage(mobile ? mobileSrc : desktopSrc, mobile)
    );

  return (
    <section className="relative w-full px-3 pt-3 sm:px-4 sm:pt-4 lg:px-6 lg:pt-4">
      {/* Desktop Hero — G12: full-brightness image (no overlay/scrim), whole image clickable. */}
      <div className="hidden lg:block">
        <div className="relative content-container h-[340px] xl:h-[380px] overflow-hidden rounded-2xl">
          {heroLink(false)}

          {/* Arrows */}
          <button
            onClick={prev}
            className="absolute right-4 top-1/2 -translate-y-1/2 z-10 w-10 h-10 bg-white/20 hover:bg-white/40 rounded-full flex items-center justify-center text-white transition-colors backdrop-blur-sm"
            aria-label="قبلی"
          >
            <ChevronRight size={20} />
          </button>
          <button
            onClick={next}
            className="absolute left-4 top-1/2 -translate-y-1/2 z-10 w-10 h-10 bg-white/20 hover:bg-white/40 rounded-full flex items-center justify-center text-white transition-colors backdrop-blur-sm"
            aria-label="بعدی"
          >
            <ChevronLeft size={20} />
          </button>

          {/* Dots */}
          <div className="absolute bottom-4 left-1/2 z-10 -translate-x-1/2 flex items-center gap-2">
            {slides.map((_, i) => (
              <button
                key={i}
                onClick={() => go(i)}
                aria-label={`اسلاید ${i + 1}`}
                className={`transition-all duration-300 rounded-full ${
                  i === current ? "w-6 h-2 bg-[#f47b20]" : "w-2 h-2 bg-white/50 hover:bg-white/80"
                }`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Mobile Hero — G12: uses mobileUrl when provided, otherwise the desktop image. */}
      <div className="lg:hidden">
        <div className="relative mx-auto w-full h-[260px] sm:h-[320px] overflow-hidden rounded-2xl">
          {heroLink(true)}

          {/* Mobile Arrows */}
          <button
            onClick={prev}
            className="absolute right-2 top-1/2 z-10 -translate-y-1/2 w-8 h-8 bg-white/20 hover:bg-white/40 rounded-full flex items-center justify-center text-white transition-colors"
            aria-label="قبلی"
          >
            <ChevronRight size={16} />
          </button>
          <button
            onClick={next}
            className="absolute left-2 top-1/2 z-10 -translate-y-1/2 w-8 h-8 bg-white/20 hover:bg-white/40 rounded-full flex items-center justify-center text-white transition-colors"
            aria-label="بعدی"
          >
            <ChevronLeft size={16} />
          </button>

          {/* Mobile Dots */}
          <div className="absolute bottom-3 left-1/2 z-10 -translate-x-1/2 flex items-center gap-1.5">
            {slides.map((_, i) => (
              <button
                key={i}
                onClick={() => go(i)}
                aria-label={`اسلاید ${i + 1}`}
                className={`rounded-full transition-all duration-300 ${
                  i === current ? "w-5 h-1.5 bg-[#f47b20]" : "w-1.5 h-1.5 bg-white/50"
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
