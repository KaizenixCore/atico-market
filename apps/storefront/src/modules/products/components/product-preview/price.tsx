import { clx } from "@modules/common/components/ui"
import { VariantPrice } from "types/global"

export default function PreviewPrice({ price }: { price: VariantPrice }) {
  if (!price) return null

  return (
    <div className="flex flex-col items-end gap-0.5" dir="rtl">
      {price.price_type === "sale" && (
        <span
          className="text-xs text-slate-400 line-through"
          data-testid="original-price"
        >
          {price.original_price}
        </span>
      )}
      <span
        className={clx("text-sm font-black", {
          "text-rose-500": price.price_type === "sale",
          "text-slate-900": price.price_type !== "sale",
        })}
        data-testid="price"
      >
        {price.calculated_price}
      </span>
    </div>
  )
}
