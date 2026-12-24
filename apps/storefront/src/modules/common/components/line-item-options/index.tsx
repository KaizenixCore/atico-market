import { HttpTypes } from "@medusajs/types"

type LineItemOptionsProps = {
  variant: HttpTypes.StoreProductVariant | undefined
  "data-testid"?: string
  "data-value"?: HttpTypes.StoreProductVariant
}

const OPTION_LABEL_MAP: Record<string, string> = {
  color: "رنگ",
  size: "سایز",
  material: "جنس",
  style: "سبک",
  length: "طول",
  width: "عرض",
  height: "ارتفاع",
  weight: "وزن",
  pattern: "طرح",
  model: "مدل",
  finish: "پوشش",
}

const getPersianLabel = (title: string): string => {
  const lower = title.toLowerCase().trim()
  return OPTION_LABEL_MAP[lower] || title
}

const LineItemOptions = ({
  variant,
  "data-testid": dataTestid,
  "data-value": dataValue,
}: LineItemOptionsProps) => {
  const options = variant?.options || []
  const productOptions = variant?.product?.options || []

  // Case 1: We have structured options array with values
  if (options.length > 0) {
    return (
      <div data-testid={dataTestid} data-value={dataValue} className="space-y-0.5">
        {options.map((opt, idx) => {
          // Find matching product option definition to get the title
          const productOpt = productOptions.find(
            (po: any) => po.id === opt.option_id
          )
          const label = productOpt?.title
            ? getPersianLabel(productOpt.title)
            : `گزینه ${idx + 1}`

          return (
            <span
              key={idx}
              className="block text-xs text-slate-500 leading-5"
            >
              {label}:{" "}
              <span className="font-medium text-slate-700">
                {opt.value || "—"}
              </span>
            </span>
          )
        })}
      </div>
    )
  }

  // Case 2: Fallback - just show variant title if available
  if (variant?.title) {
    return (
      <span
        data-testid={dataTestid}
        data-value={dataValue}
        className="block text-xs text-slate-500 leading-5"
      >
        {variant.title}
      </span>
    )
  }

  return null
}

export default LineItemOptions
