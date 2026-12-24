"use client"

"use client"

/**
 * @deprecated G21 (2026-09-19) — کد مرده.
 * در هیچ فایلی import نمی‌شود (grep کل apps/storefront/src فقط تعریف خودش را
 * برمی‌گرداند). خبرنامهٔ فوتر فعلاً در UI رندر نمی‌شود. فایل طبق قاعدهٔ سری
 * «حذف بدون تأیید ممنوع» نگه داشته شده است؛ تصمیم حذف/فعال‌سازی به تیکت
 * جداگانه موکول می‌شود.
 */
import { useState } from "react"
import { ChevronLeft, Lock, Mail, User } from "lucide-react"

/**
 * بخش ۳ — باکس خبرنامه.
 * state کنترل‌شده برای input؛ onSubmit فقط preventDefault می‌کند.
 * TODO: اتصال به API واقعی خبرنامه — فعلاً هیچ ادعای موفقیت در UI نشان داده نمی‌شود.
 */
export default function FooterNewsletter() {
  const [value, setValue] = useState("")

  return (
    <div className="rounded-2xl border border-white/[0.06] bg-white/[0.04] p-5 md:p-6">
      {/* آیکون Mail داخل دایره */}
      <div className="mb-3 flex justify-center md:justify-start">
        <span className="flex h-11 w-11 items-center justify-center rounded-full border border-[#f47b20]/40 bg-[#f47b20]/10">
          <Mail className="h-5 w-5 text-[#f47b20]" />
        </span>
      </div>

      <h4 className="text-center text-sm font-bold text-white md:text-right">
        از پیشنهادهای ویژه جا نمانید
      </h4>
      <p className="mt-2 text-center text-[12px] leading-6 text-gray-400 md:text-right">
        عضو خبرنامه ما شوید و از تخفیف‌ها، جدیدترین محصولات و مطالب کاربردی باخبر
        شوید.
      </p>

      <form
        className="mt-4"
        onSubmit={(e) => {
          e.preventDefault()
          // TODO: اتصال به API واقعی خبرنامه (مثلاً POST /newsletter/subscribe با مقدار value)
          // فعلاً submit واقعی انجام نمی‌شود و پیام موفقیت نشان داده نمی‌شود.
        }}
      >
        {/* input تک‌خطی با آیکون User سمت راست */}
        <div className="relative">
          <User className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
          <input
            type="text"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="ایمیل یا شماره موبایل خود را وارد کنید"
            aria-label="ایمیل یا شماره موبایل"
            className="w-full rounded-xl border border-white/[0.08] bg-[#0d1326] py-2.5 pr-10 pl-3 text-[13px] text-white placeholder:text-gray-500 focus:border-[#f47b20]/50 focus:outline-none focus:ring-1 focus:ring-[#f47b20]/30"
          />
        </div>

        {/* دکمه پهنای کامل */}
        <button
          type="submit"
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-[#f47b20] py-2.5 text-sm font-bold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#e06d15] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f47b20]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0d1326]"
        >
          عضویت در خبرنامه
          <ChevronLeft className="h-4 w-4" />
        </button>
      </form>

      {/* متن امنیت اطلاعات */}
      <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-gray-500">
        <Lock className="h-3 w-3" />
        اطلاعات شما نزد ما امن و محفوظ است.
      </p>
    </div>
  )
}
