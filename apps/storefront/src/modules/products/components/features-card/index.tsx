"use client"

import { Settings } from "lucide-react"
import { HttpTypes } from "@medusajs/types"

type FeaturesCardProps = {
  product?: HttpTypes.StoreProduct
  className?: string
}

/** G41 — parse key_features (backward compatible: plain strings still work).
 *  Single source shared by the body and the hasFeatures mirror. */
function parseKeyFeatures(
  product?: HttpTypes.StoreProduct
): { label: string; value: string }[] {
  const metadata = product?.metadata as Record<string, unknown> | undefined
  const keyFeatures = metadata?.key_features
  if (!Array.isArray(keyFeatures)) return []
  return keyFeatures
    .map((f: unknown) => {
      // Backward compatibility: if it's a plain string, convert to {label, value}
      if (typeof f === "string") {
        return { label: "", value: f }
      }
      if (typeof f === "object" && f !== null) {
        const obj = f as Record<string, unknown>
        return {
          label: typeof obj.label === "string" ? obj.label : "",
          value: typeof obj.value === "string" ? obj.value : "",
        }
      }
      return { label: "", value: "" }
    })
    // G61-S4c-B2e-8j — a row with a filled name stays visible even when the
    // value is empty (the full form keeps the row too, so dropping it here
    // would desync the two).
    .filter((f) => f.label.trim().length > 0 || f.value.trim().length > 0)
}

/** G41 — true when the product has at least one key feature. */
export function hasFeatures(product?: HttpTypes.StoreProduct): boolean {
  return parseKeyFeatures(product).length > 0
}

/** G41 — FRAMELESS body (header + the existing grid-cols-2 grid). Imported and
 *  reused by ProductInsightsCard — never copied. */
export const FeaturesBody = ({ product }: FeaturesCardProps) => {
  const features = parseKeyFeatures(product)

  return (
    <>
      <div className="mb-2.5 flex items-center gap-1.5">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-orange-50 text-orange-500">
          <Settings className="h-3.5 w-3.5" />
        </span>
        <h3 className="text-sm font-bold text-slate-800">ویژگی‌های اصلی</h3>
      </div>
      {features.length > 0 ? (
        <div className="grid grid-cols-2 gap-2">
          {features.map((feat, idx) => (
            <div
              key={idx}
              className="flex items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-2"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-orange-50 text-orange-500">
                <Settings className="h-3.5 w-3.5" />
              </span>
              <div className="flex flex-col">
                {feat.label && (
                  <span className="text-[11px] leading-tight text-slate-400">{feat.label}</span>
                )}
                <span className="mt-0.5 text-sm font-bold leading-tight text-slate-800">
                  {feat.value}
                </span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-slate-400 text-center py-4">
          هنوز ویژگی‌ای ثبت نشده
        </p>
      )}
    </>
  )
}

/** G41 — the standalone framed card. Inputs/behaviour unchanged for other
 *  callers; only its body moved to the shared FeaturesBody above. */
export const FeaturesCard = ({ product, className }: FeaturesCardProps) => (
  <div
    className={[
      "rounded-xl border border-slate-200 bg-white p-3 shadow-sm",
      className ?? "",
    ].join(" ")}
    dir="rtl"
  >
    <FeaturesBody product={product} />
  </div>
)