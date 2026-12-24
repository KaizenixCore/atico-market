import { getProductPrice } from "@lib/util/get-product-price"
import { formatTomanAmount } from "@lib/util/money"
import { HttpTypes } from "@medusajs/types"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import { resolveProductBadge } from "@lib/badge"
import { ProductRibbon } from "../../../../components/ProductRibbon"
import Thumbnail from "../thumbnail"
import WishlistButton from "./wishlist-button"
import ProductCardAddToCart from "./product-card-add-to-cart"

type ProductCardBodyProps = {
  product: HttpTypes.StoreProduct
  isFeatured?: boolean
}

/**
 * کارت محصول — presentational، sync، بدون هیچ async/await.
 * داده توسط والد (سرور یا کلاینت) واکشی/آماده شده و به‌صورت props می‌آید.
 * در ProductPreview (سرور) و ProductFilters (کلاینت) مشترک استفاده می‌شود.
 */
/**
 * مجموع موجودی از `variants[].inventory_quantity`.
 * اگر هیچ واریانتی موجودی را مدیریت نکند → null (نامحدود).
 */
function getAvailableQty(product: HttpTypes.StoreProduct): number | null {
  const variants = product.variants || []
  if (variants.length === 0) return null
  if (!variants.some((v) => v.manage_inventory)) return null

  let total = 0
  for (const v of variants) {
    total += Number(v.inventory_quantity || 0)
  }
  return total
}

export default function ProductCardBody({
  product,
  isFeatured,
}: ProductCardBodyProps) {
  const { cheapestPrice } = getProductPrice({ product })

  const isOnSale =
    cheapestPrice?.price_type === "sale" &&
    cheapestPrice?.original_price !== cheapestPrice?.calculated_price

  const badge = resolveProductBadge(product)
  const availableQty = getAvailableQty(product)

  return (
    <div
      className="group relative flex h-full flex-col overflow-hidden rounded-2xl bg-white shadow-[0_4px_16px_rgba(15,23,42,.06)] ring-1 ring-transparent transition-shadow duration-200 [@media(hover:hover)]:hover:shadow-[0_14px_30px_rgba(15,23,42,.12)] [@media(hover:hover)]:hover:ring-orange-200/70 motion-reduce:transition-none"
      data-testid="product-wrapper"
    >

        {/* Product badge (ribbon) — top-right, RTL, compact.
            This is the ONLY discount badge on the card. The previous top-left
            percentage-only badge was removed (C5) because the ribbon already
            shows the discount label ("N٪ تخفیف"); rendering both duplicated
            the discount indication on every discounted card. */}
        <ProductRibbon badge={badge} size="sm" />

        {/* Wishlist — Client Component جداگانه (فعلاً دکوراتیو، بدون state جعلی) */}
        <WishlistButton />

        {/* Image — لینک مستقل به صفحهٔ محصول (خارج از آن، CTA سبد است) */}
        <LocalizedClientLink
          href={`/products/${product.handle}`}
          aria-label={product.title}
          data-testid="product-image-link"
          className="relative block overflow-hidden rounded-lg bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary-500"
        >
          {/* Stable 4:5 media — compact, no layout shift, no gradient overlay.
              object-contain + internal padding (thumbnail size="card") keeps the
              full product silhouette visible with breathing room. */}
          <Thumbnail
            thumbnail={product.thumbnail}
            images={product.images}
            size="card"
            isFeatured={isFeatured}
            alt={product.title}
            className="transition-[transform,box-shadow] duration-200 ease-out [@media(hover:hover)]:group-hover:scale-[1.02] motion-reduce:transform-none"
          />
        </LocalizedClientLink>

        {/* Info — flex-1 تا کارت‌ها هم‌قد باشند. p-2 در موبایل تا CTA (min-w 104px)
            در سطر خودش جا شود و کلیپ نشود؛ p-3 از xsmall به بالا. */}
        <div className="flex flex-1 flex-col p-2 xsmall:p-3" dir="rtl">
          {/* عنوان — لینک مستقل به صفحهٔ محصول */}
          <LocalizedClientLink
            href={`/products/${product.handle}`}
            className="block focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500"
          >
            <h3
              className="line-clamp-2 min-h-[2.6rem] text-sm font-bold leading-[1.6] text-slate-800 transition-colors [@media(hover:hover)]:group-hover:text-orange-600"
              data-testid="product-title"
              title={product.title}
            >
              {product.title}
            </h3>
          </LocalizedClientLink>

          {/* وضعیت موجودی */}
          {availableQty === 0 && (
            <p className="mt-2 text-[11px] font-bold text-rose-600">ناموجود</p>
          )}
          {availableQty !== null && availableQty > 0 && availableQty <= 5 && (
            <p className="mt-2 text-[11px] font-bold text-amber-600">
              تنها {availableQty.toLocaleString("fa-IR")} عدد باقی مانده
            </p>
          )}

          {/* قیمت — نارنجی پرکنتراست + یک «تومان» واحد برای هر قیمت (مالکیت یکتا، بدون «تومان تومان») */}
          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2">
            {cheapestPrice ? (
              <div className="flex flex-col">
                {isOnSale && (
                  <span className="text-[11px] text-slate-400 line-through">
                    {formatTomanAmount(cheapestPrice.original_price_number ?? 0)} تومان
                  </span>
                )}
                <div className="flex items-baseline gap-1">
                  <span
                    className={isOnSale ? "text-base font-black text-rose-500" : "text-base font-black text-orange-600"}
                    data-testid="price"
                  >
                    {formatTomanAmount(cheapestPrice.calculated_price_number ?? 0)}
                  </span>
                  <span className="text-[10px] font-medium text-slate-400">تومان</span>
                </div>
              </div>
            ) : (
              <span className="text-sm font-bold text-slate-400">
                قیمت در صفحه محصول
              </span>
            )}

            {/* CTA سبد — کامپوننت client خودکفا؛ خارج از هر آنکر؛ چند-واریانت → «انتخاب گزینه‌ها» */}
            <ProductCardAddToCart product={product} />
          </div>
        </div>
      </div>
  )
}