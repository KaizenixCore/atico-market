/**
 * media-specs — Single Source of Truth برای نسبت/ابعاد پیشنهادی هر فیلد رسانه.
 *
 * همهٔ مقادیر از کلاس‌های واقعی استورفرانت استخراج شده‌اند (نه حدس):
 *   - HeroSlider.tsx:87  → دسکتاپ `.content-container`(max-w-1440) h-[340px] xl:h-[380px]
 *   - HeroSlider.tsx:162 → موبایل `w-full h-[260px] sm:h-[320px]` (پهنا ~390 در گوشی)
 *   - CategoriesSection.tsx:54 → کارت‌های «دسته‌بندی محصولات» مربع `aspect-square` (G35)
 *
 * «ابعاد پیشنهادی آپلود» = ابعاد CSS واقعی × ۲ (حداقل، برای نمایشگر Retina 2x).
 * هر دو پنل و (در صورت امکان) استورفرانت باید از همین بخوانند — تعریف دوباره ممنوع.
 */

export interface MediaSpec {
  /** کلید کوتاه برای MediaField.specKey */
  key: string
  /** برچسب فارسی برای نمایش در hint */
  label: string
  /** نسبت نمایش واقعی در سایت به‌صورت [عرض، ارتفاع] CSS */
  ratio: [number, number]
  /** ابعاد پیشنهادی آپلود (برای non-fixed = CSS × ۲) */
  recommend: [number, number]
  /** شرح انسان‌خوان نسبت (پرتره/لنداسکیپ/…) */
  orientation?: string
  /** true برای اسپک‌های ثابت پلتفرم (فاوآیکون ۵۱۲، OG ۱۲۰۰×۶۳۰، لوگوی برند) — قانون ۲× اعمال نمی‌شود */
  fixedSize?: boolean
  /** سقف حجم مگابایت (پیش‌فرض: image=5) */
  maxSizeMB?: number
  /** نوع پذیرفته (پیش‌فرض: image) */
  accept?: 'image' | 'video'
  /**
   * G26 — این اسپک با `object-contain` در یک باکس سیال نمایش داده می‌شود
   * (بدون cover) ⇒ هشدار «درصد بریدگی» برایش بی‌معناست و باید غیرفعال شود.
   * نمونه: نمادهای اعتماد فوتر (FooterTrustBadges.tsx).
   */
  noCrop?: boolean
  /** یادداشت تکمیلی برای hint (مثل رفتار ارتفاع ثابت/عرض سیال) */
  note?: string
  /**
   * G35-Fix — متن راهنمای آپلود که در MediaField دیده می‌شود. اگر مقدار داشته
   * باشد، جای متنِ تولیدشدهٔ `mediaSpecHint()` نمایش داده می‌شود (برای وقتی که
   * ابعاد نمایش به‌صورت پرتره/افقی است و متن دقیق‌تری لازم است).
   */
  hint?: string
}

export const MEDIA_SPECS: Record<string, MediaSpec> = {
  // G35-Fix — دو specKey جدا چون دو نوع باکسِ متفاوت در «دسته‌بندی محصولات» داریم:
  // کارت شاخص (کارت #۱) پرترهٔ ۲۲۰×۳۰۰ است و بقیهٔ کارت‌ها افقی با ارتفاع ثابت ۱۴۵.
  'category-featured-hero': {
    key: 'category-featured-hero',
    label: 'دستهٔ شاخص (کارت بزرگ صفحهٔ اصلی)',
    ratio: [11, 15], // کارت شاخص: w-[220px] h-[300px] => ۲۲۰×۳۰۰
    recommend: [440, 600],
    orientation: 'عمودی',
    note: 'کارت شاخص صفحهٔ اصلی ۲۲۰×۳۰۰ پیکسل نمایش داده می‌شود (نسبت ۱۱:۱۵).',
    // G35-Fix — کارت با object-fit: contain نمایش داده می‌شود ⇒ بریدگی نداریم و
    // هشدار «درصد بریدگی» بی‌معناست (فقط فضای خالی می‌ماند).
    noCrop: true,
    hint: 'سایز پیشنهادی: ۴۴۰×۶۰۰ پیکسل (عمودی، نسبت ۱۱:۱۵) — رعایت این نسبت برای بهترین نمایش توصیه می‌شود؛ عکس‌های با نسبت دیگر بدون کراپ ولی با کمی فضای خالی نمایش داده می‌شوند.',
  },
  // کارت‌های گرید دسکتاپ: باکس واقعی ۲۶۵×۱۴۵ (~۲:۱ پهن) — G35-Fix3: راهنما به نسبت
  // واقعی برمی‌گردد (قبلاً اشتباهاً ۶۰۰×۶۰۰ مربع داده شده بود که با cover در باکس
  // پهن ~۴۵٪ ارتفاع عکس را می‌بُرید). عکس با object-fit: cover کل باکس را پر می‌کند.
  'category-featured-grid': {
    key: 'category-featured-grid',
    label: 'دسته‌های صفحهٔ اصلی (کارت‌های گرید، تصویر دسکتاپ)',
    ratio: [580, 290], // باکس واقعی 265×145 ≈ ۲:۱ — عدد دقیق تا هشدار «۵۸۰:۲۹۰» بدهد
    recommend: [580, 290],
    orientation: 'افقی',
    note: 'کارت‌های گرید دسکتاپ ۲۶۵×۱۴۵ پیکسل (≈۲:۱) نمایش داده می‌شوند (ارتفاع ثابت؛ عرض با ستون‌ها تغییر می‌کند).',
    hint: 'سایز پیشنهادی: ۵۸۰×۲۹۰ پیکسل (افقی، نسبت ۲:۱) — موضوع اصلی را وسط کادر قرار دهید؛ این نسبت دقیقاً با ابعاد نمایش کارت در دسکتاپ مطابقت دارد و کراپ اضافی رخ نمی‌دهد.',
  },
  // تصویر موبایل (اختیاری): در کاروسل موبایل کارت‌ها مربع‌اند ⇒ استاندارد ۶۰۰×۶۰۰.
  // اگر آپلود نشود، همان تصویر دسکتاپ (با fallback) در موبایل استفاده می‌شود.
  'category-featured-grid-mobile': {
    key: 'category-featured-grid-mobile',
    label: 'دسته‌های صفحهٔ اصلی (تصویر موبایل، اختیاری)',
    ratio: [1, 1],
    recommend: [600, 600],
    orientation: 'مربع',
    note: 'در موبایل کارت‌های دسته‌بندی در کاروسل به‌صورت مربع نمایش داده می‌شوند.',
    hint: 'سایز پیشنهادی: ۶۰۰×۶۰۰ پیکسل (مربع) — چون در موبایل کارت‌ها در کاروسل به‌صورت مربع نمایش داده می‌شوند. اگر این تصویر را آپلود نکنید، همان تصویر دسکتاپ در موبایل استفاده می‌شود و ممکن است کمی کراپ بخورد.',
  },
  'category-featured': {
    key: 'category-featured',
    label: 'دستهٔ شاخص (تصویر)',
    ratio: [2, 1],
    recommend: [580, 290],
    orientation: 'افقی',
    note: 'کارت‌های دسته‌بندی ارتفاع ثابت دارند؛ عکس‌های با نسبت متفاوت به‌صورت contain (بدون کراپ) نمایش داده می‌شوند.',
  },
  'hero-desktop': {
    key: 'hero-desktop',
    label: 'اسلایدر Hero دسکتاپ',
    ratio: [1440, 380], // content-container max-w-1440 + h-[380px] (HeroSlider.tsx:87)
    recommend: [2880, 760], // 2x
    orientation: 'لنداسکیپ',
    note: 'ارتفاع ثابت ۳۸۰ پیکسل است و عرض تا ۱۴۴۰ پیکسل سِیلان دارد — در نمایشگرهای عریض از طرفین بریده می‌شود؛ سوژهٔ اصلی را وسط کادر بگذارید.',
  },
  'hero-mobile': {
    key: 'hero-mobile',
    label: 'اسلایدر Hero موبایل',
    ratio: [390, 260], // w-full h-[260px] (HeroSlider.tsx:162)
    recommend: [780, 520], // 2x
    orientation: 'لنداسکیپ',
  },
  'product-thumb': {
    key: 'product-thumb',
    label: 'تصویر کارت محصول (لیست/گرید)',
    ratio: [400, 500], // thumbnail/index.tsx:37 aspect-[4/5]
    recommend: [800, 1000], // 2x
    orientation: 'پرتره',
  },
  'product-gallery': {
    key: 'product-gallery',
    label: 'تصویر بزرگ صفحهٔ محصول',
    ratio: [4, 3], // product-gallery/index.tsx:503,561 aspect-[4/3] max-h-[420px]
    recommend: [1120, 840], // 2x (~560×420 CSS)
    orientation: 'لنداسکیپ',
  },
  favicon: {
    key: 'favicon',
    label: 'فاوآیکون',
    ratio: [512, 512],
    recommend: [512, 512],
    orientation: 'مربع',
    fixedSize: true, // استاندارد PWA ثابت — ۲× معنا ندارد
  },
  'og-image': {
    key: 'og-image',
    label: 'تصویر اشتراک (OG)',
    ratio: [1200, 630],
    recommend: [1200, 630],
    orientation: 'لنداسکیپ',
    fixedSize: true, // اسپک OpenGraph ثابت — تغییرش اشتراک‌گذاری را خراب می‌کند
  },
  // G48 — کاور پست وبلاگ (نسبت ۱۶:۹ تقریبی؛ همان استاندارد OG/شبکه‌های اجتماعی).
  // بدون maxSizeMB: راهنمای «حداکثر ۳۰۰KB» در hint دقیقاً همان چیزی است که
  // مدیر محتوا نیاز دارد و سقف سختِ مشترک ۵MB دست‌نخورده می‌ماند
  // (پیام خطای MediaField حجم را به مگابایت گِرد می‌کند و برای ۰٫۳MB عدد «۰» می‌داد).
  'blog-cover': {
    key: 'blog-cover',
    label: 'کاور پست وبلاگ',
    ratio: [1200, 630],
    recommend: [1200, 630],
    orientation: 'لنداسکیپ',
    fixedSize: true,
    hint: 'سایز پیشنهادی: ۱۲۰۰×۶۳۰ پیکسل · فرمت WebP/JPG · حداکثر ۳۰۰KB',
  },
  'brand-logo': {
    key: 'brand-logo',
    label: 'لوگوی برند',
    ratio: [400, 200],
    recommend: [400, 200],
    orientation: 'لنداسکیپ',
    fixedSize: true, // اسپک ثابت F4.0-P5 — لوگوها SVG/PNG شفاف ۲:۱
  },
  'site-logo': {
    key: 'site-logo',
    label: 'لوگوی سایت (هدر)',
    ratio: [400, 100],
    recommend: [400, 100],
    orientation: 'لنداسکیپ',
    fixedSize: true,
    note: 'ارتفاع نمایش در هدر ثابت ۴۴px (دسکتاپ) / ۳۶px (موبایل) — لوگوی شفاف PNG/SVG با عرض ≥ ۴۰۰ پیکسل.',
  },
'banner-featured': {
    key: 'banner-featured',
    label: 'بنر الهام‌بخش (بنرهای الهام‌بخش)',
    ratio: [16, 10], // G14 — باکس ثابت ۱۶:۱۰ در همهٔ بریک‌پوینت‌ها (نه پرتره؛ همهٔ دارایی‌های واقعی لنداسکیپ‌اند)
    recommend: [1600, 1000], // G14 — اسپک استاندارد خروجی طراح → ۰٪ برش در باکس ۱۶:۱۰
    orientation: 'لنداسکیپ',
    note: 'خروجی استاندارد: ۱۶۰۰×۱۰۰۰ پیکسل (نسبت ۱۶:۱۰ لنداسکیپ). منطقهٔ امن: همهٔ محتوای مهم (سوژه/محصول + متن) حداقل ۸٪ (~۱۲۸ پیکسل افقی و ~۸۰ پیکسل عمودی) از هر لبه فاصله داشته باشد؛ بنرهای قدیمی ۱۹۲۰×۱۰۸۰ حدود ۱۰٪ از پهلوی چپ/راست بریده می‌شوند (داخل منطقهٔ امن). خوانایی متن: تیتر ≥ ۶۴ پیکسل و زیرمتن ≥ ۴۰ پیکسل، اندازه‌گیری‌شده روی کانواس ۱۶۰۰ پیکسلی.',
  },
  'trust-badge': {
    key: 'trust-badge',
    label: 'نماد اعتماد (ردیف فوتر)',
    // G27b — FooterTrustBadges.tsx: ارتفاع ثابت ۴۸px (≥md) / ۴۰px (موبایل) و
    // عرض سیال با سقف ۱۶۰px (دسکتاپ) / ۱۳۰px (موبایل) + object-contain.
    ratio: [160, 48],
    recommend: [320, 96], // 2× ارتفاع دسکتاپ (۴۸px)
    orientation: 'لنداسکیپ',
    noCrop: true,
    note: 'با object-contain نمایش داده می‌شود (هیچ برشی رخ نمی‌دهد) و ارتفاع نمایش همهٔ نمادها یکسان است: ۴۸px دسکتاپ / ۴۰px موبایل — پس فایل با ارتفاع کمتر از ۴۸px در سایت بزرگ‌نمایی (تار) می‌شود. رستری (PNG/WebP): ارتفاع منبع حداقل ۹۶px بدهید تا روی نمایشگر 2x هم شارپ بماند؛ SVG برداری محدودیت ندارد. لوگوی شفاف و بدون کادر. برای SVG از «روش پیشرفته: استفاده از آدرس تصویر» استفاده کنید.',
  },
  'trust-badge-full': {
    key: 'trust-badge-full',
    label: 'تصویر بزرگ مجوز (لایت‌باکس نماد اعتماد)',
    // TrustBadgeModal.tsx — max-h ۸۰٪ ارتفاع صفحه و max-w ۸۵٪ عرض، بدون ریسایز.
    // تصویر مجوز (ساماندهی/اینماد) عمودی است ⇒ نسبت پیشنهادی پرتره.
    ratio: [900, 1200],
    recommend: [900, 1200],
    orientation: 'پرتره',
    fixedSize: true, // ابعاد فایل بدون تغییر نمایش داده می‌شود ⇒ ۲× معنا ندارد
    noCrop: true,
    note: 'در لایت‌باکس با max-h ۸۰٪ ارتفاع صفحه نمایش داده می‌شود؛ سایت هیچ ریسایز/کراپی اعمال نمی‌کند و تصویر اصلی حفظ می‌شود.',
  },
}

export function getMediaSpec(key: string): MediaSpec | undefined {
  return MEDIA_SPECS[key]
}

/**
 * مقایسهٔ نسبت طبیعی تصویر با نسبت هدف.
 * devPct > 0 → تصویر عریض‌تر از کادر هدف (کناره‌ها بریده می‌شوند)
 * devPct < 0 → تصویر باریک‌تر از کادر هدف (بالا/پایین بریده می‌شود)
 * نسبت به بزرگ‌ترین تطبیق (contain/cover) محاسبه می‌شود.
 */
export function computeRatioMismatch(naturalW: number, naturalH: number, targetW: number, targetH: number): { deviationPct: number; cropPct: number } | null {
  if (!naturalW || !naturalH || !targetW || !targetH) return null
  const imgRatio = naturalW / naturalH
  const targetRatio = targetW / targetH
  const deviation = ((imgRatio - targetRatio) / targetRatio) * 100 // % انحراف نسبت
  if (Math.abs(deviation) <= 8) return null // انحراف ≤ ۸٪ → نویز نکن

  // درصد بریدگی واقعی (وقتی cover می‌شود):
  let cropPct = 0
  if (deviation > 0) {
    // تصویر عریض‌تر از کادر → چپ/راست بریده می‌شود
    cropPct = (1 - targetRatio / imgRatio) * 100
  } else {
    // تصویر باریک‌تر از کادر → بالا/پایین بریده می‌شود
    cropPct = (1 - imgRatio / targetRatio) * 100
  }
  return { deviationPct: Math.abs(deviation), cropPct }
}

/** فرمت فارسی ابعاد پیشنهادی برای hint (fixedSize → عدد ثابت بدون ۲×). */
export function mediaSpecHint(spec: MediaSpec): string {
  // G35-Fix — اگر اسپک متن راهنمای اختصاصی داشته باشد (ابعاد پرتره/افقی دقیق)،
  // همان نمایش داده می‌شود؛ در غیر این صورت متن استاندارد تولید می‌شود.
  if (spec.hint) return spec.hint
  const [w, h] = spec.recommend
  const sizeMB = spec.maxSizeMB ?? 5
  const note = spec.note ? ` · ${spec.note}` : ''
  return `ابعاد پیشنهادی: ${w.toLocaleString('fa-IR')}×${h.toLocaleString('fa-IR')} پیکسل (نسبت ${spec.ratio[0]}:${spec.ratio[1]} ${spec.orientation ?? ''}) · حداکثر ${sizeMB.toLocaleString('fa-IR')} مگابایت${note}`
}