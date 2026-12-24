/**
 * کلمات کلیدی برای انتخاب آیکون دسته‌بندی
 * هر آیتم شامل کلمات فارسی و انگلیسی است
 */

import { LucideIcon } from "lucide-react"
import {
  Package,
  ShoppingCart,
  Grid,
  Users,
  User,
  Gift,
  Clock,
  Shield,
  BookOpen,
  Monitor,
  Smartphone,
  Tablet,
  Laptop,
  Tv,
  Speaker,
  Microwave,
  Refrigerator,
  WashingMachine,
  Fan,
  AirVent,
  Heater,
  CookingPot,
  Utensils,
  Footprints,
  Pen,
  Activity,
  Apple,
  Leaf,
} from "lucide-react"

export type CategoryIconConfig = {
  keywords: string[]
  icon: LucideIcon
  color?: string
}

export const CATEGORY_ICON_KEYWORDS: CategoryIconConfig[] = [
  // لوازم خانگی
  { keywords: ["مایکروویو", "microwave"], icon: Microwave, color: "text-orange-500" },
  { keywords: ["یخچال", "fridge", "refrigerator", "freezer"], icon: Refrigerator, color: "text-blue-500" },
  { keywords: ["لباسشویی", "washing machine", "wash"], icon: WashingMachine, color: "text-sky-500" },
  { keywords: ["ظرفشویی", "dishwasher"], icon: Utensils, color: "text-amber-500" },
  { keywords: ["تلویزیون", "tv", "television"], icon: Tv, color: "text-purple-500" },
  { keywords: ["مانیتور", "monitor"], icon: Monitor, color: "text-indigo-500" },
  { keywords: ["لپ‌تاپ", "laptop", "notebook"], icon: Laptop, color: "text-slate-500" },
  { keywords: ["گوشی", "phone", "mobile", "smartphone"], icon: Smartphone, color: "text-green-500" },
  { keywords: ["تبلت", "tablet"], icon: Tablet, color: "text-cyan-500" },
  { keywords: ["اسپیکر", "speaker", "sound"], icon: Speaker, color: "text-pink-500" },
  { keywords: ["فر", "oven", "اجاق"], icon: CookingPot, color: "text-red-500" },
  { keywords: ["پنکه", "fan", "بادبزن"], icon: Fan, color: "text-teal-500" },
  { keywords: ["کولر", "acer", "air conditioner", "اسپلیت"], icon: AirVent, color: "text-cyan-500" },
  { keywords: ["بخاری", "heater", "شوفاژ"], icon: Heater, color: "text-orange-400" },
  { keywords: ["لامپ", "lamp", "light"], icon: Package, color: "text-yellow-500" },
  { keywords: ["میوه", "fruit"], icon: Apple, color: "text-red-500" },
  { keywords: ["سبزیجان", "vegetable"], icon: Leaf, color: "text-green-500" },

  // پوشاک و لوازم شخصی
  { keywords: ["کیف", "bag", "handbag", "کوله"], icon: ShoppingCart, color: "text-red-400" },
  { keywords: ["کفش", "shoe", "sneaker", "boot"], icon: Footprints, color: "text-blue-400" },
  { keywords: ["لباس", "clothing", "shirt", "pants", "dress"], icon: User, color: "text-purple-400" },
  { keywords: ["عطر", "perfume", "fragrance"], icon: Gift, color: "text-pink-400" },
  { keywords: ["ساعت", "watch"], icon: Clock, color: "text-slate-400" },
  { keywords: ["عینک", "گلس", "sunglasses"], icon: Shield, color: "text-indigo-400" },

  // کودک و اسباب‌بازی
  { keywords: ["کودک", "kids", "baby", "child"], icon: Users, color: "text-emerald-500" },
  { keywords: ["اسباب‌بازی", "toy"], icon: Gift, color: "text-yellow-400" },

  // کتاب و لوازم التحریر
  { keywords: ["کتاب", "book", "ebook"], icon: BookOpen, color: "text-amber-600" },
  { keywords: ["لوازم التحریر", "stationery", "pen"], icon: Pen, color: "text-orange-400" },

  // ورزش
  { keywords: ["ورزش", "sport", "fitness"], icon: Activity, color: "text-lime-500" },

  // پزشکی
  { keywords: ["دارو", "medicine", "pharmacy"], icon: Shield, color: "text-red-500" },

  // مد و فشن
  { keywords: ["پوشاک", "fashion", "clothing"], icon: User, color: "text-purple-500" },
  { keywords: ["کفش", "shoes"], icon: Footprints, color: "text-blue-500" },

  // فناوری
  { keywords: ["کامپیوتر", "computer", "desktop"], icon: Monitor, color: "text-slate-600" },
  { keywords: ["وبلاگ", "blog", "مقاله"], icon: Package, color: "text-cyan-500" },
]

/**
 * پیدا کردن آیکون بر اساس کلمات کلیدی
 */
export function getCategoryIcon(handle: string, name: string): { icon: LucideIcon; color: string } {
  const searchText = `${handle} ${name}`.toLowerCase()

  for (const config of CATEGORY_ICON_KEYWORDS) {
    for (const keyword of config.keywords) {
      if (searchText.includes(keyword.toLowerCase())) {
        return { icon: config.icon, color: config.color || "text-slate-400" }
      }
    }
  }

  // Fallback
  return { icon: Package, color: "text-slate-400" }
}