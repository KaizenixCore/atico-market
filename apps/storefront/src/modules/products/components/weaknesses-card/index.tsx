"use client"

import { ThumbsDown } from "lucide-react"

const weaknesses = [
  "اشغال فضای بیشتر روی پیشخوان",
  "وزن نسبتاً سنگین دستگاه",
]

export const WeaknessesCard = () => (
  <div className="rounded-xl border border-slate-200 bg-rose-50/30 p-3 shadow-sm" dir="rtl">
    <div className="mb-2 flex items-center gap-1.5">
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-rose-50 text-rose-500">
        <ThumbsDown className="h-3.5 w-3.5" />
      </span>
      <h3 className="text-sm font-bold text-slate-800">نقاط ضعف</h3>
    </div>
    <ul className="space-y-1.5">
      {weaknesses.map((item, i) => (
        <li key={i} className="flex items-start gap-2">
          <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-rose-50 text-[10px] text-rose-500">
            ✕
          </span>
          <span className="text-xs leading-relaxed text-slate-600">{item}</span>
        </li>
      ))}
    </ul>
  </div>
)