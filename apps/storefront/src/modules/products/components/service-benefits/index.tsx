import { Truck, ShieldCheck, Lock, Headphones } from "lucide-react"

const benefits = [
  {
    icon: Truck,
    title: "ارسال سریع و تحویل اکسپرس",
    subtitle: "ارسال به سراسر کشور",
  },
  {
    icon: ShieldCheck,
    title: "ضمانت اصالت کالا",
    subtitle: "تضمین ۱۰۰٪ اصالت محصولات",
  },
  {
    icon: Lock,
    title: "پرداخت امن",
    subtitle: "درگاه‌های پرداخت معتبر",
  },
  {
    icon: Headphones,
    title: "پشتیبانی پاسخ‌گو",
    subtitle: "پشتیبانی قبل و بعد از خرید",
  },
]

export default function ServiceBenefits() {
  return (
    <section
      dir="rtl"
      className="mx-auto max-w-[1440px] bg-white px-4 py-3 sm:px-6"
      aria-label="خدمات فروشگاه"
    >
      {/* Desktop: 4 columns */}
      <ul className="hidden divide-x divide-x-reverse divide-gray-100 lg:grid lg:grid-cols-4">
        {benefits.map((b, i) => {
          const Icon = b.icon
          return (
            <li key={i} className="flex items-center justify-center gap-3 px-4">
              <div className="flex-1 text-right">
                <p className="text-sm font-semibold leading-snug text-[#1a2744]">
                  {b.title}
                </p>
                <p className="mt-0.5 text-xs text-gray-500">{b.subtitle}</p>
              </div>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gray-50">
                <Icon size={20} className="text-[#1a2744]" strokeWidth={1.5} />
              </div>
            </li>
          )
        })}
      </ul>

      {/* Tablet: 2 columns */}
      <ul className="hidden divide-x divide-x-reverse divide-gray-100 sm:grid sm:grid-cols-2 lg:hidden">
        {benefits.map((b, i) => {
          const Icon = b.icon
          return (
            <li key={i} className="flex items-center justify-center gap-3 px-4">
              <div className="flex-1 text-right">
                <p className="text-xs font-semibold leading-snug text-[#1a2744]">
                  {b.title}
                </p>
                <p className="mt-0.5 text-[10px] text-gray-500">{b.subtitle}</p>
              </div>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-50">
                <Icon size={18} className="text-[#1a2744]" strokeWidth={1.5} />
              </div>
            </li>
          )
        })}
      </ul>

      {/* Mobile: 2x2 grid */}
      <ul className="grid grid-cols-2 gap-3 sm:hidden">
        {benefits.map((b, i) => {
          const Icon = b.icon
          return (
            <li key={i} className="flex items-center gap-2 px-2">
              <div className="flex-1 text-right">
                <p className="text-xs font-semibold leading-snug text-[#1a2744]">
                  {b.title}
                </p>
                <p className="mt-0.5 text-[10px] text-gray-500">{b.subtitle}</p>
              </div>
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gray-50">
                <Icon size={16} className="text-[#1a2744]" strokeWidth={1.5} />
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}