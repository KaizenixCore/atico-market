import type { ReactNode } from "react"
import type { HttpTypes } from "@medusajs/types"
import { toPersianDigits } from "./fa-num"
import { Flame } from "lucide-react"

/**
 * CM3-7 — AO discount-badge + stock-status logic lifted VERBATIM from
 * AmazingOffers.tsx (toOffer / toCard) into ONE shared helper, so New Arrivals
 * and Best Sellers apply the EXACT SAME calculations AO uses. No reinvention.
 *
 *  discountPercent : AO toOffer (AmazingOffers.tsx:36-41), from
 *      variants[0].calculated_price →
 *        calc < original ? Math.round(((original - calc) / original) * 100) : 0
 *  inStock / stockUnlimited / stockCount : AO toCard (AmazingOffers.tsx:190-202):
 *      0 variants → inStock=false, count null (line hidden);
 *      any variant manage_inventory===false → unlimited → «موجود» (no count);
 *      else realCount = Σ inventory_quantity → inStock = realCount > 0.
 */

export interface CardBadgeInfo {
  discountPercent: number
  inStock: boolean
  stockUnlimited: boolean
  stockCount: number | null
}

export function computeCardBadgeInfo(product: HttpTypes.StoreProduct): CardBadgeInfo {
  const v0 = product.variants?.[0]
  const calcNum = Number((v0?.calculated_price as any)?.calculated_amount || 0)
  const origNum = Number((v0?.calculated_price as any)?.original_amount || 0)
  const discountPercent =
    calcNum > 0 && origNum > 0 && calcNum < origNum
      ? Math.round(((origNum - calcNum) / origNum) * 100)
      : 0

  const variants = product.variants || []
  let realCount: number | null = null
  if (variants.length > 0) {
    const anyUnmanaged = variants.some((v) => v.manage_inventory === false)
    if (!anyUnmanaged) {
      realCount = variants.reduce((sum, v) => sum + Number(v.inventory_quantity || 0), 0)
    }
  }
  const stockUnlimited = variants.length > 0 && realCount === null
  const inStock = variants.length === 0 ? false : stockUnlimited ? true : (realCount ?? 0) > 0

  return { discountPercent, inStock, stockUnlimited, stockCount: realCount }
}

/** stockStatus slot — byte-identical markup/format to AO's product-offer-grid.tsx. */
export function renderStockStatus(info: CardBadgeInfo): ReactNode {
  if (!info.stockUnlimited && info.stockCount == null) return undefined
  return (
    <span
      className={`text-center text-xs font-medium mb-2 ${info.inStock ? "text-green-600" : "text-orange-500"}`}
    >
      {info.stockUnlimited
        ? "موجود"
        : info.inStock
          ? `موجود در انبار (${toPersianDigits(info.stockCount ?? 0)} عدد)`
          : "ناموجود"}
    </span>
  )
}

/** CM3-9 — generalized per-section promo pill (text parameterized). Markup byte-identical to AO's promoBadge. */
export function PromoBadge({ label }: { label: string }) {
  return (
    <div className="text-center mb-2">
      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#f47b20] bg-[#f47b20]/10 px-2 py-0.5 rounded-full">
        <Flame size={10} aria-hidden="true" />
        {label}
      </span>
    </div>
  )
}
