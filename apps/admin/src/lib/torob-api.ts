// ─── Torob Module — API Client ───────────────────────────────────────────
import { adminApiFetch } from './medusa-client';

export type TorobPriceUnit = 'rial' | 'toman';

/**
 * معادل TorobConfig در بک‌اند (apps/backend/src/lib/torob/config.ts).
 * مقادیر از GET /admin/torob/settings می‌آیند و همیشه normalize شده‌اند.
 */
export interface TorobConfig {
  price_unit: TorobPriceUnit;
  api_hostname: string;
  storefront_url: string;
  product_path_prefix: string;
  seller_name: string | null;
  seller_city: string | null;
}

export interface TorobSettingsResponse {
  config: TorobConfig;
}

/**
 * معادل TorobProduct در بک‌اند (apps/backend/src/lib/torob/feed.ts) —
 * خروجی Product API v3 ترب. current_price همیشه integer تومان است.
 */
export interface TorobProduct {
  page_unique: string;
  page_url: string;
  title: string;
  subtitle?: string;
  product_group_id?: string;
  current_price: number;
  old_price?: number;
  availability: boolean;
  category_name?: string;
  image_links: string[];
  short_desc?: string;
  spec: Record<string, string | number>;
  guarantee?: string;
  date_added: string;
  date_updated?: string;
  seller_name?: string;
  seller_city?: string;
}

export type TorobWarningType = 'no_image' | 'no_price' | 'out_of_stock';

export interface TorobWarning {
  type: TorobWarningType;
  page_unique: string;
}

/**
 * پاسخ GET /admin/torob/preview — همان خروجی API + warnings.
 */
export interface TorobPreviewResponse {
  api_version: string;
  current_page: number;
  total: number | null;
  max_pages: number | null;
  next_cursor: string | null;
  products: TorobProduct[];
  warnings: TorobWarning[];
}

/** کلاینت متمرکز اکشن‌های ماژول ترب */
export const torobApi = {
  // ── تنظیمات ──
  getSettings() {
    return adminApiFetch<TorobSettingsResponse>('/admin/torob/settings');
  },
  saveSettings(patch: Partial<TorobConfig>) {
    return adminApiFetch<TorobSettingsResponse>('/admin/torob/settings', {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
  },

  // ── پیش‌نمایش فید ─ـ
  preview(limit = 5) {
    return adminApiFetch<TorobPreviewResponse>('/admin/torob/preview', {
      params: { limit },
    });
  },
};
