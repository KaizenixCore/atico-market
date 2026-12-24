import { HttpTypes } from "@medusajs/types"
import ProductCardBody from "./product-card-body"

/**
 * سرور wrapper — برای استفاده‌های سرور-رندر (هوم/دسته/جستجو/PDP).
 * دیتا آماده/واکشی می‌کند و به ProductCardBody (sync) پاس می‌دهد.
 * خودش async است، پس فقط از Server Components بالا‌دستی صدا زده می‌شود.
 */
export default async function ProductPreview({
  product,
  isFeatured,
  region,
}: {
  product: HttpTypes.StoreProduct
  isFeatured?: boolean
  region: HttpTypes.StoreRegion
}) {
  return <ProductCardBody product={product} isFeatured={isFeatured} />
}