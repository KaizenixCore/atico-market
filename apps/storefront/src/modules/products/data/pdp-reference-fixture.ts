/**
 * ════════════════════════════════════════════════════════════════════
 *  REFERENCE FIXTURE (TEMPORARY — DEMO ONLY)
 * ════════════════════════════════════════════════════════════════════
 *
 * Hardcoded content extracted from the reference screenshot (zaq.png)
 * for the Ninja AF400 Air Fryer product page. Used to build a
 * pixel-perfect demo. Toggle USE_REFERENCE_FIXTURE = false to revert
 * to real Medusa product data.
 *
 * Images are LOCAL files under /images/products/ninja-af400/.
 */

/** Toggle: true = render reference fixture; false = use real Medusa data */
export const USE_REFERENCE_FIXTURE = false

/** Local image base path */
const IMG = "/images/products/ninja-af400"

/** ── Types ─────────────────────────────────────────────────────── */

export type ReferenceFeaturePill = {
  icon: string
  label: string
}

export type ReferenceFeatureItem = {
  icon: string
  label: string
}

export type ReferenceSpecRow = {
  label: string
  value: string
}

export type ReferenceFaqItem = {
  question: string
  answer: string
}

export type ReferenceKeyAttribute = {
  /** lucide icon name key */
  icon: string
  label: string
  value: string
}

export type ReferenceProCon = {
  /** lucide icon name key */
  icon: string
  text: string
}

export type ReferenceVariantOption = {
  value: string
  label: string
  inStock: boolean
  /** variant-specific pricing (optional; falls back to product-level price) */
  price?: {
    original: number
    final: number
    discountPercent: number
  }
}

export type ReferenceRelatedProduct = {
  id: string
  title: string
  model: string
  image: string
  price: number
  originalPrice?: number
  discountPercent?: number
  rating: number
  reviewCount: number
}

export type ReferenceProductData = {
  breadcrumb: { label: string; isCurrent: boolean }[]
  category: string
  title: string
  titleEn: string
  sku?: string
  brand?: string
  rating: number
  reviewCount: number
  viewersCount: number
  stockStatus: string
  inStock: boolean
  shortDescription: string
  description: string
  features: ReferenceFeatureItem[]
  pros: ReferenceProCon[]
  cons: ReferenceProCon[]
  keyAttributes: ReferenceKeyAttribute[]
  trustBadge: {
    title: string
    description: string
  }
  variants: {
    label: string
    options: ReferenceVariantOption[]
  }
  featurePills: ReferenceFeaturePill[]
  price: {
    original: number
    final: number
    discountPercent: number
    currency: string
  }
  images: string[]
  hasVideo: boolean
  videoUrls?: { url: string; platform: string }[]
  specs: ReferenceSpecRow[]
  faq: ReferenceFaqItem[]
  related: ReferenceRelatedProduct[]
}

/** ── The fixture (from zaq.png) ────────────────────────────────── */

export const REFERENCE_PRODUCT: ReferenceProductData = {
  breadcrumb: [
    { label: "خانه", isCurrent: false },
    { label: "لوازم خانگی", isCurrent: false },
    { label: "آشپزخانه", isCurrent: false },
    { label: "سرخ‌کن بدون روغن نینجا مدل AF400", isCurrent: true },
  ],
  category: "سرخ‌کن بدون روغن",
  title: "سرخ‌کن بدون روغن نینجا مدل AF400",
  titleEn: "Ninja AF400 Air Fryer",
  sku: "NIN-AF400-95L",
  brand: "Ninja",
  rating: 4.7,
  reviewCount: 123,
  viewersCount: 51,
  stockStatus: "موجود در انبار",
  inStock: true,
  shortDescription: "راحتی و دوام مهندسی‌شده با فناوری پخت هم‌زمان",
  description:
    "سرخ‌کن بدون روغن نینجا مدل AF400 با فناوری DualZone به شما امکان می‌دهد دو غذا را هم‌زمان بپزید. این دستگاه با توان ۲۴۷۰ وات و سیستم گردش هوای گرم، غذاهای سالم و تردی را بدون نیاز به روغن فراوان آماده می‌کند.",
  features: [
    { icon: "Layers", label: "فناوری DualZone برای پخت هم‌زمان دو غذا" },
    { icon: "Users", label: "ظرفیت مناسب برای خانواده" },
    { icon: "Zap", label: "توان مصرفی ۲۴۷۰ وات" },
    { icon: "Thermometer", label: "قابلیت تنظیم دما" },
    { icon: "Droplets", label: "شست‌وشوی آسان قطعات" },
  ],
  pros: [
    { icon: "Sparkles", text: "پخت هم‌زمان دو غذا با فناوری DualZone" },
    { icon: "Users", text: "ظرفیت بزرگ ۹.۵ لیتری مناسب خانواده" },
    { icon: "Zap", text: "توان بالا و سرعت پخت سریع" },
    { icon: "Droplets", text: "قطعات قابل شست‌وشو در ماشین ظرفشویی" },
  ],
  cons: [
    { icon: "Ruler", text: "اشغال فضای بیشتر روی پیشخوان" },
    { icon: "Weight", text: "وزن نسبتاً سنگین دستگاه" },
  ],
  keyAttributes: [
    { icon: "Layers", label: "فناوری", value: "DualZone دو منطقه‌ای" },
    { icon: "Gauge", label: "ظرفیت", value: "۹.۵ لیتر" },
    { icon: "Zap", label: "توان مصرفی", value: "۲۴۷۰ وات" },
    { icon: "ShieldCheck", label: "اصالت کالا", value: "برند معتبر Ninja" },
  ],
  trustBadge: {
    title: "تعهد آتیکو مارکت به کیفیت",
    description:
      "این محصول با ضمانت ۱۰۰٪ اصالت و ۱۸ ماه گارانتی شرکتی عرضه می‌شود. با ارسال سریع و رایگان به سراسر ایران، کیفیت را با خیالی آسوده درب منزل تحویل بگیرید!",
  },
  variants: {
    label: "انتخاب ظرفیت",
    options: [
      {
        value: "9.5",
        label: "۹.۵ لیتر",
        inStock: true,
        price: { original: 18900000, final: 16600000, discountPercent: 12 },
      },
      {
        value: "7.6",
        label: "۷.۶ لیتر",
        inStock: true,
        price: { original: 15900000, final: 13500000, discountPercent: 15 },
      },
      {
        value: "4.7",
        label: "۴.۷ لیتر",
        inStock: true,
        price: { original: 12900000, final: 10900000, discountPercent: 16 },
      },
    ],
  },
  featurePills: [
    { icon: "Layers", label: "DualZone" },
    { icon: "Droplets", label: "بدون روغن" },
    { icon: "CookingPot", label: "۶ برنامه پخت" },
    { icon: "Zap", label: "توان ۲۴۷۰ وات" },
  ],
  price: {
    original: 18900000,
    final: 16600000,
    discountPercent: 12,
    currency: "تومان",
  },
  images: [
    `${IMG}/main-1.jpg`,
    `${IMG}/main-2.jpg`,
    `${IMG}/main-3.jpg`,
    `${IMG}/main-4.jpg`,
    `${IMG}/main-5.jpg`,
  ],
  hasVideo: true,
  videoUrls: [
    { url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", platform: "youtube" },
    { url: "https://www.aparat.com/v/abc123xyz", platform: "aparat" },
    { url: '<style>.h_iframe-aparat_embed_frame{position:relative;}.h_iframe-aparat_embed_frame iframe{position:absolute;top:0;left:0;width:100%;height:100%;}</style><div class="h_iframe-aparat_embed_frame"><span style="display: block;padding-top: 57%"></span><iframe src="https://www.aparat.com/video/video/embed/videohash/elc570v/vt/frame?titleShow=true&recom=self" allowFullScreen="true"></iframe></div>', platform: "iframe" },
  ],
  specs: [
    { label: "برند", value: "Ninja" },
    { label: "مدل", value: "AF400" },
    { label: "ظرفیت", value: "۹.۵ لیتر" },
    { label: "توان مصرفی", value: "۲۴۷۰ وات" },
    { label: "تعداد برنامه پخت", value: "۶ برنامه" },
    { label: "نوع کنترل", value: "دیجیتال" },
    { label: "فناوری", value: "DualZone" },
    { label: "ابعاد", value: "۴۵ × ۳۸ × ۳۲ سانتی‌متر" },
    { label: "وزن", value: "۸.۲ کیلوگرم" },
    { label: "گارانتی", value: "۱۸ ماه" },
  ],
  faq: [
    {
      question: "آیا این مدل برای خانواده چند نفره مناسب است؟",
      answer:
        "بله، ظرفیت ۹.۵ لیتری این مدل برای خانواده‌های ۴ تا ۶ نفره کاملاً مناسب است.",
    },
    {
      question: "آیا قطعات قابل شست‌وشو در ماشین ظرفشویی هستند؟",
      answer: "بله، سبد و تکه داخل ماشین ظرفشویی قابل شست‌وشو هستند.",
    },
    {
      question: "گارانتی محصول چقدر است؟",
      answer: "این محصول دارای ۱۸ ماه گارانتی شرکتی است.",
    },
  ],
  related: [
    {
      id: "r1",
      title: "سرخ‌کن بدون روغن فیلیپس HD9252",
      model: "Philips HD9252",
      image: `${IMG}/related-1.jpg`,
      price: 12500000,
      originalPrice: 15000000,
      discountPercent: 17,
      rating: 4.5,
      reviewCount: 89,
    },
    {
      id: "r2",
      title: "سرخ‌کن بدون روغن پارس خزر",
      model: "Pars Khazar TZB-PSJ401",
      image: `${IMG}/related-2.jpg`,
      price: 8900000,
      rating: 4.3,
      reviewCount: 56,
    },
    {
      id: "r3",
      title: "سرخ‌کن گاسونیک GA-30L",
      model: "Gasonic GA-30L",
      image: `${IMG}/related-3.jpg`,
      price: 7200000,
      originalPrice: 8500000,
      discountPercent: 15,
      rating: 4.2,
      reviewCount: 34,
    },
    {
      id: "r4",
      title: "مایکروویو پاناسونیک NN-CD87",
      model: "Panasonic NN-CD87",
      image: `${IMG}/related-4.jpg`,
      price: 18900000,
      rating: 4.8,
      reviewCount: 112,
    },
    {
      id: "r5",
      title: "توستر ساندویچ‌ساز تفال SM1551",
      model: "Tefal SM1551",
      image: `${IMG}/related-5.jpg`,
      price: 3400000,
      originalPrice: 4100000,
      discountPercent: 17,
      rating: 4.4,
      reviewCount: 67,
    },
    {
      id: "r6",
      title: "همزن برقی بوش MS6CM6",
      model: "Bosch MS6CM6",
      image: `${IMG}/related-6.jpg`,
      price: 2800000,
      rating: 4.6,
      reviewCount: 45,
    },
    {
      id: "r7",
      title: "آب‌میوه‌گیری پارس خزر Tiger",
      model: "Pars Khazar Tiger",
      image: `${IMG}/related-7.jpg`,
      price: 5600000,
      originalPrice: 6800000,
      discountPercent: 18,
      rating: 4.1,
      reviewCount: 28,
    },
    {
      id: "r8",
      title: "چای‌ساز برقی مازدا MX-207",
      model: "Mazda MX-207",
      image: `${IMG}/related-8.jpg`,
      price: 1900000,
      rating: 4.5,
      reviewCount: 73,
    },
    {
      id: "r9",
      title: "اتو بخار تفال FV57",
      model: "Tefal FV57",
      image: `${IMG}/related-9.jpg`,
      price: 4200000,
      originalPrice: 5100000,
      discountPercent: 18,
      rating: 4.3,
      reviewCount: 41,
    },
    {
      id: "r10",
      title: "سرخ‌کن بدون روغن بوش AFL-2020",
      model: "Bosch AFL-2020",
      image: `${IMG}/related-10.jpg`,
      price: 9800000,
      rating: 4.7,
      reviewCount: 58,
    },
  ],
}
