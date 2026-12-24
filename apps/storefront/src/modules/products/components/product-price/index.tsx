import { getProductPrice } from "@lib/util/get-product-price"
import { HttpTypes } from "@medusajs/types"

export default function ProductPrice({
  product,
  variant,
}: {
  product: HttpTypes.StoreProduct
  variant?: HttpTypes.StoreProductVariant
}) {
  const { cheapestPrice, variantPrice } = getProductPrice({
    product,
    variantId: variant?.id,
  })

  const selectedPrice = variant ? variantPrice : cheapestPrice

  if (!selectedPrice) {
    return (
      <div className="rounded-xl border border-amber-100 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-700">
        قیمت برای این گزینه ثبت نشده است
      </div>
    )
  }

  const isSale =
    selectedPrice.price_type === "sale" &&
    selectedPrice.original_price_number !== selectedPrice.calculated_price_number

  return (
    <div className="flex flex-col items-start gap-1" dir="rtl">
      <div className="flex flex-wrap items-center gap-2">
        {!variant && (
          <span className="text-[11px] font-bold text-slate-400">
            شروع قیمت از
          </span>
        )}

        <span
          className={[
            "text-lg font-black leading-none md:text-xl",
            isSale ? "text-rose-500" : "text-slate-950",
          ].join(" ")}
          data-testid="product-price"
          data-value={selectedPrice.calculated_price_number}
        >
          {selectedPrice.calculated_price}
        </span>
      </div>

      {isSale && (
        <div className="flex items-center gap-2">
          <span
            className="text-xs text-slate-400 line-through"
            data-testid="original-product-price"
            data-value={selectedPrice.original_price_number}
          >
            {selectedPrice.original_price}
          </span>

          <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-black text-rose-600">
            {selectedPrice.percentage_diff}٪ تخفیف
          </span>
        </div>
      )}
    </div>
  )
}
