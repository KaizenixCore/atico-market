import type { CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";

export type TrustedBrandsSliderBrand = {
  id: string;
  name: string;
  slug: string | null;
  href?: string | null;
  logo_url: string | null;
};

/**
 * Hosts next/image is allowed to optimize — mirrors the `remotePatterns` block
 * in apps/storefront/next.config.js. A logo_url pointing anywhere else would
 * make next/image throw "Invalid src prop" and take the WHOLE page down with a
 * client-side exception, so those URLs are rendered with a plain <img> instead.
 */
const MEDIA_HOST = (process.env.NEXT_PUBLIC_MEDUSA_BACKEND_URL || "")
  .replace(/^https?:\/\//i, "")
  .split("/")[0]
  .toLowerCase();

function isNextImageSafe(src: string | null): boolean {
  if (!src) return false;
  if (src.startsWith("/")) return true; // same-origin (storefront /public)
  try {
    const host = new URL(src).hostname.toLowerCase();
    if (host === "localhost" || host === "127.0.0.1") return true;
    if (MEDIA_HOST && host === MEDIA_HOST) return true;
    return host.endsWith(".s3.amazonaws.com") || /\.s3\.[a-z0-9-]+\.amazonaws\.com$/.test(host);
  } catch {
    return false;
  }
}

/**
 * G45.3 — final click target, defensively re-checked: explicit href
 * (internal "/..." or https://) wins, else /brands/{slug}. No href/slug → the
 * cell is NOT clickable.
 */
function resolveHref(brand: TrustedBrandsSliderBrand): string | null {
  const h = brand.href;
  if (typeof h === "string") {
    const s = h.trim();
    if (s.startsWith("/") && !s.startsWith("//")) return s;
    if (/^https:\/\/[^\s]+$/i.test(s)) return s;
  }
  const slug = brand.slug;
  return typeof slug === "string" && slug ? `/brands/${slug}` : null;
}

/** Logo fallback — styled brand name (same look as the pre-G45 text logos). */
function BrandLogoText({ name }: { name: string }) {
  const styles: Record<string, { color: string; fontStyle: string; fontSize: string }> = {
    SAMSUNG: { color: "#1428a0", fontStyle: "normal", fontSize: "18px" },
    LG: { color: "#a50034", fontStyle: "normal", fontSize: "24px" },
    BOSCH: { color: "#007bc0", fontStyle: "normal", fontSize: "18px" },
    PHILIPS: { color: "#0066a1", fontStyle: "italic", fontSize: "18px" },
    SONY: { color: "#000000", fontStyle: "normal", fontSize: "22px" },
  };
  const s = styles[name] || { color: "#1a2744", fontStyle: "normal", fontSize: "18px" };
  return (
    <span
      className="truncate max-w-full"
      style={{
        color: s.color,
        fontStyle: s.fontStyle,
        fontSize: s.fontSize,
        fontWeight: 800,
        letterSpacing: "-0.5px",
        fontFamily: "'Arial Black', 'Impact', sans-serif",
      }}
    >
      {name}
    </span>
  );
}

/**
 * One cell of the bar. The <li>/<Link> NEVER moves (no transform, no translate)
 * so the hover zone is rock-stable — only the inner <img> scales/fades on
 * hover. Tooltip is position:absolute + pointer-events:none → zero layout
 * impact. No border/ring/shadow/bg on the cell or the logo, no blend modes.
 */
function BrandCell({ brand, duplicate }: { brand: TrustedBrandsSliderBrand; duplicate: boolean }) {
  const logo = brand.logo_url;
  const href = duplicate ? null : resolveHref(brand);
  const logoCls =
    "brand-logo-anim max-h-12 max-w-[70%] object-contain grayscale opacity-60 " +
    "group-hover:grayscale-0 group-hover:opacity-100 group-hover:scale-110";
  const inner = (
    <span className="relative flex h-20 w-full items-center justify-center">
      {logo && isNextImageSafe(logo) ? (
        <Image
          src={logo}
          alt={brand.name}
          width={240}
          height={120}
          sizes="(max-width: 768px) 30vw, 22vw"
          loading="lazy"
          className={logoCls}
        />
      ) : logo ? (
        // Domain not whitelisted for next/image → plain <img> (never throws).
        <img src={logo} alt={brand.name} loading="lazy" decoding="async" className={`max-w-[70%] ${logoCls}`} />
      ) : (
        <BrandLogoText name={brand.name} />
      )}
      {/* Tooltip — fades in under the logo on hover; pointer-events none. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-[#1a2744] text-white text-[9.5px] leading-none px-1.5 py-0.5 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
      >
        {brand.name}
      </span>
    </span>
  );

  // G45.4 — cell is a rigid, non-shrinking flex item with NO transform:
  // the hover zone stays rock-stable, only the inner <img> animates.
  const cellCls =
    "flex-none shrink-0 w-36 md:w-44 h-20 flex items-center justify-center group";
  if (!href) {
    return <li className={cellCls}>{inner}</li>;
  }
  return (
    <li className={cellCls}>
      <Link href={href} aria-label={brand.name} tabIndex={duplicate ? -1 : undefined} className="block h-full w-full">
        {inner}
      </Link>
    </li>
  );
}
/**
 * G45.3 — «برندها» bar: PURE SSR/CSS endless marquee. NO JavaScript at all
 * (no "use client", no ResizeObserver, no state, no touch handlers) — the
 * repetition factor and duration are computed at RENDER time from the brand
 * count only and frozen as an inline CSS var, so the animation never restarts
 * or jumps after mount.
 *
 *  - k = ceil(16 / n) → every half holds n*k cells and is therefore at least
 *    1.5× wider than the widest supported viewport (1440px), so a half always
 *    overflows the viewport (no blank gap at the 0 → -50% reset, even with 3
 *    brands). With 6 brands → k = 3 → 18 cells per half.
 *  - Two byte-identical <ul> halves (same loop) with NO gap between them →
 *    the 0 → -50% reset shows zero blank space (no separators, no margins).
 *  - The whole bar lives in .brand-viewport (overflow-hidden + edge mask);
 *    hovering / focusing-within / activating the VIEWPORT pauses the animation
 *    (pure CSS in globals.css).
 *  - prefers-reduced-motion → same marquee at half speed (globals.css).
 */
export default function TrustedBrandsSlider({
  title,
  brands,
}: {
  title: string;
  brands: TrustedBrandsSliderBrand[];
}) {
  const n = Math.max(1, brands.length);
  // G45.4 — each half must be ≥1.5× the widest viewport (1440px) to guarantee
  // a seamless -50% reset: 16 cells × ~176px (md) ≈ 2816px.
  const k = Math.max(1, Math.ceil(16 / n));
  const halfItems = n * k;
  const duration = Math.round(halfItems * 2.5 * 10) / 10; // ~2.5s per cell

  const cells = (offset: number, duplicate: boolean) =>
    Array.from({ length: halfItems }, (_, i) => {
      const brand = brands[i % n];
      return <BrandCell key={`${offset}-${i}`} brand={brand} duplicate={duplicate} />;
    });

  return (
    <section
      aria-label={title}
      dir="rtl"
      className="bg-white rounded-2xl shadow-sm mx-auto content-container my-3 overflow-hidden"
    >
      <div className="flex items-center justify-between px-6 py-4 border-b border-gray-50">
        <h2 className="text-lg font-bold text-[#1a2744]">{title}</h2>
      </div>

      <div className="relative px-3 py-5">
        {/*
          G45.4 — `dir="ltr"` sits on the VIEWPORT, not only on the track. The
          section is dir="rtl"; without this, the w-max track is laid out from
          the right edge of the viewport and translating it -50% empties the
          right side (dead gap + "broken" loop). LTR on the viewport makes the
          track start at the left edge, so 0 → -50% is perfectly seamless.
          The section title stays outside this wrapper and remains RTL.
        */}
        <div dir="ltr" className="brand-viewport relative overflow-hidden w-full">
          <div
            className="atico-brand-marquee flex w-max flex-nowrap gap-0"
            style={{
              marginLeft: 0,
              marginRight: "auto",
              "--brand-marquee-duration": `${duration}s`,
            } as CSSProperties}
          >
            <ul className="flex flex-none shrink-0 flex-nowrap m-0 p-0 list-none gap-0">
              {cells(0, false)}
            </ul>
            <ul
              className="flex flex-none shrink-0 flex-nowrap m-0 p-0 list-none gap-0"
              aria-hidden="true"
            >
              {cells(1, true)}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}