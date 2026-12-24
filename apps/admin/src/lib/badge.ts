/**
 * Product Badge System — Phase A
 *
 * Single source of truth for the product badge (ribbon) logic.
 *
 * Phase A scope: only the FORM-based auto badge (sale / new).
 * The variant-based auto badge (for the products table / storefront) is
 * intentionally NOT implemented here — it belongs to Phase B.
 */

export type BadgeKey = 'new' | 'sale' | 'bestseller' | 'trending' | 'custom';

export interface ProductBadgeManual {
  key: BadgeKey;
  label: string;
  color: string; // hex, e.g. "#ef4444"
}

export interface ProductBadge {
  mode: 'auto' | 'manual' | 'none';
  manual?: ProductBadgeManual;
}

export interface AutoBadgeResult {
  key: 'sale' | 'new';
  label: string;
  color: string;
  /** Optional contextual hint rendered next to the live preview (e.g. «هنوز ذخیره نشده»). */
  note?: string;
}

/** Real sale info returned by GET /admin/products/:id/sale-price (live price lists). */
export interface RealSaleInfo {
  is_on_sale: boolean;
  max_discount_percent: number;
  variants: {
    variant_id: string;
    base_amount: number | null;
    sale_amount: number | null;
    price_list_type: string;
    discount_percent: number;
  }[];
}

/** Optional real-pricing context for the auto badge (live price lists, not form fields). */
export interface ComputeAutoBadgeOptions {
  realSale?: RealSaleInfo | null;
  realSaleLoading?: boolean;
}

/**
 * Input shape for the FORM-based auto badge computation.
 * Phase A only — derived from the product form fields, not from variants.
 * The variant-based version will be added in Phase B.
 */
export interface ComputeAutoBadgeInput {
  sale_enabled?: boolean;
  sale_price_toman?: number;
  price_toman?: number;
  created_at?: string;
}

/** Default colors for each badge key (used by the manual UI presets). */
export const BADGE_PRESET_COLORS: Record<BadgeKey, string> = {
  new: '#22c55e',
  sale: '#ef4444',
  bestseller: '#f59e0b',
  trending: '#8b5cf6',
  custom: '#6366f1',
};

/** Default labels for each badge key (used by the manual UI presets). */
export const BADGE_PRESET_LABELS: Record<BadgeKey, string> = {
  new: 'جدید',
  sale: 'تخفیف ویژه',
  bestseller: 'پرفروش',
  trending: 'در حال رشد',
  custom: '',
};

/** Number of days a product is considered "new". */
const NEW_PRODUCT_DAYS = 14;

/**
 * Compute the auto badge for a product based on FORM values (Phase A).
 *
 * Priority (top → bottom), only ONE badge is returned:
 *   1. Sale: if sale is enabled and sale_price < price → { key: "sale", ... }
 *   2. New:  if created_at is within the last 14 days → { key: "new", ... }
 *   3. Otherwise → null (no badge shown)
 *
 * NOTE: The variant-based version (for the products table / storefront) is
 * intentionally NOT implemented here — it belongs to Phase B.
 */
export function computeAutoBadge(
  input: ComputeAutoBadgeInput,
  options?: ComputeAutoBadgeOptions
): AutoBadgeResult | null {
  // 1. Real sale (highest priority) — from live sale price lists
  const realSale = options?.realSale;
  if (realSale && realSale.is_on_sale && realSale.max_discount_percent > 0) {
    return { key: 'sale', label: `٪${realSale.max_discount_percent} تخفیف`, color: '#ef4444' };
  }

  // 2. Form-based sale (not yet persisted as a price list)
  const saleEnabled = input.sale_enabled === true;
  const price = Number(input.price_toman || 0);
  const salePrice = Number(input.sale_price_toman || 0);
  if (saleEnabled && price > 0 && salePrice > 0 && salePrice < price) {
    const percent = Math.round((1 - salePrice / price) * 100);
    return { key: 'sale', label: `٪${percent} تخفیف`, color: '#ef4444', note: 'هنوز ذخیره نشده' };
  }

  // 3. New — within the last 14 days
  if (input.created_at) {
    const created = new Date(input.created_at);
    if (!Number.isNaN(created.getTime())) {
      const now = new Date();
      const diffMs = now.getTime() - created.getTime();
      const diffDays = diffMs / (1000 * 60 * 60 * 24);
      if (diffDays >= 0 && diffDays <= NEW_PRODUCT_DAYS) {
        return { key: 'new', label: 'جدید', color: '#22c55e' };
      }
    }
  }

  // 4. No badge
  return null;
}