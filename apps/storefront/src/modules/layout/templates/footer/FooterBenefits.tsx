import { BENEFITS } from "./footer-data"

/**
 * بخش ۱ — نوار مزایا (شیک، حرفه‌ای، هتل‌تری).
 *
 * موبایل: گرید ۲×۲ با کارت‌های حرفه‌ای.
 * دسکتاپ: یک نوار pill افقی عرض کامل.
 *
 * نکته: چون این نوار با translate-y منفی از مرز بالایی فوتر بیرون می‌زند
 * و روی محتوای صفحه بالایی می‌افتد، پس‌زمینه آن باید کاملاً کدر و پررنگ باشد
 * (رنگ سرمه‌ای #131a33) تا روی هر دو پس‌زمینه واضح دیده شود.
 *
 * ترتیب (راست‌به‌چپ): پشتیبانی، پرداخت امن، ضمانت اصالت، ارسال سریع.
 */
export default function FooterBenefits() {
  return (
    <>
      {/* ─── موبایل: گرید ۲×۲ حرفه‌ای ─── */}
      <div className="grid grid-cols-2 gap-3 md:hidden">
        {BENEFITS.map((item) => (
          <div
            key={item.title}
            className="group relative overflow-hidden rounded-2xl border border-white/10 bg-[#131a33] p-4 shadow-lg shadow-black/20 transition-all duration-300 hover:border-[#f47b20]/30"
          >
            {/* خط نیمه‌مات نارنجی زیر کارت */}
            <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-l from-transparent via-[#f47b20]/50 to-transparent" />

            {/* آیکون در دایره با پس‌زمینه گرادینت */}
            <div className="relative mb-3">
              <div className="absolute inset-0 -z-10 rounded-full blur-md bg-[#f47b20]/25" />
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-[#f47b20]/25 to-[#f47b20]/5 ring-1 ring-[#f47b20]/30">
                <item.icon className="h-5 w-5 text-[#f47b20]" strokeWidth={1.8} />
              </div>
            </div>

            <h4 className="text-[13px] font-bold leading-tight text-white">
              {item.title}
            </h4>
            <p className="mt-1 text-[11px] leading-[1.6] text-gray-400">
              {item.desc}
            </p>
          </div>
        ))}
      </div>

      {/* ─── دسکتاپ: نوار pill حرفه‌ای ─── */}
      <div className="hidden md:block">
        <div className="relative flex items-stretch overflow-hidden rounded-3xl border border-white/10 bg-[#131a33] shadow-[0_10px_40px_-5px_rgba(0,0,0,0.4)]">
          {BENEFITS.map((item, idx) => (
            <div
              key={item.title}
              className="relative flex flex-1 items-center justify-center gap-4 px-6 py-5"
            >
              {/* جداکننده عمودی */}
              {idx > 0 && (
                <div className="absolute inset-y-4 right-0 w-px bg-gradient-to-b from-transparent via-white/10 to-transparent" />
              )}

              {/* هاله نوری پشت آیکون */}
              <div className="relative shrink-0">
                <div className="absolute -inset-2 rounded-full bg-[#f47b20]/15 blur-lg" />
                <div className="relative flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-[#f47b20]/25 to-[#f47b20]/5 ring-1 ring-[#f47b20]/30">
                  <item.icon className="h-6 w-6 text-[#f47b20]" strokeWidth={1.8} />
                </div>
              </div>

              <div className="text-right">
                <div className="text-sm font-bold leading-tight text-white">
                  {item.title}
                </div>
                <div className="mt-1 text-[12px] leading-[1.5] text-gray-400">
                  {item.desc}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  )
}
