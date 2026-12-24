// ─── Medusa v2 Type Definitions ──────────────────────────────────────────────

export interface MedusaProduct {
  id: string;
  title: string;
  subtitle?: string;
  description?: string;
  handle: string;
  status: 'draft' | 'published' | 'proposed' | 'rejected';
  thumbnail?: string;
  images?: MedusaProductImage[];
  variants?: MedusaVariant[];
  options?: MedusaProductOption[];
  tags?: MedusaTag[];
  categories?: MedusaCategoryShort[];
  collection_id?: string;
  collection?: MedusaCollectionShort;
  type?: MedusaProductType;
  created_at: string;
  updated_at: string;
  metadata?: Record<string, unknown>;
}

export interface MedusaProductImage {
  id: string;
  url: string;
  rank?: number;
  created_at?: string;
  updated_at?: string;
}

export interface MedusaVariant {
  id: string;
  title: string;
  sku?: string;
  barcode?: string;
  ean?: string;
  upc?: string;

  /**
   * در Medusa v2 ممکن است این فیلد همیشه مقدار واقعی نداشته باشد.
   * برای همین optional گذاشتیم که خطای TypeScript ندهد.
   */
  inventory_quantity?: number;

  /**
   * اگر false باشد یعنی مدیریت موجودی خاموش است
   * و ما در پنل فارسی آن را "نامحدود" نمایش می‌دهیم.
   */
  manage_inventory?: boolean;

  /**
   * اگر true باشد یعنی با موجودی صفر هم امکان سفارش/پیش‌سفارش هست.
   */
  allow_backorder?: boolean;

  prices?: MedusaPrice[];
  options?: MedusaVariantOption[];

  /**
   * در Medusa v2 موجودی از طریق inventory_items → inventory → location_levels
   * خوانده می‌شود (نه inventory_quantity که همیشه undefined است).
   */
  inventory_items?: Array<{
    inventory?: {
      location_levels?: Array<{
        stocked_quantity?: number;
        reserved_quantity?: number;
      }>;
    };
  }>;

  created_at?: string;
  updated_at?: string;
  metadata?: Record<string, unknown>;
}

export interface MedusaVariantOption {
  id: string;
  value: string;
  option_id: string;
  variant_id?: string;
  option?: {
    id: string;
    title: string;
  };
  created_at?: string;
  updated_at?: string;
}

export interface MedusaPrice {
  id?: string;
  amount: number;
  currency_code: string;

  /**
   * در بعضی پاسخ‌های مدوسا ممکن است region_id یا price_set_id هم وجود داشته باشد.
   */
  region_id?: string;
  price_set_id?: string;
  min_quantity?: number | null;
  max_quantity?: number | null;
  created_at?: string;
  updated_at?: string;
}

export interface MedusaProductOption {
  id: string;
  title: string;
  product_id?: string;
  values?: {
    id: string;
    value: string;
  }[];
  created_at?: string;
  updated_at?: string;
}

export interface MedusaTag {
  id: string;
  value: string;
  created_at?: string;
  updated_at?: string;
}

export interface MedusaCategoryShort {
  id: string;
  name: string;
  handle: string;
}

export interface MedusaCollectionShort {
  id: string;
  title: string;
  handle: string;
}

export interface MedusaProductType {
  id: string;
  value: string;
}

export interface MedusaOrder {
  id: string;
  display_id: number;
  status: string;
  payment_status:
  | 'awaiting'
  | 'captured'
  | 'partially_refunded'
  | 'refunded'
  | 'canceled'
  | 'not_paid';
  fulfillment_status:
  | 'not_fulfilled'
  | 'partially_fulfilled'
  | 'fulfilled'
  | 'partially_shipped'
  | 'shipped'
  | 'partially_returned'
  | 'returned'
  | 'canceled'
  | 'requires_action';
  customer: MedusaCustomer;
  customer_id: string;
  email: string;
  currency_code: string;
  total: number;
  subtotal: number;
  tax_total: number;
  shipping_total: number;
  discount_total: number;
  items?: MedusaLineItem[];
  created_at: string;
  updated_at: string;
}

export interface MedusaLineItem {
  id: string;
  title: string;
  quantity: number;
  unit_price: number;
  total: number;
  thumbnail?: string;
}

export interface MedusaCustomer {
  id: string;
  first_name?: string;
  last_name?: string;
  email: string;
  phone?: string;
  has_account: boolean;
  orders_count?: number;
  created_at: string;
  updated_at: string;
}

export interface MedusaRegion {
  id: string;
  name: string;
  currency_code: string;
  tax_rate: number;
  countries?: {
    id: string;
    name: string;
    iso_2: string;
  }[];
  created_at: string;
  updated_at: string;
}

export interface MedusaCategory {
  id: string;
  name: string;
  handle: string;
  description?: string;
  is_active: boolean;
  is_internal: boolean;
  parent_category_id?: string;
  parent_category?: MedusaCategory;
  category_children?: MedusaCategory[];
  /** تعداد محصولات متصل به خودِ این دسته (فیلد مجازی از API) */
  products_count?: number;
  rank: number;
  created_at: string;
  updated_at: string;
}

export interface MedusaCollection {
  id: string;
  title: string;
  handle: string;
  created_at: string;
  updated_at: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  count: number;
  offset: number;
  limit: number;
}

export interface ApiError {
  message: string;
  code?: string;
  status?: number;
}

// ─── Product Metadata Types ───────────────────────────────────────────────────

export type ProductSpecification = {
  label: string
  value: string
}

export type ProductSpecificationGroup = {
  group: string
  specs: ProductSpecification[]
}

export type ProductFaqItem = {
  question: string
  answer: string
}

export type AticoProductMetadata = {
  english_title?: string
  brand?: string
  model?: string
  product_type?: string
  key_features?: string[]
  specifications?: ProductSpecificationGroup[]
  warranty_text?: string
  pros?: string[]
  cons?: string[]
  faq?: ProductFaqItem[]
  authenticity_guarantee?: boolean
  meta_title?: string
  meta_description?: string
}

// ─── Dashboard Stats ──────────────────────────────────────────────────────────

export interface DashboardStats {
  totalRevenue: number;
  totalOrders: number;
  totalCustomers: number;
  totalProducts: number;
  revenueChange: number;
  ordersChange: number;
  customersChange: number;
  productsChange: number;
}

export interface RevenueDataPoint {
  month: string;
  revenue: number;
  orders: number;
}

// ─── Form Types ───────────────────────────────────────────────────────────────

/** نوع محصول: ساده (یک واریانت) یا متغیر (چند واریانت) */
export type ProductType = 'simple' | 'variable';

export interface ProductFormValues {
  title: string;
  subtitle?: string;
  description?: string;
  handle: string;
  thumbnail?: string;
  images?: string[];
  status: 'draft' | 'published';

  /** نوع محصول */
  product_type: ProductType;

  /**
   * قیمت فقط به تومان در فرم فارسی
   * در زمان ذخیره باید به ریال تبدیل شود و به Medusa ارسال شود.
   * فقط برای محصول ساده استفاده می‌شود.
   */
  price_toman?: string;

  /**
   * موجودی ساده برای واریانت پیش‌فرض
   * فقط برای محصول ساده استفاده می‌شود.
   */
  inventory_quantity?: string;
  manage_inventory?: boolean;
  allow_backorder?: boolean;

  /** SKU اختیاری برای محصول ساده */
  sku?: string;

  /** گزینه‌ها برای محصول متغیر */
  product_options?: Array<{
    title: string;
    values_text?: string;
  }>;

  /** ردیف‌های واریانت برای محصول متغیر */
  variant_rows?: Array<{
    title: string;
    sku?: string;
    price_toman?: string;
    inventory_quantity?: string;
    manage_inventory?: boolean;
    allow_backorder?: boolean;
    options?: Record<string, string>;
  }>;
}

/**
 * ساختار payload ارسالی به Medusa v2 برای ایجاد/به‌روزرسانی محصول
 */
export interface CreateProductPayload {
  title: string;
  subtitle?: string;
  description?: string;
  handle: string;
  thumbnail?: string;
  status: 'draft' | 'published';
  images?: Array<{ url: string }>;
  options?: Array<{
    title: string;
    values: string[];
  }>;
  variants?: Array<{
    title: string;
    sku?: string;
    manage_inventory?: boolean;
    allow_backorder?: boolean;
    options?: Record<string, string>;
    prices?: Array<{
      currency_code: string;
      amount: number;
      region_id?: string;
    }>;
  }>;
}

/**
 * Payload برای ایجاد دسته‌بندی در Medusa v2
 */
export interface CreateCategoryPayload {
  name: string;
  handle?: string;
  description?: string;
  is_active?: boolean;
  is_internal?: boolean;
  parent_category_id?: string | null;
}

/**
 * Payload برای به‌روزرسانی دسته‌بندی
 */
export interface UpdateCategoryPayload {
  name?: string;
  handle?: string;
  description?: string;
  is_active?: boolean;
  is_internal?: boolean;
  parent_category_id?: string | null;
}

/** موجودی محصول از Inventory Module */
export interface MedusaInventoryItem {
  id: string;
  sku?: string;
  origin_location?: string;
  hs_code?: string;
  requires_shipping?: boolean;
  stocked_quantity?: number;
  reserved_quantity?: number;
  location_levels?: Array<{
    id: string;
    location_id: string;
    stocked_quantity: number;
    reserved_quantity: number;
  }>;
}

export interface MedusaStockLocation {
  id: string;
  name: string;
}
