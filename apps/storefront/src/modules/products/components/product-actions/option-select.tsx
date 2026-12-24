import { HttpTypes } from "@medusajs/types"
import React from "react"

type OptionSelectProps = {
  option: HttpTypes.StoreProductOption
  current: string | undefined
  updateOption: (title: string, value: string) => void
  title: string
  disabled: boolean
  "data-testid"?: string
}

const OPTION_TITLE_MAP: Record<string, string> = {
  Size: "سایز",
  size: "سایز",
  SIZE: "سایز",
  Color: "رنگ",
  color: "رنگ",
  COLOR: "رنگ",
  Material: "جنس",
  material: "جنس",
  Style: "مدل",
  style: "مدل",
}

const VALUE_MAP: Record<string, string> = {
  S: "S",
  M: "M",
  L: "L",
  XL: "XL",
  XS: "XS",
  XXL: "XXL",
  Black: "مشکی",
  White: "سفید",
  Red: "قرمز",
  Blue: "آبی",
  Green: "سبز",
  Brown: "قهوه‌ای",
}

/** Known color values for swatch display */
const COLOR_SWATCH_MAP: Record<string, string> = {
  مشکی: "#1a1a1a",
  سیاه: "#000000",
  سفید: "#ffffff",
  قرمز: "#dc2626",
  آبی: "#2563eb",
  سبز: "#16a34a",
  قهوه‌ای: "#92400e",
  زرد: "#eab308",
  نارنجی: "#ea580c",
  بنفش: "#7c3aed",
  صورتی: "#ec4899",
  طوسی: "#6b7280",
  کرم: "#fef3c7",
  نقره‌ای: "#d1d5db",
  طلایی: "#ca8a04",
  Black: "#1a1a1a",
  White: "#ffffff",
  Red: "#dc2626",
  Blue: "#2563eb",
  Green: "#16a34a",
  Brown: "#92400e",
  Yellow: "#eab308",
  Orange: "#ea580c",
  Purple: "#7c3aed",
  Pink: "#ec4899",
  Grey: "#6b7280",
  Gray: "#6b7280",
  Silver: "#d1d5db",
  Gold: "#ca8a04",
  Cream: "#fef3c7",
  Beige: "#f5f5dc",
  Navy: "#1e3a5f",
  Maroon: "#800000",
  Teal: "#0d9488",
}

const isColorOption = (title: string): boolean => {
  const lower = title.toLowerCase()
  return (
    lower.includes("color") ||
    lower.includes("رنگ") ||
    lower === "colour"
  )
}

const OptionSelect: React.FC<OptionSelectProps> = ({
  option,
  current,
  updateOption,
  title,
  "data-testid": dataTestId,
  disabled,
}) => {
  const filteredOptions = (option.values ?? []).map((v) => v.value)
  const faTitle = OPTION_TITLE_MAP[title] || title
  const isColor = isColorOption(title)

  const optionsCount = filteredOptions.length
  const showCombobox = !isColor && optionsCount > 3

  return (
    <div className="space-y-1.5" dir="rtl">
      <div className="flex items-center">
        <span className="text-xs font-black text-slate-700">
          انتخاب {faTitle}
        </span>
      </div>

      {showCombobox ? (
        <select
          value={current || ""}
          onChange={(e) => updateOption(option.id, e.target.value)}
          disabled={disabled}
          className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-bold text-slate-700 focus:border-[#f47b20] focus:outline-none focus:ring-1 focus:ring-[#f47b20]/20 disabled:cursor-not-allowed disabled:opacity-40"
          dir="rtl"
          data-testid={dataTestId}
        >
          <option value="" disabled>
            انتخاب کنید
          </option>
          {filteredOptions.map((v) => {
            const isDisabled = false // OptionSelect doesn't receive per-option stock info
            return (
              <option key={v} value={v} disabled={isDisabled}>
                {VALUE_MAP[v] || v}
              </option>
            )
          })}
        </select>
      ) : (
        <div
          className={[
            "flex flex-wrap",
            isColor ? "gap-2" : "gap-1.5",
          ].join(" ")}
          data-testid={dataTestId}
        >
          {filteredOptions.map((v) => {
            const active = v === current
            const hex = COLOR_SWATCH_MAP[v]

            if (isColor) {
              return (
                <button
                  type="button"
                  onClick={() => updateOption(option.id, v)}
                  key={v}
                  disabled={disabled}
                  className={[
                    "relative h-9 w-9 rounded-full border-2 transition-all duration-150",
                    active
                      ? "border-orange-500 scale-110 shadow-md shadow-orange-500/30"
                      : "border-slate-200 hover:border-orange-300 hover:scale-105",
                    disabled
                      ? "cursor-not-allowed opacity-40 grayscale"
                      : "cursor-pointer",
                  ].join(" ")}
                  data-testid="option-button"
                  title={VALUE_MAP[v] || v}
                  aria-label={VALUE_MAP[v] || v}
                >
                  <span
                    className={[
                      "block h-full w-full rounded-full",
                      hex ? "" : "border border-slate-100",
                    ].join(" ")}
                    style={
                      hex
                        ? {
                            backgroundColor: hex,
                            border:
                              v.toLowerCase() === "white" || v.toLowerCase() === "سفید"
                                ? "1px solid #e5e7eb"
                                : undefined,
                          }
                        : undefined
                    }
                  />
                  {active && (
                    <span className="absolute inset-0 flex items-center justify-center text-[11px] font-black text-white drop-shadow-md">
                      ✓
                    </span>
                  )}
                </button>
              )
            }

            return (
              <button
                type="button"
                onClick={() => updateOption(option.id, v)}
                key={v}
                disabled={disabled}
                className={[
                  "h-8 min-w-[2rem] rounded-xl border-2 px-2.5 text-xs font-black transition-all",
                  active
                    ? "border-orange-500 bg-orange-500 text-white shadow-sm shadow-orange-500/25 scale-105"
                    : "border-slate-200 bg-white text-slate-700 hover:border-orange-300 hover:bg-orange-50 hover:text-orange-600",
                  disabled ? "cursor-not-allowed opacity-40 grayscale" : "",
                ].join(" ")}
                data-testid="option-button"
              >
                {VALUE_MAP[v] || v}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default OptionSelect
