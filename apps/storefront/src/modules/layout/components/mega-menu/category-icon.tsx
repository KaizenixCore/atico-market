import Image from "next/image"
import {
  Package,
  Tv,
  Monitor,
  Radio,
  Speaker,
  Microwave,
  CookingPot,
  Fan,
  AirVent,
  Heater,
  Thermometer,
  Lightbulb,
  Lamp,
  Plug,
  Battery,
  Bath,
  Toilet,
  Wrench,
  Hammer,
  Drill,
  Utensils,
  Refrigerator,
  type LucideIcon,
} from "lucide-react"
import { getCategoryImage } from "@lib/constants/category-images"

type CategoryIconProps = {
  metadata?: Record<string, unknown> | null
  name?: string
  handle?: string
  size?: number
  className?: string
}

// ── Smart icon mapping based on Persian/English keywords ────────────
type IconMatcher = {
  keywords: string[]
  icon: LucideIcon
}

const ICON_MATCHERS: IconMatcher[] = [
  // لوازم خانگی برقی
  { keywords: ["لباسشویی", "washing", "washer", "laundry"], icon: Battery },
  { keywords: ["ظرفشویی", "dishwasher", "dish"], icon: Utensils },
  { keywords: ["یخچال", "fridge", "refrigerator", "freezer", "سردکن"], icon: Battery },
  { keywords: ["فریزر", "freezer", "deep freeze"], icon: Battery },
  { keywords: ["مایکروویو", "مایکروفر", "microwave", "مایکرو"], icon: Microwave },
  { keywords: ["تلفن", "تلویزیون", "television", "tv", "ال‌ای", "lcd", "oled", "led"], icon: Tv },
  { keywords: ["مانیتور", "monitor", "نمایشگر", "صفحه"], icon: Monitor },
  { keywords: ["رادیو", "radio", "ضبط", "pioneer"], icon: Radio },
  { keywords: ["اسپیکر", "speaker", "بلندگو", "باند", "ساندبار"], icon: Speaker },
  { keywords: ["هدفون", "headphone", "هندزفری", "هدست"], icon: Speaker },
  { keywords: ["اجاق", "گاز", "oven", "stove", "فر", "پخت"], icon: CookingPot },
  { keywords: ["مکنده", "هود", "hood", "اکستراکتور"], icon: Fan },
  { keywords: ["کولر", "cooler", "اسپلیت", "air", "conditioner", "تهویه"], icon: AirVent },
  { keywords: ["پنکه", "fan", "بادبزن", "سقفی"], icon: Fan },
  { keywords: ["بخاری", "heater", "شوفاژ", "گرمایش", "رادیاتور"], icon: Heater },
  { keywords: ["آبگرمکن", "water heater", "بوiler", "دوجداره"], icon: Heater },
  { keywords: ["اتو", "iron", "بخار", "steamer"], icon: Thermometer },
  { keywords: ["جاروبرقی", "vacuum", "جارو"], icon: Battery },
  { keywords: ["چای", "kettle", "کتری", "قهوه", "coffee", "سماور"], icon: Lamp },
  { keywords: ["مخلوط", "blender", "mixer", "همزن", "گوشتکوب"], icon: Battery },
  { keywords: ["آبمیوه", "juicer", "گیر", "آبمرکبات"], icon: Battery },
  { keywords: ["نان", "toaster", "تستر", "ساندویچ", "grill"], icon: CookingPot },
  { keywords: ["سرخ", "fryer", "سرخکن", "پلوپز"], icon: CookingPot },
  { keywords: ["لامپ", "lamp", "light", "چراغ", "لوستر", "آباژور"], icon: Lightbulb },
  { keywords: ["باتری", "battery", "شارژ", "power", "آداپتور"], icon: Plug },
  { keywords: ["دوش", "shower", "حمام", "سونا"], icon: Bath },
  { keywords: ["سرویس", "toilet", "بهداشتی", "دستشویی"], icon: Toilet },
  { keywords: ["آچار", "wrench", "فازمتر", "انبر"], icon: Wrench },
  { keywords: ["چکش", "hammer", "پتک"], icon: Hammer },
  { keywords: ["دریل", "drill", "پیچ", "screwdriver"], icon: Drill },

  // کیف و کفش
  { keywords: ["کیف", "bag", "handbag", "کوله", "backpack"], icon: Package },
  { keywords: ["کفش", "shoe", "shoes", "sneaker", "boot", "sandal"], icon: Package },
  { keywords: ["چرم", "leather", "belt", "کمربند"], icon: Package },
  { keywords: ["جوراب", "sock", "socks"], icon: Package },

  // پوشاک
  { keywords: ["پوشاک", "clothing", "shirt", "t-shirt", "dress", "لباس"], icon: Package },
  { keywords: ["شلوار", "pants", "jeans"], icon: Package },
  { keywords: ["کت", "jacket", "coat", "hoodie"], icon: Package },
  { keywords: ["شال", "scarf", "hat", "کلاه", "cap"], icon: Package },

  // عطر و آرایشی
  { keywords: ["عطر", "perfume", "fragrance", "cologne", "ادکلن"], icon: Package },
  { keywords: ["آرایشی", "cosmetic", "makeup", "skincare", "لوازم آرایش"], icon: Package },

  // اکسسوری
  { keywords: ["ساعت", "watch", "اکسسوری", "accessory", "جواهر"], icon: Package },
  { keywords: ["عینک", "glasses", "sunglasses"], icon: Package },

  // ورزشی
  { keywords: ["ورزش", "sport", "sports", "fitness", "gym"], icon: Package },

  // کودک
  { keywords: ["کودک", "kids", "baby", "children", "اسباب", "toy"], icon: Package },

  // کتاب و لوازم التحریر
  { keywords: ["کتاب", "book", "نویسنده", "آموزش"], icon: Package },

  // سایر
  { keywords: ["هدیه", "gift", "present", "کادو"], icon: Package },
  { keywords: ["گل", "flower", "plant", "گیاه"], icon: Package },
  { keywords: ["سفری", "travel", "مسافر"], icon: Package },
  { keywords: ["موبایل", "phone", "mobile", "گوشی", "tablet"], icon: Monitor },
  { keywords: ["لپ‌تاپ", "laptop", "notebook", "computer", "کامپیوتر"], icon: Monitor },
  { keywords: ["دوربین", "camera", "فیلم", "video"], icon: Monitor },
]

function findIcon(name: string, handle: string): LucideIcon {
  const searchText = `${name} ${handle}`.toLowerCase()

  for (const matcher of ICON_MATCHERS) {
    for (const keyword of matcher.keywords) {
      if (searchText.includes(keyword.toLowerCase())) {
        return matcher.icon
      }
    }
  }

  // Fallback نهایی: Package (خنثی، خاکستری)
  return Package
}

/**
 * کامپوننت آیکون دسته‌بندی با اولویت‌بندی ۳ مرحله‌ای:
 *
 * 1️⃣ metadata.thumbnail_url → عکس واقعی از پنل مدیریت
 * 2️⃣ CATEGORY_IMAGES (handle → path) → عکس محلی از public/images/categories/
 * 3️⃣ Smart lucide icon → بر اساس کلیدواژه‌های name/handle
 * 4️⃣ Fallback مطلق → Package (خاکستری، ساده)
 *
 * هیچ‌وقت ایموجی رندر نمی‌شود.
 */
export function CategoryIcon({
  metadata,
  name = "",
  handle = "",
  size = 20,
  className = "",
}: CategoryIconProps) {
  // اولویت ۱: metadata.thumbnail_url از پنل مدیریت
  const metadataUrl = metadata?.thumbnail_url as string | undefined

  // اولویت ۲: مسیر عکس محلی از CATEGORY_IMAGES
  const localImageUrl = getCategoryImage(handle)

  const imageUrl = metadataUrl || localImageUrl

  // اگر عکس داریم (از metadata یا از mapping محلی)
  if (imageUrl) {
    return (
      <div
        className={`relative shrink-0 overflow-hidden rounded-lg bg-slate-100 ${className}`}
        style={{ width: size * 1.4, height: size * 1.4 }}
      >
        <Image
          src={imageUrl}
          alt={name || "دسته‌بندی"}
          fill
          className="object-cover"
          sizes={`${Math.round(size * 1.4)}px`}
        />
      </div>
    )
  }

  // اولویت ۳: آیکون هوشمند lucide بر اساس کلیدواژه
  const Icon = findIcon(name, handle)

  return (
    <div
      className={`shrink-0 flex items-center justify-center ${className}`}
      style={{ width: size * 1.4, height: size * 1.4 }}
    >
      <Icon
        size={size}
        className="text-slate-400"
        strokeWidth={1.5}
      />
    </div>
  )
}