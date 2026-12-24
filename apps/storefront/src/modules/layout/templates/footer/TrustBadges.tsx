/**
 * @deprecated G21 (2026-09-19) — کد مرده.
 * در هیچ فایلی import نمی‌شود (grep کل apps/storefront/src فقط تعریف خودش را
 * برمی‌گرداند). این فایل کدهای HTML نماد اعتماد را از DB پارس می‌کرد، ولی
 * نمای فعال فوتر `FooterTrustBadges.tsx` است که لیست ثابت TRUST_BADGES را
 * رندر میکند. اتصال کدهای DB به نمای فعال در G22 بررسی می‌شود؛ طبق قاعدهٔ
 * سری هیچ حذفی بدون تأیید انجام نشده است.
 */
import { ShieldCheck } from "lucide-react"

type TrustBadgesProps = {
  settings: {
    footer_enamad_code?: string | null
    footer_zarinpal_code?: string | null
    footer_samandehi_code?: string | null
    footer_aqayepardakht_code?: string | null
    footer_trust_badges_html?: string | null
  } | null
}

// Trust badge metadata
// enamad and samandehi return HTML error pages when downloaded (hotlink protection)
// zarinpal and aqayepardakht SVG files were successfully downloaded locally
const TRUST_BADGES = [
  {
    id: "enamad" as const,
    fallbackHref: "https://trustseal.enamad.ir/?id=334185&Code=myHORz0SZC9gfMSSROU4",
    // No local src - download failed (HTML error page 403 Forbidden)
    fallbackAlt: "نماد اعتماد الکترونیکی آتیکو مارکت",
    ariaLabel: "نماد اعتماد الکترونیکی آتیکو مارکت",
    usesFallback: true,
  },
  {
    id: "samandehi" as const,
    fallbackHref: "https://logo.samandehi.ir/Verify.aspx?id=380548&p=xlaomcsiobpddshwaodsmcsi",
    // No local src - download failed (HTML error page 504 Gateway Timeout)
    fallbackAlt: "نماد ساماندهی آتیکو مارکت",
    ariaLabel: "سازماندهی پایگاه‌های اطلاعاتی آتیکو مارکت",
    usesFallback: true,
  },
  {
    id: "zarinpal" as const,
    fallbackHref: "https://www.zarinpal.com/trustPage/aticomarket.com",
    fallbackSrc: "/trust-badges/zarinpal.svg", // Successfully downloaded: 11814 bytes SVG
    fallbackAlt: "درگاه پرداخت امن زرین‌پال",
    ariaLabel: "درگاه پرداخت امن زرین‌پال آتیکو مارکت",
    usesFallback: false,
  },
  {
    id: "aqayepardakht" as const,
    fallbackHref: "https://panel.aqayepardakht.ir/trustGateway/39734",
    fallbackSrc: "/trust-badges/aqayepardakht.svg", // Successfully downloaded: 26107 bytes SVG
    fallbackAlt: "پرداخت امن آقای پرداخت",
    ariaLabel: "پرداخت امن آقای پرداخت آتیکو مارکت",
    usesFallback: false,
  },
]

// Deterministic attribute reader (no DOM, browser APIs, or random values)
function readAttribute(tag: string, attr: string): string {
  const pattern = new RegExp(attr + "\\s*=(?:\"([^\"]*)\"|'([^']*)')", "i")
  const match = tag.match(pattern)
  return (match?.[1] ?? match?.[2] ?? "").trim()
}

// URL validator - only accepts http/https URLs
function isValidHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value.trim())
}

// Type for parsed badge
type ParsedBadge = {
  id: string
  href: string
  src: string | null
  alt: string
  ariaLabel: string
  referrerPolicy?: string
}

// Badge Fallback SVG - Lock shield icon for protected/unsupported badges
// No border/background - just orange icon matching badge size
function BadgeFallback() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-14 w-14 text-orange-400"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  )
}

// Trust badge card - premium styling with soft shadow and lift on hover
function TrustBadgeCard({ badge }: { badge: ParsedBadge }) {
  const rp = badge.referrerPolicy as
    | "origin"
    | "no-referrer"
    | "strict-origin"
    | "strict-origin-when-cross-origin"
    | undefined

  return (
    <a
      href={badge.href}
      target="_blank"
      rel="noopener noreferrer nofollow"
      referrerPolicy={rp}
      aria-label={badge.ariaLabel}
      title={badge.ariaLabel}
      className="flex h-16 md:h-[70px] items-center justify-center rounded-xl transition-all duration-250 ease-out hover:-translate-y-1 hover:shadow-[0_8px_25px_-5px_rgba(0,0,0,0.5)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/50"
    >
      {badge.src ? (
        <img
          src={badge.src}
          alt={badge.alt}
          width={130}
          height={64}
          loading="lazy"
          decoding="async"
          draggable={false}
          referrerPolicy={rp}
          className="max-h-14 md:max-h-16 w-auto object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.3)]"
        />
      ) : (
        <BadgeFallback />
      )}
    </a>
  )
}

export default function TrustBadges({ settings }: TrustBadgesProps) {
  // Parse badge codes from settings into valid badges array
  const badges: ParsedBadge[] = []

  for (const meta of TRUST_BADGES) {
    const code = settings?.[`footer_${meta.id}_code`]
    if (code && String(code).trim()) {
      const html = String(code)
      const anchorTag = html.match(/<a\b[^>]*>/i)?.[0] ?? ""
      const imageTag = html.match(/<img\b[^>]*>/i)?.[0] ?? ""

      const rawHref = readAttribute(anchorTag, "href")
      const rawSrc = readAttribute(imageTag, "src")
      const rawReferrerPolicy = readAttribute(imageTag, "referrerpolicy") || readAttribute(anchorTag, "referrerpolicy")

      // Force null src for badges with hotlink protection (usesFallback: true)
      const shouldForceFallback = meta.usesFallback
      const rawUrlSrc = isValidHttpUrl(rawSrc) ? rawSrc : null
      const finalSrc = shouldForceFallback ? null : (rawUrlSrc || meta.fallbackSrc || null)

      badges.push({
        id: meta.id,
        href: isValidHttpUrl(rawHref) ? rawHref : meta.fallbackHref,
        src: finalSrc,
        alt: meta.fallbackAlt,
        ariaLabel: meta.ariaLabel,
        referrerPolicy: rawReferrerPolicy || undefined,
      })
    }
  }

  // Handle extra badges from footer_trust_badges_html
  if (settings?.footer_trust_badges_html) {
    const html = String(settings.footer_trust_badges_html)
    const anchorTag = html.match(/<a\b[^>]*>/i)?.[0] ?? ""
    const imageTag = html.match(/<img\b[^>]*>/i)?.[0] ?? ""
    const href = readAttribute(anchorTag, "href")
    const src = readAttribute(imageTag, "src")
    const alt = readAttribute(imageTag, "alt")

    if (isValidHttpUrl(href) && isValidHttpUrl(src)) {
      badges.push({
        id: "extra-0",
        href,
        src,
        alt: alt || "نماد اعتماد",
        ariaLabel: "نماد اعتماد تأییدشده",
        referrerPolicy: undefined,
      })
    }
  }

  if (!badges.length) {
    return null
  }

  return (
    <div dir="rtl" className="pb-5">
      {/* Title - minimal */}
      <div className="mb-2.5 flex items-center justify-center gap-1.5">
        <span
          aria-hidden="true"
          className="flex h-5 w-5 items-center justify-center rounded-full border border-orange-400/20 bg-orange-400/10 text-orange-400"
        >
          <ShieldCheck className="h-3.5 w-3.5" />
        </span>
        <h3 className="text-[11px] font-semibold text-slate-200">
          نمادهای اعتماد
        </h3>
      </div>

      {/* Grid - no border/background, just centered badges */}
      <div className="mx-auto mt-3 flex flex-wrap items-center justify-center gap-6 md:gap-8">
        {badges.map((badge) => (
          <TrustBadgeCard key={badge.id} badge={badge} />
        ))}
      </div>
    </div>
  )
}