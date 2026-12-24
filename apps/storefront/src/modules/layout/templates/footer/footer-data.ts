import type { LucideIcon } from "lucide-react"
import {
  Headphones,
  Lock,
  ShieldCheck,
  Truck,
  Instagram,
  Send,
  MessageCircle,
  Linkedin,
  Phone,
  PhoneCall,
  Mail,
  MapPin,
  Clock,
  Grid,
} from "lucide-react"

/**
 * داده‌های ثابت فوتر آتیکو مارکت.
 * مقادیر داینامیک (از CMS) توسط index.tsx با getSiteSettings جایگزین می‌شوند،
 * وگرنه همین مقادیر fallback استفاده می‌شوند.
 */

/* ─── بخش ۲: متن توضیحات لوگو — FALLBACK
   (مقدار اصلی از فیلد footer_about_text در site_setting خوانده می‌شود) ─── */
export const ABOUT_TEXT =
  "آتیکو مارکت، انتخابی هوشمندانه برای خریدی مطمئن و تجربه‌ای لذت‌بخش. ارائه محصولات اصل و باکیفیت در حوزه لوازم خانگی، الکترونیک و سبک زندگی، همراه با پشتیبانی حرفه‌ای در تمام مسیر خرید."

export const COPYRIGHT_TEXT =
  "تمامی حقوق مادی و معنوی این وب‌سایت متعلق به آتیکو مارکت است."

/* ─── بخش ۱: مزایا (ترتیب: پشتیبانی، پرداخت امن، ضمانت اصالت، ارسال سریع) ─── */
export interface BenefitItem {
  icon: LucideIcon
  title: string
  desc: string
}

export const BENEFITS: BenefitItem[] = [
  { icon: Headphones, title: "پشتیبانی پاسخگو", desc: "همراه شما پیش و پس از خرید" },
  { icon: Lock, title: "پرداخت امن", desc: "درگاه معتبر و رمزنگاری‌شده" },
  { icon: ShieldCheck, title: "ضمانت اصالت کالا", desc: "تضمین ۱۰۰٪ کالای اصل" },
  { icon: Truck, title: "ارسال سریع", desc: "تحویل اکسپرس در سراسر کشور" },
]

/* ─── بخش ۲: شبکه‌های اجتماعی ───
   موبایل (چپ‌به‌راست در نمایش): Instagram، Send، MessageCircle، Linkedin
   دسکتاپ (چپ‌به‌راست در نمایش): Linkedin، MessageCircle، Send، Instagram (آینه‌ای) */
export interface SocialItem {
  icon: LucideIcon
  label: string
  href: string // TODO: URL واقعی شبکه اجتماعی از تنظیمات CMS جایگزین می‌شود
}

export const SOCIALS_DESKTOP: SocialItem[] = [
  { icon: Linkedin, label: "لینکدین", href: "#" },
  { icon: MessageCircle, label: "واتساپ", href: "#" },
  { icon: Send, label: "تلگرام", href: "#" },
  { icon: Instagram, label: "اینستاگرام", href: "#" },
]

export const SOCIALS_MOBILE: SocialItem[] = [
  { icon: Instagram, label: "اینستاگرام", href: "#" },
  { icon: Send, label: "تلگرام", href: "#" },
  { icon: MessageCircle, label: "واتساپ", href: "#" },
  { icon: Linkedin, label: "لینکدین", href: "#" },
]

/* ─── بخش ۴: لینک‌های سایت ─── */
export interface FooterLinkItem {
  label: string
  href: string
}

export interface LinkGroup {
  id: string
  title: string
  icon: LucideIcon // آیکون کنار عنوان آکاردئون موبایل
  links: FooterLinkItem[]
}

export const LINK_GROUPS: LinkGroup[] = [
  {
    id: "quick-access",
    title: "دسترسی سریع",
    icon: Grid,
    links: [
      { label: "درباره ما", href: "/about" },
      { label: "فروشگاه", href: "/store" },
      { label: "مجله و راهنمای خرید", href: "/blog" },
      { label: "فرصت‌های شغلی", href: "/careers" },
      { label: "حریم خصوصی", href: "/privacy" },
      { label: "رویه‌های ارسال", href: "/shipping-policy" },
    ],
  },
  {
    id: "customer-service",
    title: "خدمات مشتریان",
    icon: Headphones,
    links: [
      { label: "پرسش‌های متداول", href: "/faq" },
      { label: "روش‌های پرداخت", href: "/payment-methods" },
      { label: "شرایط استفاده", href: "/terms" },
      { label: "سیاست بازگشت کالا", href: "/return-policy" },
      { label: "پیگیری سفارش", href: "/account/orders" },
      { label: "تماس با ما", href: "/contact" },
    ],
  },
  {
    id: "contact-info",
    title: "اطلاعات تماس",
    icon: PhoneCall,
    links: [], // این گروه لیست ساده نیست — ردیف‌های آیکون‌دار دارد
  },
]

/* ─── اطلاعات تماس ──
   G21: هر ردیف از فیلد متناظر site_setting خوانده میشود:
     phone → footer_phone | email → footer_email
     address → footer_address | hours → footer_hours
   مقادیر ثابت زیر فقط FALLBACK در نبود مقدار DB هستند — با یک استثنا:
   ردیف ساعات (clock) هیچ مقدار ثابتی ندارد و در نبود footer_hours کلاً از
   رندر حذف می‌شود (نباید ساعت هاردکد نمایش داده شود). */
export interface ContactInfoItem {
  icon: LucideIcon
  primary: string // عدد/آدرس خام — برای نمایش باید به toPersianDigits پاس داده شود
  secondary: string
  ltr?: boolean
  preLine?: boolean // G21 — متن چندخطی (ساعات پاسخگویی) با حفظ خطوط
}

export const CONTACT_INFO: ContactInfoItem[] = [
  {
    icon: Phone,
    primary: "09134967390", // FALLBACK (مقدار اصلی: footer_phone)
    secondary: "", // G21 — متن هاردکد «پاسخگویی: ۹ تا ۱۸» حذف شد؛ ساعات از footer_hours
    ltr: true,
  },
  {
    icon: Mail,
    primary: "info@aticomarket.com", // FALLBACK (مقدار اصلی: footer_email)
    secondary: "", // G21 — متن هاردکد «پاسخگویی: ۲۴ ساعته» حذف شد
    ltr: true,
  },
  {
    icon: MapPin,
    primary: "تهران، خیابان نلسون ماندلا (جردن)، پلاک نگین، طبقه ۲، واحد ۲۱۲", // FALLBACK (مقدار اصلی: footer_address)
    secondary: "",
  },
  {
    icon: Clock,
    // G21 — بدون مقدار هاردکد: فقط از footer_hours پر می‌شود؛ اگر آن
    // فیلد خالی باشد FooterLinks این ردیف را کلاً رندر نمی‌کند.
    primary: "",
    secondary: "",
  },
]

/* ─── بخش ۵: نمادهای اعتماد و روش‌های پرداخت ───
   فقط zarinpal.svg و aqayepardakht.svg در public/trust-badges موجودند.
   بقیه به‌صورت placeholder با متن جایگزین و TODO برای asset واقعی رندر می‌شوند. */
export interface TrustBadgeItem {
  id: string
  label: string
  sublabel?: string
  src?: string // مسیر asset واقعی اگر موجود باشد
}

export const TRUST_BADGES: TrustBadgeItem[] = [
  { id: "enamad", label: "نماد اعتماد الکترونیکی", sublabel: "www.enamad.ir" }, // TODO: asset واقعی enamad
  { id: "samandehi", label: "مجوز کسب و کارهای مجازی", sublabel: "samandehi.ir" }, // TODO: asset واقعی samandehi
  { id: "zarinpal", label: "درگاه پرداخت امن زرین‌پال", src: "/trust-badges/zarinpal.svg" },
  { id: "visa", label: "Visa" }, // TODO: asset واقعی Visa
  { id: "mastercard", label: "Mastercard" }, // TODO: asset واقعی Mastercard
  { id: "shaparak", label: "پرداخت امن با کلیه کارت‌های عضو شتاب", sublabel: "شاپرک" }, // TODO: asset واقعی شاپرک
  { id: "bank-mellat", label: "بانک ملت" }, // TODO: asset واقعی بانک ملت
]

/* ─── بخش ۶: نوار پایانی ─── */
export interface BottomLink {
  label: string
  href: string
}

export const BOTTOM_LEGAL_LINKS: BottomLink[] = [
  { label: "قوانین و مقررات", href: "/terms" }, // TODO: اگر صفحه مقصد وجود ندارد href="#"
  { label: "حریم خصوصی", href: "/privacy" },
  { label: "طراحی و توسعه", href: "#" }, // TODO: href واقعی تیم توسعه
]

/* ─── G23 — لیست‌های قابل‌مدیریت از ستون footer_links_json ───
   اسکیما (توافق‌شده در گام ۱):
   {
     "version": 1,
     "quick_links":            [{ "label": "...", "href": "/..." }],
     "customer_service_links": [{ "label": "...", "href": "/..." }],
     "footer_legal_links":     [{ "label": "...", "href": "/..." }]
   }
   قواعد اعتبارسنجی (سمت سرور، قبل از رسیدن به کلاینت):
     • فقط آیتم‌هایی که هم label و هم href غیرخالی دارند نگه داشته می‌شوند.
     • هر ورودی trim می‌شود؛ HTML مجاز نیست (رندر به‌صورت متن JSX ⇒ صفر XSS).
     • آرایهٔ خالی/نامعتبر ⇒ null تا کامپوننت‌ها به fallback هاردکد برگردند
       (فوتر هرگز خالی/شکسته نمی‌شود). */
export interface FooterLinkEntry {
  label: string
  href: string
}

export interface FooterLinksJson {
  version?: number
  quick_links?: FooterLinkEntry[]
  customer_service_links?: FooterLinkEntry[]
  footer_legal_links?: FooterLinkEntry[]
}

/** اعتبارسنجی یک لیست ورودی از JSON؛ خروجی خالی ⇒ null (یعنی fallback). */
export function sanitizeFooterLinkList(input: unknown): FooterLinkEntry[] | null {
  if (!Array.isArray(input)) return null
  const out: FooterLinkEntry[] = []
  for (const raw of input) {
    if (!raw || typeof raw !== "object") continue
    const label = typeof (raw as FooterLinkEntry).label === "string" ? (raw as FooterLinkEntry).label.trim() : ""
    const href = typeof (raw as FooterLinkEntry).href === "string" ? (raw as FooterLinkEntry).href.trim() : ""
    if (!label || !href) continue
    out.push({ label, href })
  }
  return out.length > 0 ? out : null
}


/* ─── تایپ داده‌های داینامیک پاس‌داده‌شده از server به client ───
   فقط مقادیر سریالایز (primitive/plain object) — بدون کلاس React یا تابع.
   آیکون‌ها در سمت کلاینت از ایمپورت مستقیم ماژول‌ها resolve می‌شوند. */
export interface FooterData {
  phoneRaw: string | null // عدد خام برای tel: و نمایش
  email: string | null
  address: string | null // G21 — از footer_address
  hours: string | null // G21 — از footer_hours (خالی = ردیف رندر نمیشود)
  aboutText: string | null // G21 — از footer_about_text
  socialOverrides: Record<string, string> // نگاشت label→href واقعی از CMS
  linkOverrides: Record<string, FooterLinkEntry[]> // G23 — id گروه → لیست لینک از footer_links_json
  logoUrl: string | null // اگر logo_desktop_url در settings موجود باشد
  logoVersion: string // برای cache-busting
}
