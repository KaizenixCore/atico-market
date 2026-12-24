import { listProducts } from "@lib/data/products"
import { getProductPrice } from "@lib/util/get-product-price"
import { HttpTypes } from "@medusajs/types"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import Thumbnail from "../thumbnail"
import {
  USE_REFERENCE_FIXTURE,
  REFERENCE_PRODUCT,
} from "@modules/products/data/pdp-reference-fixture"
import { toPersianDigits } from "@lib/util/fa-num"

type RelatedProductsProps = {
  product: HttpTypes.StoreProduct
  countryCode: string
}

/** ── Reference related (fixture) ── */
function ReferenceRelatedProducts() {
  const data = REFERENCE_PRODUCT
  const products = data.related

  if (!products.length) return null

  return (
    <div dir="rtl">
      <div className="mb-5">
        <p className="text-xs font-black text-orange-500">
          محصولات پیشنهادی
        </p>
        <h2 className="mt-1 text-xl font-black text-slate-950 md:text-2xl">
          شاید این محصولات را هم بپسندید
        </h2>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
        {products.slice(0, 10).map((p) => {
          const hasDiscount = !!(
            p.originalPrice &&
            p.discountPercent &&
            p.originalPrice > p.price
          )

          return (
            <LocalizedClientLink
              key={p.id}
              href="#"
              className="group overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-[0_10px_30px_rgba(15,23,42,.05)] transition hover:-translate-y-1 hover:shadow-[0_18px_45px_rgba(15,23,42,.10)]"
            >
              <div className="relative aspect-square overflow-hidden bg-slate-50">
                <img
                  src={p.image}
                  alt={p.title}
                  className="h-full w-full object-contain p-3"
                  loading="lazy"
                />

                {hasDiscount && p.discountPercent && (
                  <span className="absolute right-2 top-2 rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-black text-white">
                    {toPersianDigits(p.discountPercent)}٪
                  </span>
                )}

                <div className="absolute inset-x-0 bottom-0 translate-y-full bg-gradient-to-t from-slate-900/90 to-transparent p-3 transition group-hover:translate-y-0">
                  <p className="text-center text-xs font-black text-white">
                    مشاهده محصول
                  </p>
                </div>
              </div>

              <div className="p-3">
                <h3 className="line-clamp-2 min-h-[38px] text-xs font-black leading-5 text-slate-800 transition group-hover:text-orange-600">
                  {p.title}
                </h3>

                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="line-clamp-1 text-xs font-black text-slate-950">
                    {toPersianDigits(p.price.toLocaleString("en-US"))} تومان
                  </span>

                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-orange-50 text-xs text-orange-500 transition group-hover:bg-orange-500 group-hover:text-white">
                    ←
                  </span>
                </div>
              </div>
            </LocalizedClientLink>
          )
        })}
      </div>
    </div>
  )
}

/** ── Real data version (unchanged) ── */
async function RealRelatedProducts({
  product,
  countryCode,
}: RelatedProductsProps) {
  const queryParams: any = {
    limit: 5,
  }

  if (product.collection_id) {
    queryParams.collection_id = [product.collection_id]
  }

  if (product.categories?.length) {
    queryParams.category_id = product.categories.map((c) => c.id)
  }

  const products = await listProducts({
    countryCode,
    queryParams,
  }).then(({ response }) => {
    return response.products.filter((p) => p.id !== product.id)
  })

  if (!products.length) {
    return null
  }

  return (
    <div dir="rtl">
      <div className="mb-5">
        <p className="text-xs font-black text-orange-500">
          محصولات پیشنهادی
        </p>
        <h2 className="mt-1 text-xl font-black text-slate-950 md:text-2xl">
          شاید این محصولات را هم بپسندید
        </h2>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
        {products.slice(0, 5).map((p) => {
          const { cheapestPrice } = getProductPrice({ product: p })

          return (
            <LocalizedClientLink
              key={p.id}
              href={`/products/${p.handle}`}
              className="group overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-[0_10px_30px_rgba(15,23,42,.05)] transition hover:-translate-y-1 hover:shadow-[0_18px_45px_rgba(15,23,42,.10)]"
            >
              <div className="relative aspect-square overflow-hidden bg-slate-50">
                <Thumbnail
                  thumbnail={p.thumbnail}
                  images={p.images}
                  size="full"
                />

                <span className="absolute right-2 top-2 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-black text-white">
                  پیشنهاد
                </span>

                <div className="absolute inset-x-0 bottom-0 translate-y-full bg-gradient-to-t from-slate-900/90 to-transparent p-3 transition group-hover:translate-y-0">
                  <p className="text-center text-xs font-black text-white">
                    مشاهده محصول
                  </p>
                </div>
              </div>

              <div className="p-3">
                <h3 className="line-clamp-2 min-h-[38px] text-xs font-black leading-5 text-slate-800 transition group-hover:text-orange-600">
                  {p.title}
                </h3>

                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="line-clamp-1 text-xs font-black text-slate-950">
                    {cheapestPrice?.calculated_price || "قیمت در صفحه محصول"}
                  </span>

                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-orange-50 text-xs text-orange-500 transition group-hover:bg-orange-500 group-hover:text-white">
                    ←
                  </span>
                </div>
              </div>
            </LocalizedClientLink>
          )
        })}
      </div>
    </div>
  )
}

export default async function RelatedProducts(
  props: RelatedProductsProps
) {
  if (USE_REFERENCE_FIXTURE) return <ReferenceRelatedProducts />
  return <RealRelatedProducts product={props.product} countryCode={props.countryCode} />
}
