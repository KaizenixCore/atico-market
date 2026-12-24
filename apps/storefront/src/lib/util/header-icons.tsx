import { ShieldCheck, Lock, Truck, type LucideIcon } from "lucide-react"

/**
 * G24 — نگاشت نام‌های آیکون نوار اعتماد هدر (ذخیره‌شده در header_trust_bar_json)
 * به کامپوننت‌های Lucide. نام‌های خام کامپوننت هرگز در JSON ذخیره نمی‌شوند؛
 * فقط کلیدهای {"shield","lock","truck"} مجازند (همان whitelist پنل مدیریت).
 * مقدار ناشناخته ⇒ ShieldCheck (پیش‌فرض دفاعی).
 */
const HEADER_TRUST_ICON_MAP: Record<string, LucideIcon> = {
  shield: ShieldCheck,
  lock: Lock,
  truck: Truck,
}

export function headerIconFor(name: string): LucideIcon {
  return HEADER_TRUST_ICON_MAP[name] || ShieldCheck
}

/** رندر آیکون با کلاس اختصاصی (سایز/رنگ از سمت استفاده‌کننده). */
export function TrustIcon({ name, className }: { name: string; className?: string }) {
  const Icon = headerIconFor(name)
  return <Icon className={className} />
}