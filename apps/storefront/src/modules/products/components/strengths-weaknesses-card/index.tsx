"use client"

import { CheckCircle2, XCircle } from "lucide-react"
import { HttpTypes } from "@medusajs/types"

type StrengthsWeaknessesCardProps = {
  product?: HttpTypes.StoreProduct
  className?: string
}

export default function StrengthsWeaknessesCard({
  product,
  className,
}: StrengthsWeaknessesCardProps) {
  return (
    <div
      className={[
        "flex flex-col gap-3 bg-white rounded-xl border border-slate-100 p-3 md:p-3.5 shadow-sm",
        className ?? "",
      ].join(" ")}
      dir="rtl"
    >
      <StrengthsWeaknessesBody product={product} />
    </div>
  )
}

/** G41 — raw pros/cons list from metadata: the SINGLE source shared by the
 *  body below and the template's hasSW mirror, so they can never disagree. */
function toList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    : []
}

/** G41 — true when the product has at least one strength or weakness. */
export function hasStrengthsWeaknesses(product?: HttpTypes.StoreProduct): boolean {
  const metadata = product?.metadata as Record<string, unknown> | undefined
  return toList(metadata?.pros).length > 0 || toList(metadata?.cons).length > 0
}

/** G41 — FRAMELESS body (two columns from md, w-px/h-px divider). Imported and
 *  reused by ProductInsightsCard — never copied. Height = its own content:
 *  no h-full, no flex-1 on the body itself. */
export const StrengthsWeaknessesBody = ({ product }: StrengthsWeaknessesCardProps) => {
  const metadata = product?.metadata as Record<string, unknown> | undefined
  const strengths = toList(metadata?.pros)
  const weaknesses = toList(metadata?.cons)

  return (
    <div className="flex flex-col gap-3 md:flex-row" dir="rtl">
      <div className="flex-1">
        <h3 className="flex items-center gap-1.5 text-sm font-bold text-emerald-600 mb-2">
          <CheckCircle2 className="w-4 h-4" />
          نقاط قوت
        </h3>
        {strengths.length > 0 ? (
          <ul className="flex flex-col gap-1.5">
            {strengths.map((s, i) => (
              <li key={i} className="flex items-start gap-1.5 text-xs text-slate-600">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                {s}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-slate-400">هنوز ثبت نشده</p>
        )}
      </div>
      {/* G59-C — hide the whole «نقاط ضعف» column (and its divider) when the
          product has no captured weaknesses; never render «هنوز ثبت نشده». */}
      {weaknesses.length > 0 && (
        <>
          <div className="h-px w-full bg-slate-100 md:h-auto md:w-px" />
          <div className="flex-1">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-rose-600 mb-2">
              <XCircle className="w-4 h-4" />
              نقاط ضعف
            </h3>
            <ul className="flex flex-col gap-1.5">
              {weaknesses.map((w, i) => (
                <li key={i} className="flex items-start gap-1.5 text-xs text-slate-600">
                  <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                  {w}
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  )
}