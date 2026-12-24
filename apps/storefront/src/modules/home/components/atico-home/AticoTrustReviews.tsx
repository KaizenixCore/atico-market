"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import {
  ShieldCheck,
  CreditCard,
  Headset,
  Sparkles,
  Star,
} from "lucide-react";
import { testimonials } from "@modules/home/data/atico-home-data";

const TRUST_RATING = "۴.۸";

const trustFeatures = [
  { icon: ShieldCheck, label: "ضمانت اصالت کالا" },
  { icon: CreditCard,  label: "پرداخت امن و مطمئن" },
  { icon: Headset,     label: "پشتیبانی پیش از خرید" },
  { icon: Sparkles,    label: "پیشنهادهای متنوع و به‌روز" },
];

function StarRow() {
  return (
    <div className="flex items-center gap-0.5" dir="ltr">
      {Array.from({ length: 5 }, (_, i) => (
        <Star key={i} size={12} className="fill-[#f47b20] text-[#f47b20]" />
      ))}
    </div>
  );
}

export default function AticoTrustReviews() {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const prefersReducedMotion =
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false;

  useEffect(() => {
    if (prefersReducedMotion || isPaused) return;
    intervalRef.current = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % testimonials.length);
    }, 5500);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [prefersReducedMotion, isPaused]);

  const handleDotClick = (i: number) => {
    setCurrentIndex(i);
    if (intervalRef.current) clearInterval(intervalRef.current);
    if (!prefersReducedMotion && !isPaused) {
      intervalRef.current = setInterval(() => {
        setCurrentIndex((prev) => (prev + 1) % testimonials.length);
      }, 5500);
    }
  };

  const review = testimonials[currentIndex];

  /* ─── Review card ─── */
  const ReviewCard = () => (
    <div className="flex w-full max-w-[290px] flex-col rounded-xl border border-slate-200/80 bg-[#fffdf8] px-5 py-4 text-slate-800 shadow-[0_6px_18px_rgba(0,0,0,0.08)]">
      <h4 className="mb-2 text-xs font-bold">نظر مشتریان</h4>
      <div className="mb-2 flex items-center gap-1.5">
        <span className="text-xl font-extrabold leading-none">{TRUST_RATING}</span>
        <div className="flex flex-col">
          <StarRow />
          <span className="mt-0.5 text-[9px] text-slate-500">بیش از ۹۷۳۵۰ نفر</span>
        </div>
      </div>
      <div className="flex-1" aria-label="نظرات مشتریان" role="region" aria-roledescription="carousel" aria-live="polite">
        <p key={currentIndex} className="line-clamp-2 text-[11px] leading-5 text-slate-600">
          &ldquo;{review.text}&rdquo;
        </p>
        <p className="mt-1 text-[10px] font-semibold text-slate-500">{review.name}</p>
        <div className="mt-2 flex items-center gap-1">
          {testimonials.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => handleDotClick(i)}
              className={`rounded-full transition-all ${
                i === currentIndex
                  ? "h-1.5 w-4 bg-[#f47b20]"
                  : "h-1.5 w-1.5 bg-slate-300 hover:bg-slate-400"
              }`}
              aria-label={`نمایش نظر ${i + 1}`}
            />
          ))}
        </div>
      </div>
      <button
        type="button"
        className="mt-2 inline-flex w-full items-center justify-center rounded-lg border border-[#f47b20] bg-white px-3 py-1.5 text-[11px] font-medium text-[#f47b20] transition-colors hover:bg-[#f47b20]/10"
        aria-label="مشاهده همه نظرات"
      >
        مشاهده همه نظرات
      </button>
    </div>
  );

  return (
    <section className="w-full px-3 py-6 sm:px-4 lg:px-6" aria-labelledby="atico-trust-title">
      {/*
       * The parent <main> has dir="rtl" which reverses CSS Grid columns.
       * We use dir="ltr" on the grid container to force deterministic
       * physical column order:
       *   col 1 (LEFT)   = review card
       *   col 2 (CENTER) = content
       *   col 3 (RIGHT)  = illustration
       * Persian children use dir="rtl" individually.
       */}
      <div className="relative content-container overflow-hidden rounded-2xl bg-[#172746] text-white shadow-[0_8px_28px_rgba(7,27,54,0.15)]">
        {/* ─── Decorative background layers ─── */}
        <div className="pointer-events-none absolute inset-0 -z-10 isolate overflow-hidden rounded-2xl" aria-hidden="true">
          {/* Base gradient */}
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_85%_50%,rgba(249,115,22,0.12),transparent_28%),radial-gradient(circle_at_15%_30%,rgba(139,92,246,0.10),transparent_30%),linear-gradient(135deg,#172846_0%,#14233d_52%,#101d34_100%)]" />
          {/* Subtle grid pattern */}
          <div className="absolute inset-0 opacity-[0.04] [background-image:linear-gradient(rgba(255,255,255,0.14)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.14)_1px,transparent_1px)] [background-size:48px_48px]" />
          {/* Right-side orange glow */}
          <div className="absolute -right-16 top-1/2 h-72 w-72 -translate-y-1/2 rounded-full bg-orange-500/10 blur-3xl" />
          {/* Left-side violet glow */}
          <div className="absolute -left-20 -top-20 h-64 w-64 rounded-full bg-violet-500/10 blur-3xl" />
        </div>

        <div className="relative min-h-[260px]">
          {/* ─── Desktop grid (LTR to avoid RTL parent reversal) ─── */}
          <div
            dir="ltr"
            className="hidden min-h-[260px] items-center gap-5 lg:grid lg:grid-cols-[minmax(270px,290px)_minmax(440px,1fr)_minmax(300px,330px)] xl:gap-7"
          >
            {/* LEFT (col 1): Review card */}
            <div
              dir="rtl"
              className="flex w-full justify-center py-6 lg:justify-start lg:pl-6"
              onMouseEnter={() => setIsPaused(true)}
              onMouseLeave={() => setIsPaused(false)}
              onFocus={() => setIsPaused(true)}
              onBlur={() => setIsPaused(false)}
            >
              <ReviewCard />
            </div>

            {/* CENTER (col 2): Content */}
            <div dir="rtl" className="flex flex-col justify-center py-7 sm:px-4 lg:px-6">
              <h3 id="atico-trust-title" className="text-right text-lg font-bold leading-8 text-white xl:text-xl">
                آتیکو؛ انتخابی فراتر از یک فروشگاه
              </h3>
              <p className="mt-1.5 max-w-3xl text-right text-xs leading-6 text-white/70 xl:text-[13px]">
                در آتیکو مارکت، محصولات صرفاً فهرست نمی‌شوند؛ هر انتخاب با تمرکز بر اصالت، کیفیت و تجربه بهتر خرید ارائه می‌شود.
              </p>
              {/* 2×2 trust features */}
              <div className="mt-5 grid grid-cols-2 gap-x-3 gap-y-4 sm:gap-x-6 lg:gap-x-8">
                {trustFeatures.map((f) => {
                  const Icon = f.icon;
                  return (
                    <div
                      key={f.label}
                      className="group flex min-w-0 items-center gap-2.5 text-right"
                    >
                      <span className="whitespace-nowrap text-[11px] leading-5 text-white/80 sm:text-xs xl:text-[13px]">
                        {f.label}
                      </span>
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.06] text-white/70 transition-colors duration-200 group-hover:border-orange-400/30 group-hover:bg-orange-400/10 group-hover:text-orange-400">
                        <Icon className="h-4 w-4" strokeWidth={1.7} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* RIGHT (col 3): Illustration — larger */}
            <div className="flex h-full w-full items-center justify-center py-6 lg:pr-6">
              <div className="relative w-full max-w-[220px] sm:max-w-[260px] lg:max-w-[320px] xl:max-w-[340px]">
                <div className="relative aspect-[3/2] w-full">
                  <Image
                    src="/images/home/atico-trust-shopping-bag.webp"
                    alt="آتیکو مارکت"
                    fill
                    className="object-contain"
                    sizes="(max-width: 640px) 220px, (max-width: 1024px) 260px, 330px"
                    priority={false}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* ─── Mobile / Tablet ─── */}
          <div className="lg:hidden" dir="rtl">
            <div className="px-5 py-7 sm:px-6">
              <h3 className="text-right text-lg font-bold leading-8 text-white">
                آتیکو؛ انتخابی فراتر از یک فروشگاه
              </h3>
              <p className="mt-1.5 text-right text-xs leading-6 text-white/70">
                در آتیکو مارکت، محصولات صرفاً فهرست نمی‌شوند؛ هر انتخاب با تمرکز بر اصالت، کیفیت و تجربه بهتر خرید ارائه می‌شود.
              </p>
              <div className="mt-4 flex justify-center">
                <div className="w-[200px] sm:w-[220px]">
                  <div className="relative aspect-[3/2] w-full">
                    <Image
                      src="/images/home/atico-trust-shopping-bag.webp"
                      alt="آتیکو مارکت"
                      fill
                      className="object-contain"
                      sizes="220px"
                      priority={false}
                    />
                  </div>
                </div>
              </div>
              {/* Mobile 2×2 trust features */}
              <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-4 sm:gap-x-6">
                {trustFeatures.map((f) => {
                  const Icon = f.icon;
                  return (
                    <div
                      key={f.label}
                      className="group flex min-w-0 items-center gap-2 text-right"
                    >
                      <span className="whitespace-nowrap text-[11px] leading-5 text-white/80 sm:text-xs">
                        {f.label}
                      </span>
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.06] text-white/70 transition-colors duration-200 group-hover:border-orange-400/30 group-hover:bg-orange-400/10 group-hover:text-orange-400">
                        <Icon className="h-4 w-4" strokeWidth={1.7} />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div
                className="mt-5 flex justify-center"
                onMouseEnter={() => setIsPaused(true)}
                onMouseLeave={() => setIsPaused(false)}
                onFocus={() => setIsPaused(true)}
                onBlur={() => setIsPaused(false)}
              >
                <div className="w-full max-w-[320px]">
                  <ReviewCard />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}