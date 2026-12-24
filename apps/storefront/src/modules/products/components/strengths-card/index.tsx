"use client"

import { ThumbsUp } from "lucide-react"

const strengths = [
  "پخت هم‌زمان دو غذا با فناوری DualZone",
  "ظرفیت بزرگ ۹.۵ لیتری مناسب خانواده",
  "توان بالا و سرعت پخت سریع",
  "قطعات قابل شست‌وشو در ماشین ظرفشویی",
]

export const StrengthsCard = () => (
  <div className="rounded-xl border border-slate-200 bg-emerald-50/30 p-3 shadow-sm" dir="rtl">
    <div className="mb-2 flex items-center gap-1.5">
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-50 text-emerald-500">
        <ThumbsUp className="h-3.5 w-3.5" />
      </span>
      <h3 className="text-sm font-bold text-slate-800">نقاط قوت</h3>
    </div>
    <ul className="space-y-1.5">
      {strengths.map((item, i) => (
        <li key={i} className="flex items-start gap-2">
          <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-[10px] text-emerald-500">
            ✓
          </span>
          <span className="text-xs leading-relaxed text-slate-600">{item}</span>
        </li>
      ))}
    </ul>
  </div>
)