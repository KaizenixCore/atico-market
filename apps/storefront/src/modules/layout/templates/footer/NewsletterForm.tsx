"use client"

import { ArrowLeft, Mail } from "lucide-react"

export default function NewsletterForm({ isMobile }: { isMobile: boolean }) {
  return (
    <div className={isMobile ? "" : "mb-8 md:mb-10"}>
      <h4 className="text-white text-sm font-semibold mb-3 flex items-center gap-2">
        <Mail className="w-4 h-4 text-orange-400" />
        عضویت در خبرنامه
      </h4>
      <p className="text-gray-400 text-xs mb-3 leading-6">
        از آخرین تخفیف‌ها و محصولات جدید باخبر شوید
      </p>
      <form className="flex gap-2" onSubmit={(e) => e.preventDefault()}>
        <input
          type="email"
          placeholder="ایمیل شما..."
          className="flex-1 bg-white/[0.06] border border-white/[0.1] rounded-lg px-3 py-2.5 text-sm text-white placeholder:text-gray-500 focus:outline-none focus:border-orange-500/50 focus:ring-1 focus:ring-orange-500/20 transition-all duration-200"
        />
        <button
          type="submit"
          className={`bg-gradient-to-l from-[#f47b20] to-[#f97316] text-white rounded-lg text-sm font-semibold hover:shadow-lg hover:shadow-orange-500/20 transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 shrink-0 flex items-center gap-1.5 ${isMobile ? "px-4 py-2.5" : "px-4 py-2"}`}
        >
          {!isMobile && <span className="hidden sm:inline">عضویت</span>}
          <ArrowLeft className="w-4 h-4" />
        </button>
      </form>
    </div>
  )
}
