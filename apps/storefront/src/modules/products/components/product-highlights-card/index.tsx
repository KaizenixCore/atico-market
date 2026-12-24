"use client"

import { Layers, Sparkles, BadgeCheck, Zap, CheckCircle2, XCircle } from "lucide-react"

type FeatureItem = { icon: React.ElementType; label: string; value: string }

const features: FeatureItem[] = [
  { icon: Layers,     label: "ظرفیت",       value: "۹.۵ لیتر" },
  { icon: Sparkles,   label: "فناوری",      value: "دو منطقه‌ای DualZone" },
  { icon: BadgeCheck, label: "اصالت کالا",  value: "برند معتبر Ninja" },
  { icon: Zap,        label: "توان مصرفی",  value: "۲۴۷۰ وات" },
]

const strengths = [
  "پخت هم‌زمان دو غذا با فناوری DualZone",
  "ظرفیت بزرگ ۹.۵ لیتری مناسب خانواده",
  "توان بالا و سرعت پخت سریع",
  "قطعات قابل شست‌وشو در ماشین ظرفشویی",
]

const weaknesses = [
  "اشغال فضای بیشتر روی پیشخوان",
  "وزن نسبتاً سنگین دستگاه",
]

export default function ProductHighlightsCard() {
  return (
    <div className="bg-white rounded-2xl border border-slate-100 p-4 md:p-5 shadow-sm" dir="rtl">
      <div className="grid grid-cols-2 gap-5 md:gap-6">
        {/* Right column: Features */}
        <div>
          <h3 className="text-sm font-bold text-slate-800 mb-3">ویژگی‌های اصلی</h3>
          <ul className="flex flex-col gap-2.5">
            {features.map((f) => {
              const Icon = f.icon
              return (
                <li key={f.label} className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs text-slate-400">
                    <Icon className="w-3.5 h-3.5 text-[#f47b20]" />
                    {f.label}
                  </span>
                  <span className="text-xs font-bold text-slate-800">{f.value}</span>
                </li>
              )
            })}
          </ul>
        </div>

        {/* Left column: Strengths + Weaknesses */}
        <div className="flex flex-col gap-4">
          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-emerald-600 mb-2.5">
              <CheckCircle2 className="w-4 h-4" />
              نقاط قوت
            </h3>
            <ul className="flex flex-col gap-2">
              {strengths.map((s) => (
                <li key={s} className="flex items-start gap-1.5 text-xs text-slate-600">
                  <span className="shrink-0 text-emerald-500">
                    <CheckCircle2 className="w-3.5 h-3.5 mt-0.5" />
                  </span>
                  {s}
                </li>
              ))}
            </ul>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-rose-600 mb-2.5 mt-2">
              <XCircle className="w-4 h-4" />
              نقاط ضعف
            </h3>
            <ul className="flex flex-col gap-2">
              {weaknesses.map((w) => (
                <li key={w} className="flex items-start gap-1.5 text-xs text-slate-600">
                  <span className="shrink-0 text-rose-400">
                    <XCircle className="w-3.5 h-3.5 mt-0.5" />
                  </span>
                  {w}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  )
}