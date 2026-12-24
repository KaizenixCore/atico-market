import { Suspense } from "react"

import { listLocales } from "@lib/data/locales"
import { getLocale } from "@lib/data/locale-actions"
import { listRegions } from "@lib/data/regions"
import { listCategories } from "@lib/data/categories"
import { retrieveCustomer } from "@lib/data/customer"
import { StoreRegion } from "@medusajs/types"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import CartButton from "@modules/layout/components/cart-button"
import SideMenu from "@modules/layout/components/side-menu"
import { pickSideMenuSettings } from "@modules/layout/components/side-menu/side-menu-settings"
import NavClientWrapper from "@modules/layout/components/nav-client-wrapper"
import UserMenu from "@modules/layout/components/user-menu"
import { MegaMenu } from "@modules/layout/components/mega-menu"
import HeaderSearch from "@modules/layout/components/header-search"
import { getSiteSettings } from "@lib/data/site-settings"
import { resolveMediaUrl } from "@lib/public-urls"
import { toPersianDigits } from "@lib/util/fa-num"
import { TrustIcon } from "@lib/util/header-icons"
import {
  FALLBACK_HEADER_NAV,
  FALLBACK_HEADER_TRUST_BAR,
  sanitizeHeaderLinkList,
  sanitizeHeaderTrustItems,
  sanitizeHeaderBanner,
} from "@lib/constants/header-data"

// G21 — fallback فقط وقتی footer_phone در DB خالی است (شمارهٔ واحد هدر/فوتر).
const FALLBACK_PHONE = "09134967390"

export default async function Nav() {
  const [regions, locales, currentLocale, productCategories, customer] = await Promise.all([
    listRegions().then((regions: StoreRegion[]) => regions),
    listLocales(),
    getLocale(),
    listCategories().catch(() => []),
    retrieveCustomer().catch(() => null),
  ])

  const siteSettings = await getSiteSettings()
  // G62-DEV-MEDIA — logo از site-settings به‌صورت نسبی (/static/...) می‌آید؛
  // بدون اتصال به origin بک‌اند، مرورگر آن را از storefront درخواست می‌کند → 404.
  const desktopLogo = resolveMediaUrl(siteSettings?.logo_desktop_url) || null
  const mobileLogo = resolveMediaUrl(siteSettings?.logo_mobile_url) || desktopLogo || null
  const siteName = siteSettings?.site_title || "آتیکو مارکت"

  // G21 — شمارهٔ تماس هدر از همان footer_phone (فیلد دوم ساخته نمی‌شود)؛
  // هر دو هدر و فوتر یک عدد واحد نشان می‌دهند. fallback فقط در نبود مقدار DB.
  const phoneRaw = siteSettings?.footer_phone?.trim() || FALLBACK_PHONE
  const phoneDisplay = toPersianDigits(phoneRaw)

  // G24 — خواندن ستون‌های جدید (header_nav_json / header_trust_bar_json):
  // خالی/نامعتبر ⇒ fallback همان رفتار امروز (نوار بالا ثابت، منوی ۶‌تایی،
  // نوار اعتماد ۳‌تایی، بنر «تخفیف‌ها»). شماره تلفن خودکار به انتهای نوار بالا
  // اضافه می‌شود و جدای از این JSON است.
  const rawNavJson = siteSettings?.header_nav_json
  const rawNav = rawNavJson && typeof rawNavJson === "object" ? rawNavJson : {}
  const parsedTopLinks = sanitizeHeaderLinkList(rawNav.top_links)
  // G24 — آرایهٔ ناهمگون: لینک‌های معمولی + تلفن‌ویژه. با فیلدهای اختیاری
  // تایپ می‌شود تا `link.isPhone`/`link.dir` در هر دو عضو امن باشند (tsc).
  const topBarLinks: Array<{
    label: string
    href: string
    isPhone?: boolean
    dir?: "ltr"
  }> = [
    ...(parsedTopLinks.length > 0 ? parsedTopLinks : FALLBACK_HEADER_NAV.top_links).map((link) => ({
      label: link.label,
      href: link.href,
    })),
    { label: "تماس با ما", href: `tel:${phoneRaw}`, isPhone: true, dir: "ltr" as const },
  ]
  const parsedMainLinks = sanitizeHeaderLinkList(rawNav.main_links)
  const mainLinks = parsedMainLinks.length > 0 ? parsedMainLinks : FALLBACK_HEADER_NAV.main_links
  const banner = sanitizeHeaderBanner(rawNav.banner) || FALLBACK_HEADER_NAV.banner
  const parsedTrustItems = sanitizeHeaderTrustItems(siteSettings?.header_trust_bar_json?.items)
  const trustItems = parsedTrustItems.length > 0 ? parsedTrustItems : FALLBACK_HEADER_TRUST_BAR

  // G25 — فقط زیرمجموعهٔ allow-list شده به SideMenu (کلاینت) می‌رود؛ کدهای HTML
  // خام نمادهای اعتماد (با onclick=window.open) هرگز داخل payload سریالایز نمی‌شوند.
  const sideMenuSettings = pickSideMenuSettings(siteSettings)

  return (
    <div id="site-header-root" className="sticky top-0 inset-x-0 z-50 group" dir="rtl">
      <header className="relative bg-white/95 shadow-sm backdrop-blur-xl border-b border-slate-100">

        {/* ROW 1 — Top Bar (hidden on mobile) */}
        <div className="hidden small:block border-b border-slate-100 bg-gradient-to-r from-slate-50 to-white">
          <div className="content-container flex h-9 items-center justify-between">
            <div className="flex items-center gap-5 text-[11px] text-slate-500">
              {trustItems.map((item, index) => (
                <span key={`trust-${index}`} className="flex items-center gap-1.5">
                  <TrustIcon name={item.icon} className="w-3.5 h-3.5 text-emerald-500" />
                  <span>{item.label}</span>
                </span>
              ))}
            </div>
            <div className="flex items-center gap-4">
              {topBarLinks.map((link, index) => (
                <div key={`top-${index}`} className="flex items-center gap-4">
                  {index > 0 && <span className="h-3 w-px bg-slate-200" />}
                  {link.isPhone ? (
                    <a href={link.href} className="flex items-center gap-1.5 text-[11px] text-slate-500 hover:text-orange-600 transition-colors" dir={link.dir}>
                      <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                      </svg>
                      <span className="font-medium">{phoneDisplay}</span>
                    </a>
                  ) : (
                    <LocalizedClientLink href={link.href} className="text-[11px] text-slate-500 hover:text-orange-600 transition-colors">
                      {link.label}
                    </LocalizedClientLink>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ROW 2 — PRIMARY 3-ZONE HEADER — always `grid-cols-[1fr_auto_1fr]` so the
            side 1fr tracks stay equal at every width and the middle auto track
            (search pill) is GEOMETRICALLY centered at lg+. Cluster/logo hug the
            pill-side edges (inward) so leftGap == rightGap == grid gap. <lg keeps
            today's mobile grid: hamburger + centered logo (Δ=0), cluster end. */}
        <div className="content-container grid grid-cols-[1fr_auto_1fr] items-center gap-3 lg:gap-x-8 py-1 lg:py-1.5">

          {/* START — hamburger (lg:hidden; category nav owns navigation at lg+) */}
          <div className="lg:hidden justify-self-start shrink-0">
            <SideMenu regions={regions} locales={locales} currentLocale={currentLocale} categories={productCategories} customer={customer} siteSettings={sideMenuSettings} />
          </div>

          {/* CENTER — logo (true geometric centring via symmetric 1fr tracks) */}
          <div className="justify-self-center lg:justify-self-start lg:order-1 shrink-0 min-w-0">
            {/* Mobile logo */}
            <div className="md:hidden">
              <LocalizedClientLink href="/" className="flex items-center" data-testid="nav-store-link">
                {mobileLogo || desktopLogo ? (
                  <img src={`${mobileLogo || desktopLogo}?v=${siteSettings?.updated_at || ''}`} alt={siteName} className="h-9 w-auto object-contain" />
                ) : (
                  <span className="text-lg font-black text-slate-900">{siteName}</span>
                )}
              </LocalizedClientLink>
            </div>

            {/* Desktop logo */}
            <div className="hidden md:flex items-center gap-3 min-w-0">
              <LocalizedClientLink href="/" className="flex shrink-0 items-center gap-3 group/logo" data-testid="nav-store-link">
                {desktopLogo ? (
                  <img src={`${desktopLogo}?v=${siteSettings?.updated_at || ''}`} alt={siteName} className="h-11 w-auto" />
                ) : (
                  <>
                    <div className="relative flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 via-red-500 to-rose-600 shadow-lg shadow-orange-500/25 transition-transform duration-300 group-hover/logo:scale-105">
                      <span className="text-lg font-black text-white">A</span>
                      <div className="absolute inset-0 rounded-2xl bg-gradient-to-tr from-white/0 via-white/20 to-white/0 opacity-0 group-hover/logo:opacity-100 transition-opacity duration-500" />
                    </div>
                    <div className="hidden xsmall:block">
                      <span className="block text-lg font-black leading-tight text-slate-900 group-hover/logo:text-orange-600 transition-colors">آتیکو مارکت</span>
                      <span className="block text-[10px] font-medium leading-tight text-slate-400 tracking-wide">فروشگاه اینترنتی هوشمند</span>
                    </div>
                  </>
                )}
              </LocalizedClientLink>
            </div>
            </div>

          {/* Search — lg+ inline between logo and cluster; below lg it lives on its own row (ROW 4) */}
          <div className="hidden lg:flex lg:order-2 lg:justify-self-center min-w-0 w-full max-w-[420px] lg:min-w-[460px] lg:max-w-[460px] xl:min-w-[520px] xl:max-w-[520px] 2xl:min-w-[560px] 2xl:max-w-[560px]">
            {/* G50 — Live Header Search (desktop): single source of truth */}
            <HeaderSearch variant="desktop" />
          </div>

            <div className="hidden md:flex justify-self-end lg:justify-self-end lg:order-3 shrink-0 items-center gap-2.5 lg:gap-3">
              <NavClientWrapper customer={customer}>
                {/* Cart — md and up (cluster gated at md) */}
                <Suspense fallback={
                  <LocalizedClientLink className="relative flex h-11 w-11 items-center justify-center rounded-2xl bg-orange-500 text-white shadow-lg shadow-orange-500/20 transition-all duration-200 hover:bg-orange-600 hover:shadow-orange-500/30 hover:-translate-y-0.5" href="/cart" data-testid="nav-cart-link">
                    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="9" cy="21" r="1" />
                      <circle cx="20" cy="21" r="1" />
                      <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
                    </svg>
                  </LocalizedClientLink>
                }>
                  <CartButton />
                </Suspense>

                {/* User Menu / Guest account — md and up */}
                {customer ? (
                  <UserMenu customer={customer} />
                ) : (
                  <LocalizedClientLink href="/account" aria-label="ورود / ثبت‌نام"
                    className="group inline-flex items-center gap-2 h-11 lg:h-12 shrink-0 rounded-full border border-gray-200 bg-white ps-1 pe-2.5 lg:ps-1.5 lg:pe-3 shadow-sm transition-all duration-200 hover:border-[#f47b20]/40 hover:bg-orange-50 hover:shadow-md active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#f47b20]">
                    <span className="grid h-9 w-9 lg:h-10 lg:w-10 shrink-0 place-items-center rounded-full border border-gray-200 bg-white text-slate-600">
                      <svg className="h-5 w-5 lg:h-6 lg:w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                        <circle cx="12" cy="7" r="4" />
                      </svg>
                    </span>
                    <span className="hidden lg:block text-[13px] font-medium text-slate-700">ورود</span>
                  </LocalizedClientLink>
                )}
              </NavClientWrapper>
            </div>
          </div>

        {/* ROW 3 — Navigation Menu (desktop only: lg+ = 1024px+ so it is present at the
            desktop nav gate; hamburger is lg:hidden) — STATIC LINKS */}
        <div className="hidden lg:block border-t border-slate-100 bg-white">
          <div className="content-container flex h-12 items-center justify-between">
            <div className="flex items-center gap-1">
              <MegaMenu categories={productCategories} />
              <div className="mr-2 flex items-center gap-1">
                {mainLinks.map((link, index) => (
                  <LocalizedClientLink
                    key={`main-${index}`}
                    href={link.href}
                    className="rounded-xl px-3.5 py-2 text-sm font-medium text-slate-600 transition-all duration-200 hover:bg-slate-100 hover:text-slate-900"
                  >
                    {link.label}
                  </LocalizedClientLink>
                ))}
              </div>
            </div>
            <LocalizedClientLink href={banner.href} className="flex items-center gap-2 rounded-xl bg-gradient-to-l from-orange-50 to-rose-50 px-4 py-2 text-sm font-bold text-orange-600 transition-all duration-200 hover:from-orange-100 hover:to-rose-100 hover:shadow-md">
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 12 20 22 4 22 4 12" />
                <rect x="2" y="7" width="20" height="5" />
                <line x1="12" y1="22" x2="12" y2="7" />
                <path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z" />
                <path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z" />
              </svg>
              <span>{banner.text}</span>
            </LocalizedClientLink>
          </div>
        </div>

        {/* ROW 4 — Mobile Search (G50 live search — same component as desktop) */}
        <div className="border-t border-slate-100 px-4 py-3 lg:hidden">
          <HeaderSearch variant="mobile" />
        </div>

      </header>
    </div>
  )
}