import { isEmpty } from "./isEmpty"
import { formatPersianNumber } from "./fa-num"

type ConvertToLocaleParams = {
  amount: number
  currency_code: string
  minimumFractionDigits?: number
  maximumFractionDigits?: number
  locale?: string
}

export const convertToLocale = ({
  amount,
  currency_code,
  minimumFractionDigits,
  maximumFractionDigits,
  locale = "fa-IR",
}: ConvertToLocaleParams) => {
  if (!currency_code || isEmpty(currency_code)) {
    return formatPersianNumber(amount)
  }

  const code = currency_code.toLowerCase()

  // Convert IRR (Rial) to Toman
  const displayAmount = code === "irr" ? Math.round(amount / 10) : amount

  const formatted = formatPersianNumber(displayAmount)

  if (code === "irr" || code === "irt") {
    return `${formatted} تومان`
  }

  // For non-IRR currencies, use Intl formatting but with Persian digits via formatPersianNumber
  if (code !== "irr" && code !== "irt") {
    const intlFormatted = new Intl.NumberFormat(locale, {
      style: "currency",
      currency: currency_code,
      minimumFractionDigits: minimumFractionDigits ?? 0,
      maximumFractionDigits: maximumFractionDigits ?? 0,
    }).format(displayAmount)
    return intlFormatted
  }

  return `${formatted} ${currency_code?.toUpperCase() || ""}`
}

/**
 * Pure Persian toman digits formatter for the Product Card price path (Pattern A).
 * - Input: raw IRR (Rial) amount as delivered by the pricing utility.
 * - Performs the SINGLE IRR→toman conversion (÷10), returning formatted Persian
 *   digits WITHOUT any currency unit.
 * - The Product Card component appends exactly one visible «تومان» per price,
 *   so there is a single currency owner and no «تومان تومان».
 * `convertToLocale` keeps its combined string contract for cart/checkout/order/
 * PDP callers (unchanged).
 */
export const formatTomanAmount = (irrAmount: number): string =>
  formatPersianNumber(Math.round((irrAmount ?? 0) / 10))
