import type { TrustBadgeItem } from "./footer-trust-data"

/**
 * G25 — بخش ۵ فوتر: نمادهای اعتماد و روش‌های پرداخت (Server Component).
 *
 * این کامپوننت توسط footer/index.tsx رندر می‌شود (نه footer-view.tsx) تا
 * HTML خام بج‌های type=html مستقیماً در SSR بنشیند — الزام «bare-bronze».
 *
 * رندر تمیز: بدون کارت/حاشیه/پس‌زمینه/سایه — روی دسکتاپ متن راهنما سمت راست
 * و نمادها سمت چپِ ردیف (justify-between در RTL)، روی موبایل ستونی و وسط‌چین.
 *
 * چهار حالت کلیک (فقط type=image):
 *   none  → عنصر غیرقابل‌کلیک (span)
 *   url   → <a href={href} target="_blank" rel="noopener nofollow"> (پنجره جدید)
 *   page  → <a href={"/" + page_handle}> (همان تب — صفحه محتوایی CMS)
 *   modal → <button data-trust-modal={id}> (TrustBadgeModal سمت کلاینت باز می‌شود)
 *
 * type=html: HTML از قبل توسط sanitizeTrustHtml پاک شده (صفر inline JS) و
 * به‌صورت خام رندر می‌شود؛ خود کد رسمی لینک/بالک آن را دارد.
 */

/**
 * G27b — ابعاد یکدست همهٔ نمادها (هم type=image و هم type=html):
 * ارتفاع ۴۰px (موبایل) / ۴۸px (دسکتاپ)، عرض سیال با سقف ۱۳۰/۱۶۰px.
 * این محدوده همیشه داون‌اسکیل است: کمینهٔ ارتفاع طبیعی دارایی‌های فعلی ۶۸px
 * (ساماندهی) و ۸۵px (SVG های زرین‌پال/آقای پرداخت) است و SVG برداری افت
 * ندارد ⇒ صفر upscaling. پیشوند `!` لازم است چون کدهای خام قدیمی (اینماد/
 * ساماندهی/زرین‌پال) اتریبیوت width/height دارند و باید با CSS بازنویسی شوند.
 * صفر کادر/پس‌زمینه/گِردی/سایه — فقط تصویر شفاف روی پس‌زمینهٔ فوتر.
 */
const LOGO_IMG =
  "!h-10 md:!h-12 !w-auto max-w-[130px] md:max-w-[160px] object-contain"

/** همان ابعاد برای <img> داخل کدِ HTML خام + وسط‌چین‌کردن <a>/<div> درون آن. */
const LOGO_HTML =
  "[&_img]:!h-10 [&_img]:md:!h-12 [&_img]:!w-auto [&_img]:max-w-[130px] [&_img]:md:max-w-[160px] [&_img]:object-contain [&_a]:inline-flex [&_a]:items-center [&_a]:justify-center [&_div]:inline-flex [&_div]:items-center [&_div]:justify-center"

export default function FooterTrustBadges({ items }: { items: TrustBadgeItem[] }) {
  if (!items.length) return null

  return (
    <section
      aria-label="نمادهای اعتماد و روش‌های پرداخت"
      className="border-t border-white/[0.06]"
    >
      {/* G47 — padding عمودی متقارن ۲۴→۲۰px (top == bottom) */}
      <div className="content-container py-5">
        {/* G26 — چیدمان دو سر ردیف روی دسکتاپ: متن سمت راست، نمادها سمت چپ.
            در RTL اولین آیتم فلکس سمت راست می‌نشیند و justify-between دومی را
            به لبهٔ چپ می‌بَرد (DOM: متن → نمادها).
            موبایل: ستونی و وسط‌چین (بدون تغییر رفتار قبلی). */}
        <div className="flex flex-col items-center gap-4 text-center md:flex-row md:items-center md:justify-between md:gap-8 md:text-right">
          {/* عنوان راهنما */}
          <div className="shrink-0">
            <h3 className="text-sm font-bold text-white">
              با خیال راحت خرید کنید
            </h3>
            <p className="mt-1 text-[11px] text-gray-400">
              مجموعه‌ای از نمادهای اعتماد و روش‌های پرداخت امن
            </p>
          </div>

          {/* بج‌ها — بدون کارت/حاشیه/پس‌زمینه؛ فاصلهٔ کمتر و ابعاد یکدست */}
          <div className="flex flex-wrap items-center justify-center gap-5 md:justify-end md:gap-7">
            {items.map((item) => (
              <TrustBadge key={item.id} item={item} />
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

/* ─── یک بج: html خام یا تصویر؛ چهار حالت کلیک ─── */
function TrustBadge({ item }: { item: TrustBadgeItem }) {
  // نوع html: کد رسمی (سانیتایز‌شده) به‌صورت خام — خودش لینک/بالک دارد
  if (item.type === "html") {
    return (
      // <div> (نه <span>) چون کدهای رسمی خودشان <div>/<a>/<img> دارند.
      <div
        dir="auto"
        title={item.title || undefined}
        className={`inline-flex items-center justify-center ${LOGO_HTML}`}
        // امن: همهٔ type=html از sanitizeTrustHtml عبور کرده‌اند (صفر on*/script)
        dangerouslySetInnerHTML={{ __html: item.html || "" }}
      />
    )
  }

  // نوع image — محتوا (تصویر یا چیپ متنی fallback)
  const content = item.image_url
    ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={item.image_url}
        alt={item.alt || item.title}
        width={item.width}
        height={item.height}
        loading="lazy"
        decoding="async"
        draggable={false}
        referrerPolicy="no-referrer"
        className={`${LOGO_IMG} ${item.invert ? "invert" : ""}`}
      />
    ) : (
      <span className="text-center text-[10px] font-semibold leading-tight text-gray-300 md:text-[11px]">
        {item.title}
        {item.sublabel && (
          <span className="block text-[8px] leading-tight text-gray-400 md:text-[9px]">
            {item.sublabel}
          </span>
        )}
      </span>
    )

  // چهار حالت کلیک
  switch (item.click) {
    case "url":
      return (
        <a
          href={item.href || "#"}
          target="_blank"
          rel="noopener nofollow"
          title={item.title}
          aria-label={item.alt || item.title}
          className="flex items-center justify-center transition-opacity duration-200 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/50"
        >
          {content}
        </a>
      )
    case "page":
      return (
        <a
          href={`/${item.page_handle || ""}`}
          title={item.title}
          aria-label={item.alt || item.title}
          className="flex items-center justify-center transition-opacity duration-200 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/50"
        >
          {content}
        </a>
      )
    case "modal":
      return (
        <button
          type="button"
          data-trust-modal={item.id}
          title={item.title}
          aria-label={item.alt || item.title}
          aria-haspopup="dialog"
          className="flex cursor-pointer items-center justify-center transition-opacity duration-200 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/50"
        >
          {content}
        </button>
      )
    case "none":
    default:
      return (
        <span className="flex items-center justify-center">{content}</span>
      )
  }
}
