import { Truck, BadgeCheck, ShieldCheck, Headset } from "lucide-react";

const benefits = [
  {
    icon: Truck,
    title: "ارسال سریع و تحویل اکسپرس",
    subtitle: "ارسال به سراسر کشور",
  },
  {
    icon: BadgeCheck,
    title: "ضمانت اصالت کالا",
    subtitle: "تضمین ۱۰۰٪ اصالت محصولات",
  },
  {
    icon: ShieldCheck,
    title: "پرداخت امن",
    subtitle: "درگاه‌های پرداخت معتبر",
  },
  {
    icon: Headset,
    title: "پشتیبانی پاسخگو",
    subtitle: "پاسخگویی قبل و بعد از خرید",
  },
];

export default function ServiceBenefits() {
  return (
    <section className="w-full px-3 sm:px-4 lg:px-6" aria-label="خدمات فروشگاه">
      <div className="content-container overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        {/* Desktop: 4 columns */}
        <div className="hidden lg:grid lg:grid-cols-4" dir="rtl">
          {benefits.map((b, i) => {
            const Icon = b.icon;
            const hasSeparator = i < benefits.length - 1;
            return (
              <div
                key={i}
                className={`group relative flex min-h-[96px] items-center justify-center gap-4 px-5 py-4 ${
                  hasSeparator ? "border-l border-gray-200" : ""
                }`}
              >
                {/* Icon on the RIGHT (first DOM child under dir=rtl renders on right side) */}
                <div
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#1a2744]/10 bg-gradient-to-br from-[#f7f9fc] to-[#eef3f8] text-[#1a2744] shadow-[0_4px_12px_rgba(26,39,68,0.08)] transition-all duration-300 group-hover:-translate-y-0.5 group-hover:border-[#f47b20]/30 group-hover:text-[#f47b20] group-hover:shadow-[0_6px_16px_rgba(26,39,68,0.12)]"
                  aria-hidden="true"
                >
                  <Icon size={27} strokeWidth={1.8} />
                </div>
                {/* Text on the LEFT */}
                <div className="min-w-0 flex-1 text-right">
                  <p className="text-sm font-bold leading-6 text-[#1a2744]">
                    {b.title}
                  </p>
                  <p className="mt-0.5 text-xs leading-5 text-gray-500">
                    {b.subtitle}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Tablet: 2 columns */}
        <div className="hidden sm:grid sm:grid-cols-2 lg:hidden" dir="rtl">
          {benefits.map((b, i) => {
            const Icon = b.icon;
            return (
              <div
                key={i}
                className={`group relative flex min-h-[88px] items-center justify-center gap-3 px-4 py-4 ${
                  i % 2 === 0 ? "border-l border-gray-200" : ""
                } ${i < 2 ? "border-b border-gray-200" : ""}`}
              >
                <div
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#1a2744]/10 bg-gradient-to-br from-[#f7f9fc] to-[#eef3f8] text-[#1a2744] shadow-[0_4px_12px_rgba(26,39,68,0.08)] transition-all duration-300"
                  aria-hidden="true"
                >
                  <Icon size={22} strokeWidth={1.8} />
                </div>
                <div className="min-w-0 flex-1 text-right">
                  <p className="text-xs font-bold leading-5 text-[#1a2744]">
                    {b.title}
                  </p>
                  <p className="mt-0.5 text-[10px] leading-4 text-gray-500">
                    {b.subtitle}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Mobile: 1 column */}
        <div className="grid grid-cols-1 sm:hidden" dir="rtl">
          {benefits.map((b, i) => {
            const Icon = b.icon;
            return (
              <div
                key={i}
                className={`group relative flex min-h-[76px] items-center justify-center gap-3 px-4 py-3 ${
                  i < benefits.length - 1 ? "border-b border-gray-200" : ""
                }`}
              >
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#1a2744]/10 bg-gradient-to-br from-[#f7f9fc] to-[#eef3f8] text-[#1a2744] shadow-[0_4px_12px_rgba(26,39,68,0.08)] transition-all duration-300"
                  aria-hidden="true"
                >
                  <Icon size={20} strokeWidth={1.8} />
                </div>
                <div className="min-w-0 flex-1 text-right">
                  <p className="text-xs font-bold leading-5 text-[#1a2744]">
                    {b.title}
                  </p>
                  <p className="mt-0.5 text-[10px] leading-4 text-gray-500">
                    {b.subtitle}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}