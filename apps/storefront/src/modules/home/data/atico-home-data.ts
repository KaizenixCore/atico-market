// Temporary data adapters - isolated configuration file
// Replace with real Medusa API calls when backend is available

// G18 — REMOVED: `Category` interface + the `categories` array that lived here.
// It was a hardcoded fallback whose handles (kitchen / refrigerators /
// washing-machines / dishwashers / tvs / cooking / hvac / home-lifestyle) DO
// NOT EXIST in the live `product_category` table — every one of them 404s (G18
// evidence: curl /categories/<handle> → 404 for all 8). Any consumer that fell
// back to it sent real customers to a 404 page.
// The fallback now comes from the LIVE category tree via the shared helper
// `getTopLevelCategories()` in `@lib/util/categories` (see CategoriesSection).

export interface Product {
  id: string;
  title: string;
  subtitle?: string;
  model?: string;
  price: number;
  originalPrice?: number;
  discount?: number;
  image: string;
  rating?: number;
  reviewCount?: number;
  isNew?: boolean;
  inStock?: boolean;
  stockCount?: number;
  category?: string;
}

export interface Testimonial {
  id: string;
  name: string;
  avatar: string;
  rating: number;
  text: string;
  product: string;
  date: string;
  verified: boolean;
}

// G18 — the hardcoded `categories` fallback was deleted here (see the note at
// the top of this file). The G18 replacement is the live tree.

export const amazingOffers: Product[] = [
  {
    id: "ao1",
    title: "جاروبرقی بوش مدل",
    subtitle: "BGL8POW2",
    model: "BGL8POW2",
    price: 9490000,
    originalPrice: 11900000,
    discount: 21,
    image: "/images/pexels/13-pexels-photo-4108715.jpeg",
    rating: 4.5,
    reviewCount: 142,
    inStock: true,
    stockCount: 5,
    category: "kitchen",
  },
  {
    id: "ao2",
    title: "سرخ‌کن بدون روغن فیلیپس",
    subtitle: "HD9952",
    model: "HD9952",
    price: 6900000,
    originalPrice: 9400000,
    discount: 27,
    image: "/images/pexels/16-pexels-photo-5765857.jpeg",
    rating: 4.7,
    reviewCount: 218,
    inStock: true,
    stockCount: 12,
    category: "kitchen",
  },
  {
    id: "ao3",
    title: "ماشین لباسشویی ال‌جی ۹ کیلوگرم",
    subtitle: "F4VSIVP2T",
    model: "F4VSIVP2T",
    price: 28900000,
    originalPrice: 35000000,
    discount: 17,
    image: "/images/pexels/07-pexels-photo-34397245.jpeg",
    rating: 4.3,
    reviewCount: 89,
    inStock: true,
    stockCount: 3,
    category: "washing",
  },
  {
    id: "ao4",
    title: "تلویزیون سامسونگ ۵۵ اینچ",
    subtitle: "AU7700",
    model: "AU7700",
    price: 32900000,
    originalPrice: 39000000,
    discount: 16,
    image: "/images/pexels/19-pexels-photo-6487954.jpeg",
    rating: 4.2,
    reviewCount: 64,
    inStock: false,
    stockCount: 0,
    category: "tv",
  },
  {
    id: "ao5",
    title: "یخچال فریزر مو",
    subtitle: "D48F-003SLW",
    model: "D48F-003SLW",
    price: 21900000,
    originalPrice: 26000000,
    discount: 16,
    image: "/images/pexels/29-pexels-photo-7031761.jpeg",
    rating: 4.0,
    reviewCount: 51,
    inStock: true,
    stockCount: 4,
    category: "refrigerator",
  },
  {
    id: "ao6",
    title: "ماشین ظرفشویی بوش ۱۴ نفره",
    subtitle: "SMS8TI36M",
    model: "SMS8TI36M",
    price: 34500000,
    originalPrice: 41000000,
    discount: 16,
    image: "/images/pexels/34-pexels-photo-8146329.jpeg",
    rating: 4.6,
    reviewCount: 73,
    inStock: true,
    stockCount: 6,
    category: "washing",
  },
  {
    id: "ao7",
    title: "اسپرسوساز دلونگی",
    subtitle: "ECAM200.RI",
    model: "ECAM200.RI",
    price: 31000000,
    originalPrice: 36500000,
    discount: 15,
    image: "/images/pexels/24-pexels-photo-7028113.jpeg",
    rating: 4.8,
    reviewCount: 197,
    inStock: true,
    stockCount: 2,
    category: "kitchen",
  },
  {
    id: "ao8",
    title: "هواپُرِ شیائومی",
    subtitle: "MI Smart Air Fryer",
    model: "MI Air Fryer",
    price: 2600000,
    originalPrice: 3400000,
    discount: 24,
    image: "/images/pexels/26-pexels-photo-7028113.jpeg",
    rating: 4.4,
    reviewCount: 312,
    inStock: true,
    stockCount: 18,
    category: "kitchen",
  },
  {
    id: "ao9",
    title: "اتو بخار فیلیپس",
    subtitle: "GC4999",
    model: "GC4999",
    price: 5200000,
    originalPrice: 6800000,
    discount: 24,
    image: "/images/pexels/04-pexels-photo-12292645.jpeg",
    rating: 4.1,
    reviewCount: 45,
    inStock: true,
    stockCount: 9,
    category: "kitchen",
  },
  {
    id: "ao10",
    title: "تلویزیون سونی ۵۵ اینچ",
    subtitle: "KD-S8X80J",
    model: "KD-S8X80J",
    price: 30000000,
    originalPrice: 35500000,
    discount: 15,
    image: "/images/pexels/20-pexels-photo-6487954.jpeg",
    rating: 4.5,
    reviewCount: 67,
    inStock: true,
    stockCount: 3,
    category: "tv",
  },
  {
    id: "ao11",
    title: "یخچال فریزر ال‌جی",
    subtitle: "GC-B247",
    model: "GC-B247",
    price: 36900000,
    originalPrice: 44000000,
    discount: 16,
    image: "/images/pexels/28-pexels-photo-7031761.jpeg",
    rating: 4.6,
    reviewCount: 128,
    inStock: true,
    stockCount: 2,
    category: "refrigerator",
  },
  {
    id: "ao12",
    title: "جاروبرقی فیلیپس",
    subtitle: "FC9170",
    model: "FC9170",
    price: 8200000,
    originalPrice: 10500000,
    discount: 22,
    image: "/images/pexels/15-pexels-photo-5765857.jpeg",
    rating: 4.0,
    reviewCount: 37,
    inStock: true,
    stockCount: 7,
    category: "kitchen",
  },
];

export const bestSellers: Product[] = [
  {
    id: "bs1",
    title: "یخچال فریزر ال‌جی",
    subtitle: "GC-B247",
    model: "GC-B247",
    price: 36900000,
    image: "/images/pexels/29-pexels-photo-7031761.jpeg",
    rating: 3.5,
    reviewCount: 128,
    inStock: true,
  },
  {
    id: "bs2",
    title: "ماشین ظرفشویی بوش ۱۴ نفره",
    subtitle: "SMS8TI36M",
    model: "SMS8TI36M",
    price: 34500000,
    image: "/images/pexels/34-pexels-photo-8146329.jpeg",
    rating: 4.7,
    reviewCount: 63,
    inStock: true,
  },
  {
    id: "bs3",
    title: "سرخ‌کن بدون روغن نینجا",
    subtitle: "AF100",
    model: "AF100",
    price: 6900000,
    image: "/images/pexels/16-pexels-photo-5765857.jpeg",
    rating: 4.7,
    reviewCount: 189,
    inStock: true,
  },
  {
    id: "bs4",
    title: "تلویزیون سونی ۵۵ اینچ",
    subtitle: "KD-S8X80J",
    model: "KD-S8X80J",
    price: 30000000,
    image: "/images/pexels/19-pexels-photo-6487954.jpeg",
    rating: 4.2,
    reviewCount: 67,
    inStock: true,
  },
  {
    id: "bs5",
    title: "جارویرقی فیلیپس",
    subtitle: "FC9170",
    model: "FC9170",
    price: 8200000,
    image: "/images/pexels/13-pexels-photo-4108715.jpeg",
    rating: 4.0,
    reviewCount: 37,
    inStock: true,
  },
];

// G48 — hardcoded homepage magazine data REMOVED: the section now reads the
// live published posts from /store/blog/posts (lib/data/blog.ts).
export const testimonials: Testimonial[] = [
  {
    id: "1",
    name: "مهدی رضایی",
    avatar: "/images/pexels/10-pexels-photo-35490803.jpeg",
    rating: 5,
    text: "هم قیمت مناسب بود و هم ارسال سریع داشتند. کیفیت محصول هم فوق‌العاده است.",
    product: "اسپرسوساز دلونگی",
    date: "۱۵ اردیبهشت ۱۴۰۳",
    verified: true,
  },
  {
    id: "2",
    name: "سارا محمدی",
    avatar: "/images/pexels/05-pexels-photo-30269649.jpeg",
    rating: 5,
    text: "بسیار راضی بودم از خریدم. پشتیبانی عالی و تحویل به موقع. حتماً دوباره خرید می‌کنم.",
    product: "ماشین لباسشویی ال‌جی",
    date: "۱۲ اردیبهشت ۱۴۰۳",
    verified: true,
  },
  {
    id: "3",
    name: "علی کریمی",
    avatar: "/images/pexels/11-pexels-photo-35490806.jpeg",
    rating: 4,
    text: "محصول اصل بود و کیفیت خوبی داشت. فقط ارسال کمی تأخیر داشت ولی در کل راضی هستم.",
    product: "تلویزیون سامسونگ",
    date: "۱۰ اردیبهشت ۱۴۰۳",
    verified: true,
  },
  {
    id: "4",
    name: "نیلوفر احمدی",
    avatar: "/images/pexels/10-pexels-photo-35490803.jpeg",
    rating: 5,
    text: "از آتیکو مارکت خیلی راضی هستم. قیمت‌ها رقابتی و پشتیبانی واقعاً پاسخگو است.",
    product: "یخچال بوش",
    date: "۸ اردیبهشت ۱۴۰۳",
    verified: true,
  },
];

export const shopByRoom = [
  {
    id: "kitchen",
    name: "آشپزخانه",
    icon: "🍳",
    image: "/images/pexels/25-pexels-photo-7028113.jpeg",
    href: "/categories/kitchen",
  },
  {
    id: "living",
    name: "پذیرایی",
    icon: "🛋",
    image: "/images/pexels/20-pexels-photo-6487954.jpeg",
    href: "/categories/living-room",
  },
  {
    id: "bedroom",
    name: "اتاق خواب",
    icon: "🛏",
    image: "/images/pexels/32-pexels-photo-8082562.jpeg",
    href: "/categories/bedroom",
  },
  {
    id: "laundry",
    name: "شست‌وشو",
    icon: "🫧",
    image: "/images/pexels/08-pexels-photo-34397245.jpeg",
    href: "/categories/laundry",
  },
  {
    id: "smarthome",
    name: "خانه هوشمند",
    icon: "🏠",
    image: "/images/pexels/09-pexels-photo-34558045.jpeg",
    href: "/categories/smart-home",
  },
];

export function formatPrice(price: number): string {
  return price.toLocaleString("fa-IR");
}

export function toPersianDigits(input: number | string): string {
  const persianDigits = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"]
  return String(input).replace(/[0-9]/g, (d) => persianDigits[+d])
}

export const amazingOffersEndDate = "2026-07-16T18:16:35.000Z"