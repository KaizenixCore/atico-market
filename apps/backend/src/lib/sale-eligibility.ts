/**
 * Sale configured/effective eligibility semantics (C5.1).
 *
 * Single source of truth for the flags that let Admin and Storefront tell the
 * following concepts apart:
 *
 *   - configured  — Admin intentionally set up an active/scheduled sale
 *   - effective   — the Storefront may currently apply the sale
 *                   (active status AND inside the date window)
 *   - scheduled   — configured for the future (starts_at is in the future)
 *   - expired     — configured but the end date has already passed
 *
 * The date rules intentionally mirror `getProductSaleInfo` in
 * `price-sale-info.ts`, which applies the identical window check in SQL
 * against the Storefront price source — so Admin and Storefront can never
 * disagree about date eligibility.
 *
 * Missing start/end dates are treated as open-ended, exactly like the SQL:
 *
 *   starts_at IS NULL OR starts_at <= now()
 *   ends_at   IS NULL OR ends_at   >= now()
 */
export interface SaleEligibilityInput {
  status?: string | null
  starts_at?: string | Date | null
  ends_at?: string | Date | null
  now?: Date
}

export interface SaleEligibility {
  configured: boolean
  effective: boolean
  scheduled: boolean
  expired: boolean
}

export function computeSaleEligibility(
  input: SaleEligibilityInput
): SaleEligibility {
  const configured = input.status === "active"
  if (!configured) {
    return { configured: false, effective: false, scheduled: false, expired: false }
  }

  const nowMs = (input.now ?? new Date()).getTime()
  const startsMs = parseDateMs(input.starts_at)
  const endsMs = parseDateMs(input.ends_at)

  const started = startsMs === null || startsMs <= nowMs
  const notEnded = endsMs === null || endsMs >= nowMs

  return {
    configured: true,
    effective: started && notEnded,
    scheduled: startsMs !== null && startsMs > nowMs,
    expired: endsMs !== null && endsMs < nowMs,
  }
}

function parseDateMs(value: string | Date | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null
  const ms =
    value instanceof Date ? value.getTime() : Date.parse(value as string)
  return Number.isFinite(ms) ? ms : null
}
