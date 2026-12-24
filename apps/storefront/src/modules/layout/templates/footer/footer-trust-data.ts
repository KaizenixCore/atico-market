/**
 * G25 — داده و منطق ردیف نمادهای اعتماد و روش‌های پرداخت فوتر.
 *
 * سه سطح منبع داده (به همین ترتیب؛ هرگز دو سطح همزمان):
 *   ۱. footer_trust_badges_json.items (مدیریت‌پذیر — type=image|html + click)
 *   ۲. ۵ فیلد کد قدیمی (footer_enamad_code / zarinpal / samandehi /
 *      aqayepardakht / trust_badges_html) که در DB پرند ولی پیش‌تر هیچ‌جا
 *      رندر نمی‌شدند (فیلد مرده — باگ اصلی این تسک).
 *   ۳. fallback هاردکد TRUST_BADGES (فوتر هرگز خالی نشود).
 *
 * امنیت: برای type=html یک سانیتایزر whitelist-سوخته (بدون کتابخانه) هر
 * تگ/اتریبیوت خطرناک را حذف می‌کند. نکتهٔ ویژه ساماندهی: کد رسمی از
 * onclick="window.open(...)" استفاده می‌کند — سانیتایزر URL داخل آن را
 * استخراج و کل <img> را در <a href="{URL}" target="_blank"> می‌بچد، تا
 * صفر جاوااسکریپت inline بماند.
 */

// ─── انواع ────────────────────────────────────────────────────────────────

// G27b — سانیتایزر به پکیج مشترک @atico/content-core منتقل شد
// (packages/content-core/src/trust-html.ts) تا پنل ادمین و این ماژول دقیقاً یک
// خروجی بدهند؛ پایین فقط re-export می‌شود. امضای عمومی این ماژول تغییر نکرده.
export type TrustClickType = "none" | "url" | "page" | "modal"


export interface TrustBadgeItem {
  id: string
  type: "image" | "html"
  title: string
  // image
  image_url?: string
  alt?: string
  invert?: boolean
  /**
   * G27b — ابعاد طبیعی فایل به پیکسل (فقط وقتی واقعاً معلوم است).
   * روی <img> به‌صورت اتریبیوت عددی width/height می‌نشیند ⇒ مرورگر قبل از
   * رسیدن CSS جای تصویر را رزرو می‌کند (صفر layout shift). اگر نامعلوم باشد
   * رندر نمی‌شود تا نسبت تصویر خراب نشود (ارتفاع را CSS قفل کرده است).
   */
  width?: number
  height?: number
  sublabel?: string // فقط برای چیپ متنی fallback (سطح ۳) — خط دوم کوچک
  // click (فقط type=image؛ html کد رسمی لینک خودش را دارد)
  click?: TrustClickType
  href?: string
  page_handle?: string
  modal_image_url?: string
  modal_caption?: string
  // html (type=html)
  html?: string
}

export interface FooterTrustBadgesJson {
  version?: number
  items?: TrustBadgeItem[]
}

// ─── سانیتایزر HTML (whitelist دستی، صفر کتابخانه) ────────────────────────
// G27b — تنها منبع حقیقت این توابع، پکیج مشترک @atico/content-core است
// (packages/content-core/src/trust-html.ts). دلیل انتقال: پنل ادمین باید
// پیش‌نمایشی نشان دهد که *دقیقاً* همان خروجی رندر سایت باشد؛ تکرار قواعد در
// دو جا به واگرایی می‌رسد. این‌جا فقط re-export می‌شود تا امضای عمومی همین
// ماژول (و تست‌های واحد موجود) بدون تغییر بماند.
import { extractWindowOpenUrl, isSafeUrl, sanitizeTrustHtml } from "@atico/content-core"
import { resolveMediaUrl } from "@lib/public-urls"

export { extractWindowOpenUrl, isSafeUrl, sanitizeTrustHtml }

// ─── ساخت آیتم‌های مؤثر (سطح ۱ و ۲) ─────────────────────────────────────────

interface LegacyRawSettings {
  footer_enamad_code?: unknown
  footer_zarinpal_code?: unknown
  footer_samandehi_code?: unknown
  footer_aqayepardakht_code?: unknown
  footer_trust_badges_html?: unknown
}

const LEGACY_ORDER: Array<{ key: keyof LegacyRawSettings; id: string; title: string }> = [
  { key: "footer_enamad_code", id: "legacy_enamad", title: "نماد اعتماد الکترونیکی" },
  { key: "footer_zarinpal_code", id: "legacy_zarinpal", title: "زرین‌پال" },
  { key: "footer_samandehi_code", id: "legacy_samandehi", title: "ساماندهی" },
  { key: "footer_aqayepardakht_code", id: "legacy_aqayepardakht", title: "آقای پرداخت" },
  { key: "footer_trust_badges_html", id: "legacy_extra", title: "نماد اعتماد" },
]

export const LEGACY_TITLES: Record<string, string> = Object.fromEntries(
  LEGACY_ORDER.map((l) => [l.key, l.title])
)

/** G27b — عدد صحیح مثبت از ورودی ناشناخته (برای width/height اختیاری). */
function toPositiveInt(value: unknown): number | undefined {
  const n = typeof value === "number" ? value : Number.parseInt(String(value ?? ""), 10)
  if (!Number.isFinite(n) || n <= 0) return undefined
  return Math.round(n)
}

/**
 * پاک‌سازی یک آیتم ورودی JSON (سطح ۱) — خروجی null اگر نامعتبر.
 * قوانین اعتبارسنجی (طبق پرامپت G25):
 *  - type=html: html پس از سانیتایز باید غیرخالی باشد.
 *  - type=image: image_url الزامی است.
 *  - click∈{none,url,page,modal}؛ برای url ⇒ href معتبر، برای page ⇒
 *    page_handle، برای modal ⇒ modal_image_url || modal_caption (اگر
 *    هیچ‌کدام ⇒ none). هر حالت بی‌داده ⇒ به‌طور خودکار none می‌شود تا
 *    لینک شکسته/بیکنکلیک هرگز رندر نشود.
 */
function sanitizeTrustBadgeItem(raw: unknown): TrustBadgeItem | null {
  if (!raw || typeof raw !== "object") return null
  const r = raw as Record<string, unknown>
  const type = r.type === "html" ? "html" : "image"
  const title = typeof r.title === "string" ? r.title.trim() : ""
  const id =
    typeof r.id === "string" && r.id.trim()
      ? r.id.trim()
      : `tb_${Math.random().toString(36).slice(2, 10)}`
  const base: TrustBadgeItem = { id, type, title }

  if (type === "html") {
    const html = sanitizeTrustHtml(typeof r.html === "string" ? r.html : "")
    if (!html) return null // html خالی بعد از سانیتایز ⇒ آیتم بی‌معنا
    return { ...base, html }
  }

  // G62-DEV-MEDIA — image_url از footer_trust_badges_json نسبی (/static/...)
  // است؛ بدون اتصال به origin بک‌اند، مرورگر از storefront درخواست می‌کند → 404.
  const image_url =
    typeof r.image_url === "string" ? resolveMediaUrl(r.image_url.trim()) : ""
  if (!image_url) return null
  const rawClick = typeof r.click === "string" ? r.click : ""
  const click: TrustClickType =
    rawClick === "url" || rawClick === "page" || rawClick === "modal" ? rawClick : "none"

  const item: TrustBadgeItem = {
    ...base,
    image_url,
    alt: typeof r.alt === "string" && r.alt.trim() ? r.alt.trim() : title,
    invert: r.invert === true,
    click,
  }

  // G27b — ابعاد طبیعی اختیاری (<img width height> ⇒ صفر layout shift)
  const natW = toPositiveInt(r.width)
  const natH = toPositiveInt(r.height)
  if (natW) item.width = natW
  if (natH) item.height = natH

  switch (click) {
    case "url": {
      const href = typeof r.href === "string" ? r.href.trim() : ""
      item.href = isSafeUrl(href) ? href : undefined
      if (!item.href) item.click = "none"
      break
    }
    case "page": {
      const h = typeof r.page_handle === "string" ? r.page_handle.trim().replace(/^\//, "") : ""
      item.page_handle = h
      if (!item.page_handle) item.click = "none"
      break
    }
    case "modal": {
      const mi =
        typeof r.modal_image_url === "string"
          ? resolveMediaUrl(r.modal_image_url.trim())
          : ""
      const mc = typeof r.modal_caption === "string" ? r.modal_caption.trim() : ""
      if (mi) item.modal_image_url = mi
      if (mc) item.modal_caption = mc
      if (!mi && !mc) item.click = "none"
      break
    }
    default:
      break
  }
  return item
}

/**
 * سطح ۱: از footer_trust_badges_json فقط آیتم‌های معتبر را برمی‌گرداند.
 * (آرایهٔ خالی یا تمام-نامعتبر ⇒ [] تا سطح ۲ فعال شود.)
 */
export function pickManagedTrustItems(
  json: FooterTrustBadgesJson | null | undefined
): TrustBadgeItem[] {
  if (!json || !Array.isArray(json.items) || json.items.length === 0) return []
  const out: TrustBadgeItem[] = []
  for (const raw of json.items) {
    const item = sanitizeTrustBadgeItem(raw)
    if (item) out.push(item)
  }
  return out
}

/**
 * سطح ۲: ساخت آیتم‌های type=html از ۵ فیلد کد قدیمی.
 * (ترتیب ثابت LEGACY_ORDER؛ هر فیلد با مقدار معتبر یک آیتم؛ سانیتایز شده.)
 */
export function pickLegacyTrustItems(
  settings: LegacyRawSettings | null | undefined
): TrustBadgeItem[] {
  const out: TrustBadgeItem[] = []
  if (!settings) return out
  for (const leg of LEGACY_ORDER) {
    const rawCode = settings[leg.key]
    if (typeof rawCode !== "string" || !rawCode.trim()) continue
    const html = sanitizeTrustHtml(rawCode)
    if (!html) continue
    out.push({ id: leg.id, type: "html", title: leg.title, html })
  }
  return out
}
// ─── سطح ۳: fallback هاردکد (فوتر هرگز خالی نشود) ─────────────────────────

/**
 * ۷ آیتم فعلی (معادل لیست قبلی footer-data.TRUST_BADGES) به‌صورت type=image.
 * فقط zarinpal و aqayepardakht دارای SVG محلی در public/trust-badges/ هستند؛
 * بقیه به‌صورت چیپ متنی (image_url خالی ⇒ رندر متنی) می‌مانند تا asset واقعی
 * در پنل جایگزین شود. لینک‌های رسمی (enamad/samandehi/zarinpal) واقعی و
 * معتبرند ⇒ click="url" target="_blank" (فقط برای لینک‌های رسمی).
 */
export const FALLBACK_TRUST_BADGES: TrustBadgeItem[] = [
  {
    id: "enamad",
    type: "image",
    title: "نماد اعتماد الکترونیکی",
    sublabel: "www.enamad.ir",
    image_url: "",
    alt: "نماد اعتماد الکترونیکی",
    click: "url",
    href: "https://trustseal.enamad.ir/?id=334185&Code=myHORz0SZC9gfMSSROU4",
  },
  {
    id: "samandehi",
    type: "image",
    title: "مجوز کسب و کارهای مجازی",
    sublabel: "samandehi.ir",
    image_url: "",
    alt: "نماد ساماندهی",
    click: "url",
    href: "https://logo.samandehi.ir/Verify.aspx?id=380548&p=xlaomcsiobpddshwaodsmcsi",
  },
  {
    id: "zarinpal",
    type: "image",
    title: "درگاه پرداخت امن زرین‌پال",
    image_url: "/trust-badges/zarinpal.svg",
    alt: "درگاه پرداخت امن زرین‌پال",
    click: "url",
    href: "https://www.zarinpal.com/trustPage/aticomarket.com",
    width: 60, // G27b — viewBox واقعی public/trust-badges/zarinpal.svg
    height: 85,
  },
  {
    id: "aqayepardakht",
    type: "image",
    title: "پرداخت امن آقای پرداخت",
    image_url: "/trust-badges/aqayepardakht.svg",
    alt: "پرداخت امن آقای پرداخت",
    click: "url",
    href: "https://panel.aqayepardakht.ir/trustGateway/39734",
    width: 60, // G27b — viewBox واقعی public/trust-badges/aqayepardakht.svg
    height: 85,
  },
  {
    id: "visa",
    type: "image",
    title: "Visa",
    image_url: "",
    alt: "Visa",
    click: "none",
  },
  {
    id: "mastercard",
    type: "image",
    title: "Mastercard",
    image_url: "",
    alt: "Mastercard",
    click: "none",
  },
  {
    id: "shaparak",
    type: "image",
    title: "پرداخت امن با کلیه کارت‌های عضو شتاب",
    sublabel: "شاپرک",
    image_url: "",
    alt: "شاپرک",
    click: "none",
  },
  {
    id: "bank-mellat",
    type: "image",
    title: "بانک ملت",
    image_url: "",
    alt: "بانک ملت",
    click: "none",
  },
]

// ─── تابع سازندهٔ نهایی (سه سطح به ترتیب؛ هرگز دو سطح همزمان) ──────────────

export interface SiteSettingsForTrust {
  footer_trust_badges_json?: FooterTrustBadgesJson | null
  footer_enamad_code?: unknown
  footer_zarinpal_code?: unknown
  footer_samandehi_code?: unknown
  footer_aqayepardakht_code?: unknown
  footer_trust_badges_html?: unknown
}

/**
 * سازندهٔ نهایی لیست نمادها:
 *   ۱. JSON مدیریت‌پذیر (اگر آیتم معتبر دارد)
 *   ۲. ۵ فیلد کد قدیمی (اگر مقدار دارند)
 *   ۳. fallback هاردکد (هرگز خالی)
 */
export function buildFooterTrustBadges(
  settings: SiteSettingsForTrust | null | undefined
): TrustBadgeItem[] {
  const managed = pickManagedTrustItems(settings?.footer_trust_badges_json)
  if (managed.length > 0) return managed
  const legacy = pickLegacyTrustItems(settings)
  if (legacy.length > 0) return legacy
  return FALLBACK_TRUST_BADGES
}

// ─── استخراج دادهٔ لایت‌باکس (برای TrustBadgeModal سمت کلاینت) ─────────────

export interface TrustModalItem {
  id: string
  title?: string
  modal_image_url?: string
  modal_caption?: string
  image_url?: string
}

/**
 * از لیست آیتم‌ها فقط آن‌هایی که click=modal دارند برای مودال جدا می‌کند.
 * (modal_image_url خالی ⇒ از image_url خود بج استفاده می‌شود.)
 */
export function pickTrustModalItems(items: TrustBadgeItem[]): TrustModalItem[] {
  const out: TrustModalItem[] = []
  for (const it of items) {
    if (it.type !== "image" || it.click !== "modal") continue
    out.push({
      id: it.id,
      title: it.title,
      modal_image_url: it.modal_image_url || it.image_url,
      modal_caption: it.modal_caption,
      image_url: it.image_url,
    })
  }
  return out
}
