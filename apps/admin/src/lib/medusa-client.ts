// ─── Medusa v2 API Client (به دیتای واقعی وصل است) ───────────────
import type {
  MedusaProduct,
  MedusaRegion,
  MedusaCategory,
  MedusaCollection,
  MedusaOrder,
  MedusaCustomer,
  PaginatedResponse,
  DashboardStats,
  RevenueDataPoint,
  CreateCategoryPayload,
  UpdateCategoryPayload,
} from '../types/medusa';
import type {
  AdminPage,
  AdminPageBlock,
  AdminPageSeo,
  ContentPagesListResponse,
  PagePayload,
  BulkOperationResult,
} from '../types/pages';
import type {
  AdminBlogCategory,
  AdminBlogPost,
  BlogCategoriesListResponse,
  BlogCategoryPayload,
  BlogPostPayload,
  BlogPostsListResponse,
} from '../types/blog';

// Re-export spec-attribute types (used by ValueFormModal/GroupCard)
export type { SpecAttribute, SpecAttributeGroup, SpecAttributeType } from './spec-attributes-api';
import { getAdminBackendUrl } from '@/lib/public-urls';
import { toPersianDigits } from '@/lib/format';

const BACKEND_URL = getAdminBackendUrl();
const PUBLISHABLE_KEY = import.meta.env.VITE_MEDUSA_PUBLISHABLE_KEY || '';

// ─── ذخیره توکن ادمین ───────────────────────────────────────────
let ADMIN_TOKEN: string | null = null;

// ─── هدایت به لاگین (با احترام به basename امنیتی) ───────────────
// فلگ ماژول-سطح: اگر چند درخواست هم‌زمان ۴۰۱ خوردند، فقط یک بار redirect شود.
let loginRedirectPending = false;
const LOGIN_PATH = '/atico-secure-2026/login';
function redirectToLogin(): void {
  if (
    loginRedirectPending ||
    typeof window === 'undefined' ||
    window.location.pathname === LOGIN_PATH
  ) {
    return;
  }
  loginRedirectPending = true;
  window.location.assign(LOGIN_PATH);
}

interface FetchOptions extends RequestInit {
  params?: Record<string, string | number | boolean | undefined>;
}

// ─── Category CRUD Functions ──────────────────────────────────────────────────────

/**
 * ایجاد دسته‌بندی جدید
 */
export async function createCategory(payload: CreateCategoryPayload): Promise<MedusaCategory> {
  const response = await adminApiFetch<{
    product_category: MedusaCategory;
  }>('/admin/product-categories', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  return response.product_category;
}

/**
 * به‌روزرسانی دسته‌بندی
 */
export async function updateCategory(id: string, payload: UpdateCategoryPayload): Promise<MedusaCategory> {
  const response = await adminApiFetch<{
    product_category: MedusaCategory;
  }>(`/admin/product-categories/${id}`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  return response.product_category;
}

/**
 * حذف دسته‌بندی
 */
export async function deleteCategory(id: string): Promise<void> {
  await adminApiFetch(`/admin/product-categories/${id}`, {
    method: 'DELETE',
  });
}

export async function medusaFetch<T>(
  endpoint: string,
  options: FetchOptions = {}
): Promise<T> {
  const { params, ...fetchOptions } = options;
  let url = `${BACKEND_URL}${endpoint}`;

  if (params) {
    const searchParams = new URLSearchParams();

    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        searchParams.append(key, String(value));
      }
    });

    const qs = searchParams.toString();
    if (qs) url += `?${qs}`;
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(fetchOptions.headers as Record<string, string>),
  };

  if (PUBLISHABLE_KEY) {
    headers['x-publishable-api-key'] = PUBLISHABLE_KEY;
  }

  const response = await fetch(url, {
    ...fetchOptions,
    headers,
    cache: 'no-store',
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    const err = new Error(errorData.message || `HTTP Error ${response.status}`);
    // Gate 3A / G4 — attach the backend compile diagnostics for react_component
    // saves (body: { message, compileError: { line, column } }) so the TSX editor
    // can show them inline under the code editor instead of just a toast.
    if (errorData && typeof errorData === 'object' && 'compileError' in errorData) {
      (err as any).compileError = errorData.compileError;
    }
    throw err;
  }

  return response.json();
}

// ─── احراز هویت ادمین ───────────────────────────────────────────
// اعتبارنامهٔ ادمین عمداً اینجا نیست (M365: بدون hardcode).
// توکن فقط از استوریجِ تولیدشده توسط LoginPage خوانده می‌شود.

async function adminFetch<T>(
  endpoint: string,
  params?: Record<string, any>,
  signal?: AbortSignal
): Promise<T> {
  const token = await getValidAdminToken();

  if (!token) {
    redirectToLogin();
    throw new Error('لطفاً دوباره وارد شوید');
  }

  let url = `${BACKEND_URL}${endpoint}`;

  if (params) {
    const sp = new URLSearchParams();

    Object.entries(params).forEach(([key, value]) => {
      if (value === undefined || value === null) return;
      // G29 — Medusa expects array filters like `status[]=published`.
      // Passing the raw array would stringify to "published,draft" and 400.
      if (Array.isArray(value)) {
        value.forEach((v) => sp.append(key, String(v)));
        return;
      }
      sp.append(key, String(value));
    });

    const qs = sp.toString();
    if (qs) url += `?${qs}`;
  }

  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
    // G29 §3 — optional cancellation (race-condition guard). Omitted callers
    // keep the exact previous behaviour.
    signal,
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.message || `Admin HTTP ${res.status}`);
  }

  return res.json();
}

// ─── محصولات (از Admin API واقعی) ───────────────────────────────
export interface GetProductsParams {
  limit?: number;
  offset?: number;
  q?: string;
  order?: string;
  /**
   * G29 §2 — server-side status filter. Medusa expects the array form
   * (`status[]=published`); the client encodes it. Verified live in G29 step 1.
   */
  status?: string[];
  /**
   * G30 — «حذف‌شده‌ها» tab: return ONLY soft-deleted products
   * (`deleted_at IS NOT NULL`). The EXISTING `/admin/products` endpoint already
   * answers this, so no new read route was added; see `getProducts` below for
   * the two query params that make it possible.
   */
  onlyDeleted?: boolean;
  /** G29 §3 — cancellation (value is NOT sent as a query param). */
  signal?: AbortSignal;
}

export async function getProducts(
  params: GetProductsParams = {}
): Promise<PaginatedResponse<MedusaProduct>> {
  const { status, signal, onlyDeleted } = params;
  const response = await adminFetch<{
    products: MedusaProduct[];
    count: number;
    offset: number;
    limit: number;
  }>('/admin/products', {
    limit: params.limit || 20,
     offset: params.offset || 0,
     q: params.q,
     /**
      * G30 — on the «حذف‌شده‌ها» tab `order` is deliberately NOT sent: the
      * products endpoint answers 500 to ANY `order` value (pre-existing, it
      * predates G30) and the deleted list must stay readable. On the «فعال»
      * tab the previous behaviour is preserved untouched.
      */
     order: onlyDeleted ? undefined : params.order,
     ...(status && status.length > 0 ? { 'status[]': status } : {}),
     /**
      * G30 — deleted-state filter on the EXISTING endpoint (no new route):
      *   with_deleted=true     → stop excluding soft-deleted rows
      *   deleted_at[$ne]=null  → then keep ONLY the rows whose deleted_at is set
      * Verified live against the running backend: 200 with count = number of
      * soft-deleted products, and it composes with `q`, `status[]`, `limit`
      * and `offset` (pagination) exactly like the active list.
      */
     ...(onlyDeleted ? { with_deleted: true, 'deleted_at[$ne]': 'null' } : {}),

     /**
      * نکته مهم:
      * برای نمایش قیمت تومان، واریانت، موجودی و تصویر باید فیلدها کامل گرفته شوند.
      */
     fields:
     'id,title,subtitle,description,handle,status,thumbnail,created_at,updated_at,' +
     '*images,' +
     '*categories,' +
     '*collection,' +
     '*variants,' +
     '*variants.prices,' +
     '*variants.options,' +
     '*variants.inventory_items.inventory.location_levels',
  }, signal);

  return {
    data: response.products || [],
    count: response.count || 0,
    offset: response.offset || 0,
    limit: response.limit || 20,
  };
}

// ─── سفارش‌های واقعی ────────────────────────────────────────────
export async function getOrdersPlaceholder(): Promise<{
  orders: MedusaOrder[];
  count: number;
}> {
  const res = await adminFetch<{
    orders: MedusaOrder[];
    count: number;
  }>('/admin/orders', {
    limit: 999,
      fields:
      'id,display_id,email,total,currency_code,payment_status,fulfillment_status,status,created_at,*customer,metadata',
  });

  // G32-Fix — all LIVE rows belong to the «فعال» tab. The old metadata-based
  // archive filter here silently hid orders #1–54 (metadata.archived=true set
  // by the legacy archive flow) even though their deleted_at IS NULL, so the
  // active tab showed 1 order while the real DB had 55 live orders.
  // Soft-delete is now deleted_at-based (G32); no client-side hiding needed —
  // the core list already excludes deleted_at rows. 55 live + 0 deleted = 55.
  return {
    orders: res.orders || [],
    count: res.orders?.length || 0,
  };
}

// ─── مشتریان واقعی ──────────────────────────────────────────────
export async function getCustomersPlaceholder(): Promise<{
  customers: MedusaCustomer[];
  count: number;
}> {
  try {
    const res = await adminFetch<{
      customers: MedusaCustomer[];
      count: number;
    }>('/admin/customers', {
      limit: 20,
    });

    return {
      customers: res.customers || [],
      count: res.count || 0,
    };
  } catch {
    return {
      customers: [],
      count: 0,
    };
  }
}

/**
 * G49 — «مدیریت مشتریان»: the customers list now uses the same shape the
 * products list already uses (server `limit`/`offset`, one deleted-state
 * filter), so the page can add a rows-per-page select without inventing a new
 * contract.
 */
export interface GetCustomersParams {
  limit?: number;
  offset?: number;
  q?: string;
  /**
   * G49 — «حذف‌شده‌ها» tab: the core `GET /admin/customers` list hides
   * soft-deleted rows, so the deleted set comes from
   * `GET /admin/customers/deleted` (same idea as `/admin/orders/deleted`).
   */
  onlyDeleted?: boolean;
  /** G49 — cancellation (value is NOT sent as a query param). */
  signal?: AbortSignal;
}

export async function getCustomers(
  params: GetCustomersParams = {}
): Promise<PaginatedResponse<MedusaCustomer>> {
  const { signal, onlyDeleted } = params;
  const endpoint = onlyDeleted ? '/admin/customers/deleted' : '/admin/customers';

  const response = await adminFetch<{
    customers: MedusaCustomer[];
    count: number;
    offset: number;
    limit: number;
  }>(
    endpoint,
    {
      limit: params.limit || 20,
      offset: params.offset || 0,
      q: params.q,
    },
    signal
  );

  return {
    data: response.customers || [],
    count: response.count || 0,
    offset: response.offset || 0,
    limit: response.limit || 20,
  };
}

/** G49 — per-item result of POST /admin/customers/bulk. */
export interface BulkCustomerActionResult {
  action: 'delete' | 'restore';
  success: number;
  failed: Array<{ id: string; error: string }>;
  requested: number;
}

/**
 * G49 — POST /admin/customers/bulk `{ ids, action }` (the existing blog-posts
 * bulk convention): ONE request for the whole batch, per-item failures come
 * back in `failed[]`. `delete` only sets `deleted_at` — ⛔ there is no hard
 * delete for a customer here, and orders/relations are never touched.
 */
async function bulkCustomerAction(
  ids: string[],
  action: 'delete' | 'restore',
  signal?: AbortSignal
): Promise<BulkCustomerActionResult> {
  if (ids.length === 0) throw new Error('هیچ مشتری‌ای انتخاب نشده است');
  return adminApiFetch<BulkCustomerActionResult>('/admin/customers/bulk', {
    method: 'POST',
    body: JSON.stringify({ ids, action }),
    signal,
  });
}

/** «حذف موقت» — soft delete (deleted_at) for every given customer. */
export async function softDeleteCustomers(
  ids: string[],
  signal?: AbortSignal
): Promise<BulkCustomerActionResult> {
  return bulkCustomerAction(ids, 'delete', signal);
}

/** «بازیابی» — inverse of the soft delete (deleted_at = NULL). */
export async function restoreCustomers(
  ids: string[],
  signal?: AbortSignal
): Promise<BulkCustomerActionResult> {
  return bulkCustomerAction(ids, 'restore', signal);
}

/**
 * G49.1 — «تعداد سفارش» fix.
 *
 * The core `GET /admin/customers` list has NO order count, so the column always
 * rendered ۰. This asks the new `GET /admin/customers/order-counts` for the ids
 * the page actually shows — ONE grouped `COUNT(*)` on `"order".customer_id`
 * (indexed), never a scan of the whole table per render.
 */
export async function getCustomerOrderCounts(
  ids: string[],
  signal?: AbortSignal
): Promise<Record<string, number>> {
  if (ids.length === 0) return {};
  const res = await adminFetch<{ counts: Record<string, number> }>(
    '/admin/customers/order-counts',
    { ids: ids.join(',') },
    signal
  );
  return res.counts || {};
}

/** G49.1 — why a hard delete was refused (server-side authority). */
export interface HardDeleteFailure {
  id: string;
  reason: 'has_orders' | 'not_deleted' | 'not_found' | 'error';
  order_count: number;
}

export interface HardDeleteCustomersResult {
  action: 'hard_delete';
  success: number;
  failed: HardDeleteFailure[];
  requested: number;
  removed?: string[];
}

/**
 * G49.1 — «حذف دائم»: the ONLY hard delete for customers.
 *
 * `POST /admin/customers/hard-delete` re-checks `deleted_at` AND the order
 * count in the database before removing a row, so calling it directly can
 * never delete a customer that still has orders.
 */
export async function hardDeleteCustomers(
  ids: string[],
  signal?: AbortSignal
): Promise<HardDeleteCustomersResult> {
  if (ids.length === 0) throw new Error('هیچ مشتری‌ای انتخاب نشده است');
  return adminApiFetch<HardDeleteCustomersResult>('/admin/customers/hard-delete', {
    method: 'POST',
    body: JSON.stringify({ ids }),
    signal,
  });
}

// ─── آمار واقعی داشبورد ─────────────────────────────────────────
export async function getDashboardStats(): Promise<DashboardStats> {
  try {
    const [products, orders, customers] = await Promise.all([
      adminFetch<{ count: number }>('/admin/products', {
        limit: 1,
      }),
      adminFetch<{ orders: MedusaOrder[]; count: number }>('/admin/orders', {
        limit: 999,
        fields: 'id,total,metadata',
      }),
      adminFetch<{ count: number }>('/admin/customers', {
        limit: 1,
      }),
    ]);

    // Exclude archived orders from stats
    const activeOrders = (orders.orders || []).filter((o: any) => {
      const meta = o.metadata || {};
      return meta.archived !== true;
    });

    const totalRevenue = activeOrders.reduce(
      (sum, order: any) => sum + (order.total || 0),
                                                      0
    );

    return {
      totalRevenue,
      totalOrders: activeOrders.length,
      totalCustomers: customers.count || 0,
      totalProducts: products.count || 0,
      revenueChange: 0,
      ordersChange: 0,
      customersChange: 0,
      productsChange: 0,
    };
  } catch (err) {
    console.error('[Medusa] getDashboardStats failed:', err);

    return {
      totalRevenue: 0,
      totalOrders: 0,
      totalCustomers: 0,
      totalProducts: 0,
      revenueChange: 0,
      ordersChange: 0,
      customersChange: 0,
      productsChange: 0,
    };
  }
}

export async function getRevenueChartData(): Promise<RevenueDataPoint[]> {
  const months = [
    'فروردین',
    'اردیبهشت',
    'خرداد',
    'تیر',
    'مرداد',
    'شهریور',
    'مهر',
    'آبان',
    'آذر',
    'دی',
    'بهمن',
    'اسفند',
  ];

  return months.map((month) => ({
    month,
    revenue: 0,
    orders: 0,
  }));
}

// ─── تغییر رمز خود-خدمت (Self-Service password change) ─────────────
export async function changeAdminPassword(input: {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}): Promise<{ success: boolean; message?: string }> {
  return adminApiFetch<{ success: boolean; message?: string }>(
    '/admin/custom/change-password',
    {
      method: 'POST',
      body: JSON.stringify(input),
    }
  )
}

// ─── Content Engine — Homepage Hero (P1-3/P1-4) ────────────────────
export interface HeroSectionResponse {
  key: string
  status: string
  published_at: string | null
  draft: Record<string, any>
  published: Record<string, any> | null
}

/** GET current hero draft + published. */
export async function getContentHomeHero(): Promise<HeroSectionResponse> {
  return adminApiFetch<HeroSectionResponse>('/admin/content/home/hero', {
    cache: 'no-store',
  } as any)
}

/** Save draft (does not affect live site). */
export async function saveContentHomeHero(draft: Record<string, any>): Promise<HeroSectionResponse> {
  return adminApiFetch<HeroSectionResponse>('/admin/content/home/hero', {
    method: 'PUT',
    body: JSON.stringify({ draft, publish: false }),
  })
}

/** Publish the current draft to the live site. */
export async function publishContentHomeHero(draft: Record<string, any>): Promise<HeroSectionResponse> {
  return adminApiFetch<HeroSectionResponse>('/admin/content/home/hero', {
    method: 'PUT',
    body: JSON.stringify({ draft, publish: true }),
  })
}

// ─── Content Engine — Homepage Categories (S3, گام 8) ─────────────────
export interface CategoriesSectionResponse {
  key: string
  status: string
  published_at: string | null
  draft: Record<string, any>
  published: Record<string, any> | null
}

export interface CategoryListOption {
  id: string
  name: string
  handle: string
  parent_category_id?: string | null
}

/** GET current categories draft + published. */
export async function getContentHomeCategories(): Promise<CategoriesSectionResponse> {
  return adminApiFetch<CategoriesSectionResponse>('/admin/content/home/categories', {
    cache: 'no-store',
  } as any)
}

/** Save categories draft (does not affect live site). */
export async function saveContentHomeCategories(draft: Record<string, any>): Promise<CategoriesSectionResponse> {
  return adminApiFetch<CategoriesSectionResponse>('/admin/content/home/categories', {
    method: 'PUT',
    body: JSON.stringify({ draft, publish: false }),
  })
}

/** Publish categories — independent of Hero publish. */
export async function publishContentHomeCategories(draft: Record<string, any>): Promise<CategoriesSectionResponse> {
  return adminApiFetch<CategoriesSectionResponse>('/admin/content/home/categories', {
    method: 'PUT',
    body: JSON.stringify({ draft, publish: true }),
  })
}

/** Read-only category dropdown list (SELECT from product_category only). */
export async function getCategoriesList(): Promise<CategoryListOption[]> {
  const res = await adminApiFetch<{ categories: CategoryListOption[] }>('/admin/content/categories-list', {
    cache: 'no-store',
  } as any)
  return res?.categories || []
}

// ─── Content Engine — Homepage Amazing Offers (S4, reusable section template) ───
export interface AmazingOffersSectionResponse {
  key: string
  status: string
  published_at: string | null
  draft: Record<string, any>
  published: Record<string, any> | null
}

/** GET current amazing-offers draft + published. */
export async function getContentHomeAmazingOffers(): Promise<AmazingOffersSectionResponse> {
  return adminApiFetch<AmazingOffersSectionResponse>('/admin/content/home/amazing-offers', {
    cache: 'no-store',
  } as any)
}

/** Save amazing-offers draft (does not affect live site). */
export async function saveContentHomeAmazingOffers(draft: Record<string, any>): Promise<AmazingOffersSectionResponse> {
  return adminApiFetch<AmazingOffersSectionResponse>('/admin/content/home/amazing-offers', {
    method: 'PUT',
    body: JSON.stringify({ draft, publish: false }),
  })
}

/** Publish amazing-offers — independent of hero/categories publish. */
export async function publishContentHomeAmazingOffers(draft: Record<string, any>): Promise<AmazingOffersSectionResponse> {
  return adminApiFetch<AmazingOffersSectionResponse>('/admin/content/home/amazing-offers', {
    method: 'PUT',
    body: JSON.stringify({ draft, publish: true }),
  })
}

// ─── Content Engine — Homepage Inspiring Banners (R7) ───────────────────
export interface InspiringBannersSectionResponse {
  key: string
  status: string
  published_at: string | null
  draft: Record<string, any>
  published: Record<string, any> | null
}

/** GET current inspiring-banners draft + published. */
export async function getContentHomeInspiringBanners(): Promise<InspiringBannersSectionResponse> {
  return adminApiFetch<InspiringBannersSectionResponse>('/admin/content/home/inspiring-banners', {
    cache: 'no-store',
  } as any)
}

/** Save inspiring-banners draft (does not affect live site). */
export async function saveContentHomeInspiringBanners(draft: Record<string, any>): Promise<InspiringBannersSectionResponse> {
  return adminApiFetch<InspiringBannersSectionResponse>('/admin/content/home/inspiring-banners', {
    method: 'PUT',
    body: JSON.stringify({ draft, publish: false }),
  })
}

/** Publish inspiring-banners — independent of other sections. */
export async function publishContentHomeInspiringBanners(draft: Record<string, any>): Promise<InspiringBannersSectionResponse> {
  return adminApiFetch<InspiringBannersSectionResponse>('/admin/content/home/inspiring-banners', {
    method: 'PUT',
    body: JSON.stringify({ draft, publish: true }),
  })
}

/** Minimal product option for the manual product picker (id/title/thumbnail/handle). */
export interface ProductOption {
  id: string
  title: string
  handle: string
  thumbnail: string | null
}

/** Admin product search (SELECT id/title/handle/thumbnail only) for the manual picker. */
export async function searchProductsForPicker(q?: string): Promise<ProductOption[]> {
  const res = await adminApiFetch<{ products: ProductOption[] }>('/admin/products', {
    params: {
      limit: 20,
      offset: 0,
      q: q || undefined,
      fields: 'id,title,handle,thumbnail',
    },
  } as any)
  return res?.products || []
}

// ─── Content Engine — Homepage Best Sellers (BS10, auto-ranked) ────────────
export interface BestSellersSectionResponse {
  key: string
  status: string
  published_at: string | null
  draft: Record<string, any>
  published: Record<string, any> | null
}

/** GET current best-sellers draft + published settings. */
export async function getContentHomeBestSellers(): Promise<BestSellersSectionResponse> {
  return adminApiFetch<BestSellersSectionResponse>('/admin/content/home/best-sellers', {
    cache: 'no-store',
  } as any)
}

/** Save best-sellers draft (settings only — no product picker). */
export async function saveContentHomeBestSellers(draft: Record<string, any>): Promise<BestSellersSectionResponse> {
  return adminApiFetch<BestSellersSectionResponse>('/admin/content/home/best-sellers', {
    method: 'PUT',
    body: JSON.stringify({ draft, publish: false }),
  })
}

/** Publish best-sellers settings. */
export async function publishContentHomeBestSellers(draft: Record<string, any>): Promise<BestSellersSectionResponse> {
  return adminApiFetch<BestSellersSectionResponse>('/admin/content/home/best-sellers', {
    method: 'PUT',
    body: JSON.stringify({ draft, publish: true }),
  })
}

// ─── Content Engine — Homepage Shop By Room (F4/CM-2) ───────────────────
export interface ShopByRoomSectionResponse {
  key: string
  status: string
  published_at: string | null
  draft: Record<string, any>
  published: Record<string, any> | null
}

/** GET current shop-by-room draft + published (fixed 5-row room grid). */
export async function getContentHomeShopByRoom(): Promise<ShopByRoomSectionResponse> {
  return adminApiFetch<ShopByRoomSectionResponse>('/admin/content/home/shop-by-room', {
    cache: 'no-store',
  } as any)
}

/** Save shop-by-room draft (does not affect live site). */
export async function saveContentHomeShopByRoom(draft: Record<string, any>): Promise<ShopByRoomSectionResponse> {
  return adminApiFetch<ShopByRoomSectionResponse>('/admin/content/home/shop-by-room', {
    method: 'PUT',
    body: JSON.stringify({ draft, publish: false }),
  })
}

/** Publish shop-by-room — anti-disaster guard is enforced server-side (F4). */
export async function publishContentHomeShopByRoom(draft: Record<string, any>): Promise<ShopByRoomSectionResponse> {
  return adminApiFetch<ShopByRoomSectionResponse>('/admin/content/home/shop-by-room', {
    method: 'PUT',
    body: JSON.stringify({ draft, publish: true }),
  })
}

// ─── Content Engine — Homepage New Arrivals (CM3-4) ──────────────
export interface NewArrivalsSectionResponse {
  key: string
  status: string
  published_at: string | null
  draft: Record<string, any>
  published: Record<string, any> | null
}

/** GET current new-arrivals draft + published settings. */
export async function getContentHomeNewArrivals(): Promise<NewArrivalsSectionResponse> {
  return adminApiFetch<NewArrivalsSectionResponse>('/admin/content/home/new-arrivals', {
    cache: 'no-store',
  } as any)
}

/** Save new-arrivals draft (does not affect live site). */
export async function saveContentHomeNewArrivals(draft: Record<string, any>): Promise<NewArrivalsSectionResponse> {
  return adminApiFetch<NewArrivalsSectionResponse>('/admin/content/home/new-arrivals', {
    method: 'PUT',
    body: JSON.stringify({ draft, publish: false }),
  })
}

/** Publish new-arrivals settings. */
export async function publishContentHomeNewArrivals(draft: Record<string, any>): Promise<NewArrivalsSectionResponse> {
  return adminApiFetch<NewArrivalsSectionResponse>('/admin/content/home/new-arrivals', {
    method: 'PUT',
    body: JSON.stringify({ draft, publish: true }),
  })
}

/** Read-only live preview of the CURRENT newest products (no edits). */
export async function getNewArrivalsPreview(limit = 5): Promise<{ rank: number; id: string; title: string; thumbnail: string; model: string }[]> {
  const res = await adminApiFetch<{ ranking: { rank: number; id: string; title: string; thumbnail: string; model: string }[] }>(
    '/admin/content/new-arrivals-preview',
    {
      cache: 'no-store',
      params: { limit: String(limit) },
    } as any
  )
  return res?.ranking || []
}

/** Read-only live preview of the CURRENT auto-ranking (no edits). */
export async function getBestSellersPreview(params: {
  window?: string
  category?: string
  limit?: number
}): Promise<{ ranking: { rank: number; id: string; title: string; thumbnail: string; model: string }[] }> {
  return adminApiFetch('/admin/content/best-sellers-preview', {
    cache: 'no-store',
    params: {
      window_days: params.window || '30',
      category: params.category || 'all',
      limit: String(params.limit ?? 5),
    },
  } as any)
}

// ─── Amazing Offers LIVE PREVIEW strip ─────────────────────────
export interface AmazingOffersPreviewProduct {
  id: string
  title: string
  handle: string
  thumbnail: string | null
  discount: number
  price: number | null
  originalPrice: number | null
  rating: number | null
  review_count: number | null
  model: string | null
  stock_display: number | null
}

/**
 * Resolve the ACTUAL offers auto/manual mode would show (max 5), so the editor
 * can render a live thumbnail strip without leaving the panel.
 */
export async function getAmazingOffersPreview(): Promise<AmazingOffersPreviewProduct[]> {
  const res = await adminApiFetch<{ products: AmazingOffersPreviewProduct[] }>(
    '/admin/content/home/amazing-offers/preview',
    { cache: 'no-store' } as any,
  )
  return res?.products || []
}

// ─── Content Engine — Homepage Brands (G45) ────────────────────
export interface BrandsSectionResponse {
  key: string
  status: string
  published_at: string | null
  draft: Record<string, any>
  published: Record<string, any> | null
}

/** GET current brands draft + published settings (auto/manual). */
export async function getContentHomeBrands(): Promise<BrandsSectionResponse> {
  return adminApiFetch<BrandsSectionResponse>('/admin/content/home/brands', {
    cache: 'no-store',
  } as any)
}

/** Save brands draft (does not affect the live site). */
export async function saveContentHomeBrands(draft: Record<string, any>): Promise<BrandsSectionResponse> {
  return adminApiFetch<BrandsSectionResponse>('/admin/content/home/brands', {
    method: 'PUT',
    body: JSON.stringify({ draft, publish: false }),
  })
}

/** Publish brands settings (triggers storefront cache invalidation). */
export async function publishContentHomeBrands(draft: Record<string, any>): Promise<BrandsSectionResponse> {
  return adminApiFetch<BrandsSectionResponse>('/admin/content/home/brands', {
    method: 'PUT',
    body: JSON.stringify({ draft, publish: true }),
  })
}

// ─── Media Library (گام Media Library) ─────────────────────────
export interface MediaFileEntry {
  id: string
  name: string
  extension: string
  type: 'image' | 'video'
  size: number
  mimeType: string
  url: string
  createdAt: string
}

export async function getMediaList(opts?: { page?: number; pageSize?: number; q?: string }): Promise<{ files: MediaFileEntry[]; total: number; page: number; pageSize: number }> {
  const params: Record<string, string> = {}
  if (opts?.page) params.page = String(opts.page)
  if (opts?.pageSize) params.pageSize = String(opts.pageSize)
  if (opts?.q) params.q = opts.q
  const res = await adminApiFetch<{ files: MediaFileEntry[]; total: number; page: number; pageSize: number }>(
    '/admin/media',
    { cache: 'no-store', params } as any
  )
  return res || { files: [], total: 0, page: 1, pageSize: 50 }
}

export async function deleteMediaFile(id: string): Promise<{ success: boolean; usages?: string[]; message?: string }> {
  return adminApiFetch(`/admin/media/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
}

// ─── دسته‌بندی‌ها و کالکشن‌ها (واقعی) ────────────────────────────
export async function getCategories(): Promise<MedusaCategory[]> {
  try {
    const res = await adminFetch<{
      product_categories: MedusaCategory[];
    }>('/admin/product-categories', {
      limit: 1000,
      include_descendants_tree: true,
    });

    return res.product_categories || [];
  } catch {
    return [];
  }
}

export async function getCollections(): Promise<MedusaCollection[]> {
  try {
    const res = await adminFetch<{
      collections: MedusaCollection[];
    }>('/admin/collections', {
      limit: 100,
    });

    return res.collections || [];
  } catch {
    return [];
  }
}

export async function getRegions(): Promise<MedusaRegion[]> {
  try {
    const res = await adminFetch<{
      regions: MedusaRegion[];
    }>('/admin/regions', {
      limit: 100,
    });

    return res.regions || [];
  } catch {
    return [];
  }
}

// ─── توابع کمکی ادمین برای عملیات واقعی محصول ─────────────────────

export function getStoredAdminToken(): string | null {
  const keys = [
    'medusa_admin_token',
    'admin_token',
    'auth_token',
    'token',
    'access_token',
    'jwt',
  ];

  for (const key of keys) {
    const value = localStorage.getItem(key) || sessionStorage.getItem(key);

    if (value) return value;
  }

  return null;
}
async function getValidAdminToken(): Promise<string | null> {
  const storedToken = getStoredAdminToken();

  if (storedToken) {
    ADMIN_TOKEN = storedToken;
    return storedToken;
  }

  return null;
}

export async function adminApiFetch<T>(
  endpoint: string,
  options: FetchOptions = {}
): Promise<T> {
  const { params, ...fetchOptions } = options;

  const token = await getValidAdminToken();

  if (!token) {
    redirectToLogin();
    throw new Error('لطفاً دوباره وارد شوید');
  }

  let url = `${BACKEND_URL}${endpoint}`;

  if (params) {
    const sp = new URLSearchParams();

    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        sp.append(key, String(value));
      }
    });

    const qs = sp.toString();
    if (qs) url += `?${qs}`;
  }

  const headers = new Headers(fetchOptions.headers as HeadersInit | undefined);
  headers.set('Content-Type', 'application/json');
  headers.set('Authorization', `Bearer ${token}`);

  // FormData (multipart upload): بگذار مرورگر Content-Type + boundary را خودش بگذارد.
  // از Headers API استفاده میکنیم (case-insensitive) تا «content-type» کوچک فراخواننده هم حذف شود.
  if (fetchOptions.body instanceof FormData) {
    headers.delete('Content-Type');
  }

  const response = await fetch(url, {
    ...fetchOptions,
    headers,
  });

  if (!response.ok) {
    if (response.status === 401) {
      localStorage.removeItem('medusa_admin_token');
      localStorage.removeItem('admin_token');
      localStorage.removeItem('auth_token');
      localStorage.removeItem('token');
      ADMIN_TOKEN = null;
      // هدایت خودکار به لاگین (فقط یک بار، با احترام به basename)
      redirectToLogin();
    }

    const errorData = await response.json().catch(() => ({}));

    const error = new Error(
      errorData.message ||
      errorData.error ||
      `خطای ارتباط با مدوسا: ${response.status}`
    );
    // Gate 3A / G4 — same contract as medusaFetch(): keep the backend compile
    // diagnostics (body: { message, compileError: { line, column } }) reachable
    // by the caller, so the TSX editor can print them inline under the editor.
    if (errorData && typeof errorData === 'object' && 'compileError' in errorData) {
      (error as any).compileError = errorData.compileError;
    }
    // G32-Fix2 — keep the HTTP status so callers can tell a 404 (deleted
    // elsewhere, stale list) apart from a real failure.
    (error as any).status = response.status;
    // G60-B — copy the structured 409 fields (reason/count) so the hard-delete
    // UI can render the exact blocker («product_refs» / «purchase_refs» + count).
    if (errorData && typeof errorData === 'object' && 'reason' in errorData) {
      (error as any).reason = (errorData as any).reason;
    }
    if (errorData && typeof errorData === 'object' && 'count' in errorData) {
      (error as any).count = (errorData as any).count;
    }
    // G61-S4c-B2e-9a — keep the structured 400 `errors` array (bulk dry-run /
    // save) reachable so the bulk page can render «ردیف X — فیلد Y: دلیل»
    // instead of the generic message.
    if (errorData && typeof errorData === 'object' && Array.isArray((errorData as any).errors)) {
      (error as any).errors = (errorData as any).errors;
    }

    throw error;
  }

  return response.json();
}

// ─── S4 — تنظیمات چت (متصل به GET/POST /admin/chat/settings) ─────────

/** فیلدهای مجازِ ارسال — عمداً شامل id/created_at/updated_at/is_open_now نمی‌شود. */
export interface ChatSettingsPayload {
  /** AI (فاز ۴) — فعال/غیرفعال بودن پاسخ خودکار AI. */
  ai_enabled?: boolean
  /** مدل AvalAI (انتخاب از لیست یا تایپ دستی). */
  ai_model?: string | null
  /** Base URL AI (پیش‌فرض AvalAI). */
  ai_base_url?: string | null
  /** System Prompt (لحن و شخصیت دستیار آتیکو). */
  ai_system_prompt?: string | null
  /** max_tokens هر پاسخ. */
  ai_max_tokens?: number | null
  /** temperature. */
  ai_temperature?: number | null
  /** نوع سقف مصرف: "tokens" یا "toman". */
  ai_cap_type?: "tokens" | "toman" | null
  /** سقف مصرف روزانه. */
  ai_cap_daily?: number | null
  /** سقف مصرف ماهانه. */
  ai_cap_monthly?: number | null
  /** تأخیر پاسخ خودکار وقتی اپراتور جواب ندهد (ثانیه). */
  ai_reply_delay_seconds?: number | null
  /** مهlet ثانویه (فقط اگر ستون در DB وجود داشته باشد). */
  ai_timeout_sec?: number | null
  is_enabled: boolean;
  welcome_message: string | null;
  offline_message: string | null;
  timezone: string;
  business_hours: Record<string, unknown> | null;
  contact_phone: string | null;
  social_links: Array<{ platform: string; url: string }>;
}

/** پاسخ سرور (serialize شده؛ بدون id/deleted_at). */
export interface ChatSettings extends ChatSettingsPayload {
  /** AI (فاز ۴) — فعال/غیرفعال بودن پاسخ خودکار AI. */
  ai_enabled: boolean
  /** مدل AvalAI. */
  ai_model: string | null
  /** Base URL AI. */
  ai_base_url: string | null
  /** System Prompt. */
  ai_system_prompt: string | null
  /** max_tokens هر پاسخ. */
  ai_max_tokens: number | null
  /** temperature. */
  ai_temperature: number | null
  /** نوع سقف مصرف. */
  ai_cap_type: "tokens" | "toman" | null
  /** سقف مصرف روزانه. */
  ai_cap_daily: number | null
  /** سقف مصرف ماهانه. */
  ai_cap_monthly: number | null
  /** تأخیر پاسخ خودکار (ثانیه). */
  ai_reply_delay_seconds: number | null
  /** آیا کلید AI در سمت سرور تنظیم شده است (فقط Boolean برای نمایش در UI). */
  has_api_key?: boolean
  is_open_now?: boolean;
}

/** S4 — timeout ده‌ثانیه‌ای برای fetch تنظیمات (جلوگیری از لودینگ بی‌پایان). */
const CHAT_SETTINGS_TIMEOUT_MS = 10000;

/**
 * S4 — GET /admin/chat/settings با timeout 10s.
 * در صورت timeout/شبکه، خطا با پیام فارسی به صفحه برمی‌گردد تا دکمهٔ
 * «تلاش مجدد» نمایش داده شود (بدون retry خودکار).
 */
export async function getChatSettings(): Promise<ChatSettings> {
  const res = await adminApiFetch<{ chat_settings: ChatSettings }>(
    '/admin/chat/settings',
    { signal: AbortSignal.timeout(CHAT_SETTINGS_TIMEOUT_MS) }
  );
  return res.chat_settings;
}

/**
 * S4 — POST /admin/chat/settings فقط با هفت کلید مجاز.
 * خطای 400 سرور با errors[] همان‌طور که adminApiFetch روی error کپی می‌کند
 * به صفحه می‌رسد؛ ذخیرهٔ خودکار یا retry خودکار وجود ندارد.
 */
export async function saveChatSettings(
  payload: ChatSettingsPayload
): Promise<ChatSettings> {
  const res = await adminApiFetch<{ chat_settings: ChatSettings }>(
    '/admin/chat/settings',
    {
      method: 'POST',
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(CHAT_SETTINGS_TIMEOUT_MS),
    }
  );
  return res.chat_settings;
}

/** S4 — PUT /admin/chat/settings (Deklarativ: AI-Einstellungen speichern). */
export async function updateChatSettings(
  payload: Partial<ChatSettingsPayload>
): Promise<ChatSettings> {
  const res = await adminApiFetch<{ chat_settings: ChatSettings }>(
    '/admin/chat/settings',
    {
      method: 'PUT',
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(CHAT_SETTINGS_TIMEOUT_MS),
    }
  );
  return res.chat_settings;
}

/** S4 — GET /admin/chat/usage (AI-Nutzungsstatistik). */
export async function getAiUsage(): Promise<{
  today: { requests: number; tokens: number; cost_toman: number }
  month: { requests: number; tokens: number; cost_toman: number }
  limit_type: string
  daily_cap: number
  monthly_cap: number
}> {
  const res = await adminApiFetch<{
    today: { requests: number; tokens: number; cost_toman: number }
    month: { requests: number; tokens: number; cost_toman: number }
    limit_type: string
    daily_cap: number
    monthly_cap: number
  }>('/admin/chat/usage', {
    signal: AbortSignal.timeout(CHAT_SETTINGS_TIMEOUT_MS),
  });
  return res;
}

/** S4 — POST /admin/chat/settings/probe (تست اتصال به AI). */
export async function testChatConnection(payload: {
  model?: string | null
  baseUrl?: string | null
  systemPrompt?: string | null
}): Promise<{
  ok: boolean
  message: string
  latency_ms: number
  model: string
  preview?: string
}> {
  const res = await adminApiFetch<{
    ok: boolean
    message: string
    latency_ms: number
    model: string
    preview?: string
  }>('/admin/chat/settings/probe', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(CHAT_SETTINGS_TIMEOUT_MS),
  })
  return res
}

export async function getProductById(id: string): Promise<MedusaProduct> {
  const response = await adminApiFetch<{
    product: MedusaProduct;
  }>(`/admin/products/${id}`, {
    params: {
      /**
       * برای صفحه ویرایش:
       * واریانت‌ها، قیمت‌ها، گزینه‌ها، تصاویر، دسته‌بندی و اطلاعات اصلی را کامل می‌گیریم.
       */
      fields:
      'id,title,subtitle,description,handle,status,thumbnail,created_at,updated_at,' +
      '*images,' +
      '*categories,' +
      '*collection,' +
      '*options,' +
      '*options.values,' +
      '*tags,' +
      '*type,' +
      '*variants,' +
      '*variants.prices,' +
      '*variants.options,' +
      '+metadata',
    },
  });

  return response.product;
}

export interface CreateOrUpdateProductPayload {
  title: string;
  subtitle?: string;
  description?: string;
  handle: string;
  thumbnail?: string;
  status: 'draft' | 'published';
  images?: string[];

  // برای محصولات چندمتغیره در Medusa v2
  options?: Array<{
    title: string;
    values: string[];
  }>;

  // فعلاً استفاده مستقیم نمی‌کنیم، ولی برای سازگاری نگه می‌داریم
  variants?: Array<Record<string, unknown>>;

  /** دسته‌بندی‌های محصول — آرایه‌ای از IDها */
  category_ids?: string[];

  /** فراداده (metadata) شامل برند، مدل، ویژگی‌ها، مشخصات فنی، FAQ و ... */
  metadata?: Record<string, unknown>;
}

export async function createProduct(
  payload: CreateOrUpdateProductPayload,
  /** region_id پیش‌فرض برای همه priceها */
  defaultRegionId?: string
): Promise<MedusaProduct> {
  const body: Record<string, unknown> = {
    title: payload.title,
    subtitle: payload.subtitle || undefined,
    description: payload.description || undefined,
    handle: payload.handle,
    thumbnail: payload.thumbnail || undefined,
    status: payload.status,
  };

  // Medusa v2 برای تصاویر آرایه‌ای از آبجکت { url } می‌خواهد
  if (payload.images && payload.images.length > 0) {
    body.images = payload.images.map((url) =>
      typeof url === 'string' ? { url } : url
    );
  }

  /**
   * خیلی مهم:
   * اگر محصول واریانت‌دار باشد، باید options و variants
   * در همین POST اولیه به /admin/products ارسال شوند.
   */
  if (payload.options && payload.options.length > 0) {
    body.options = payload.options;
  }

  if (payload.variants && payload.variants.length > 0) {
    body.variants = payload.variants;
  }

  // metadata (برند، مدل، ویژگی‌ها، مشخصات فنی، FAQ و...)
  if (payload.metadata && Object.keys(payload.metadata).length > 0) {
    body.metadata = payload.metadata;
  }

  console.log('[CREATE PRODUCT BODY]', JSON.stringify(body, null, 2));

  const response = await adminApiFetch<{
    product: MedusaProduct;
  }>('/admin/products', {
    method: 'POST',
    body: JSON.stringify(body),
  });

  return response.product;
}


export async function updateProduct(
  id: string,
  payload: CreateOrUpdateProductPayload
): Promise<MedusaProduct> {
  const body: Record<string, unknown> = {
    title: payload.title,
    subtitle: payload.subtitle || undefined,
    description: payload.description || undefined,
    handle: payload.handle,
    thumbnail: payload.thumbnail || undefined,
    status: payload.status,
  };

  // اگر images پاس داده شده باشد (حتی آرایه خالی)، آن را به ساختار مدوسا تبدیل کن
  if (payload.images) {
    body.images = payload.images.map((url) =>
      typeof url === 'string' ? { url } : url
    );
  }

  if (payload.options && payload.options.length > 0) {
    body.options = payload.options;
  }

  if (payload.variants && payload.variants.length > 0) {
    body.variants = payload.variants;
  }

  // metadata (برند، مدل، ویژگی‌ها، مشخصات فنی، FAQ و...)
  if (payload.metadata && Object.keys(payload.metadata).length > 0) {
    body.metadata = payload.metadata;
  }

  const response = await adminApiFetch<{
    product: MedusaProduct;
  }>(`/admin/products/${id}`, {
    method: 'POST',
     body: JSON.stringify(body),
  });

  return response.product;
}

export async function deleteProduct(id: string, signal?: AbortSignal): Promise<void> {
  await adminApiFetch(`/admin/products/${id}`, {
    method: 'DELETE',
    signal,
  });
}

/**
 * G30 — «بازیابی» (restore): the inverse of the soft delete above, i.e.
 * `deleted_at = NULL` on the product (and on the variant rows the soft delete
 * cascaded to). There is NO hard delete anywhere in this flow.
 *
 * The generic `POST /admin/products/:id` cannot do this — it rejects
 * `deleted_at` with «Unrecognized fields: 'deleted_at'», and a soft-deleted
 * product is invisible to it in the first place. `POST
 * /admin/products/:id/restore` is therefore the one small backend route G30
 * had to add (see the report); this helper is its only caller.
 */
export async function restoreProduct(id: string, signal?: AbortSignal): Promise<void> {
  await adminApiFetch(`/admin/products/${id}/restore`, {
    method: 'POST',
    signal,
  });
}

/**
 * G31 — «حذف دائمی» (irreversible hard delete).
 *
 * Two safety layers live on the SERVER (the UI is never trusted):
 *  - only a product that is already soft-deleted can be purged, and
 *  - a product referenced by ANY order/invoice is refused with HTTP 409 plus
 *    the offending order numbers.
 *
 * The 409 body carries `orders: [{ id, display_id, status, kind }]`; because
 * the G29 failure list only renders a message string, this helper folds those
 * order numbers INTO the thrown message («در ۲۹ سفارش استفاده شده (شماره: ۳، …)»)
 * and additionally re-attaches the structured list on the error object.
 * ⛔ Nothing here ever deletes an order — the user resolves it manually.
 */
export async function permanentlyDeleteProduct(id: string, signal?: AbortSignal): Promise<void> {
  const token = await getValidAdminToken();
  if (!token) {
    redirectToLogin();
    throw new Error('لطفاً دوباره وارد شوید');
  }

  const res = await fetch(`${BACKEND_URL}/admin/products/${id}/permanent`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });

  if (res.ok) return;

  if (res.status === 401) {
    localStorage.removeItem('medusa_admin_token');
    localStorage.removeItem('admin_token');
    localStorage.removeItem('auth_token');
    localStorage.removeItem('token');
    ADMIN_TOKEN = null;
    redirectToLogin();
  }

  const data: any = await res.json().catch(() => ({}));

  if (res.status === 409 && Array.isArray(data?.orders)) {
    const numbers: number[] = data.orders
      .map((o: any) => o.display_id)
      .filter((d: any) => d !== null && d !== undefined);
    const shown = numbers.slice(0, 8);
    const more = numbers.length > shown.length ? ` و ${toPersianDigits(numbers.length - shown.length)} سفارش دیگر` : '';
    const err = new Error(
      `در ${toPersianDigits(numbers.length)} سفارش استفاده شده (شماره: ${shown
        .map((n) => toPersianDigits(n))
        .join('، ')}${more}) — ابتدا تکلیف این سفارش‌ها را روشن کنید`
    ) as Error & { orders?: unknown[] };
    err.orders = data.orders;
    throw err;
  }

  throw new Error(data?.message || `خطای حذف دائمی: ${res.status}`);
}

/**
 * G29 §5 — bulk publish/unpublish without touching any other field.
 *
 * `updateProduct` needs a full payload (title/handle/…), so it must never be
 * used for a status-only bulk action: POSTing it with a partial payload would
 * risk wiping fields. This helper sends exactly `{ status }` to the EXISTING
 * single-product endpoint — no new backend route.
 */
export async function updateProductStatus(
  id: string,
  status: 'published' | 'draft',
  signal?: AbortSignal
): Promise<MedusaProduct> {
  const response = await adminApiFetch<{ product: MedusaProduct }>(
    `/admin/products/${id}`,
    {
      method: 'POST',
      body: JSON.stringify({ status }),
      signal,
    }
  );

  return response.product;
}

// ─── Sale Price List Functions ──────────────────────────────────────────────────

export interface SalePriceListPrice {
  id?: string
  price_set_id?: string
  currency_code: string
  amount: number
}

export interface SalePriceList {
  id: string
  title: string
  type: string
  status: string
  starts_at: string | null
  ends_at: string | null
  created_at: string
  updated_at: string
  prices: SalePriceListPrice[]
  /** C5.1 — backend-computed configured/effective flags (see computeSaleEligibility). */
  configured?: boolean
  effective?: boolean
  scheduled?: boolean
  expired?: boolean
}

export interface SalePriceListResponse {
  price_lists: SalePriceList[]
}

/**
 * C5.1 — typed result of DELETE /admin/sale-prices.
 * `deactivated` is false when no applicable sale price list was found; Admin
 * must treat that as a failed deactivation whenever a sale was expected.
 */
export interface DeleteSalePriceResult {
  action: string
  variant_id: string
  product_id: string
  deactivated: boolean
  metadata_cleared: boolean
}

export interface UpsertSalePayload {
  variant_id: string
  product_id: string
  price_set_id?: string
  sale_amount_rial: number
  sale_percent?: number
  starts_at?: string
  ends_at?: string
  description?: string
}

/**
 * دریافت لیست حراجی‌های یک محصول
 */
export async function getSalePriceLists(productId: string): Promise<SalePriceListResponse> {
  return adminApiFetch<SalePriceListResponse>(`/admin/sale-prices?product_id=${encodeURIComponent(productId)}`)
}

/**
 * ایجاد یا به‌روزرسانی قیمت حراجی برای یک واریانت
 * اگر sale_amount_rial = 0 باشد، حراجی حذف می‌شود
 */
export async function upsertSalePrice(payload: UpsertSalePayload): Promise<any> {
  return adminApiFetch('/admin/sale-prices', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

/**
 * حذف حراجی یک واریانت (C5.1: typed result so the caller can verify that the
 * sale was actually deactivated instead of assuming success)
 */
export async function deleteSalePrice(variantId: string, productId: string): Promise<DeleteSalePriceResult> {
  return adminApiFetch<DeleteSalePriceResult>(`/admin/sale-prices?variant_id=${encodeURIComponent(variantId)}&product_id=${encodeURIComponent(productId)}`, {
    method: 'DELETE',
  })
}

/**
 * Re-key per-variant sale data after variant recreation (C4). Runs
 * unconditionally after the admin UI recreates variants.
 */
export async function rekeySalePrices(productId: string, oldToNew: Record<string, string>): Promise<any> {
  return adminApiFetch('/admin/sale-prices/rekey', {
    method: 'POST',
    body: JSON.stringify({ product_id: productId, old_to_new: oldToNew }),
  })
}

// ─── Inventory Helper Functions ──────────────────────────────────────────────────

/**
 * مقدار region_id پیش‌فرض برای ارز IRR
 */
export const REGION_IRR_ID = 'reg_01KV6TW5B0TKP8AP2S7BHKBWYX';

/**
 * تبدیل تومان به ریال (واحد پایه مدوسا برای IRR)
 * ۱ تومان = ۱۰ ریال
 */
export function tomanToRial(priceToman: string | number): number {
  const toman = typeof priceToman === 'string' ? parseFloat(priceToman) : priceToman;
  if (isNaN(toman) || toman <= 0) return 0;
  return Math.round(toman * 10);
}

/**
 * ساختن ساختار price برای مدوسا با ارز IRR
 */
export function buildIrrPrice(priceToman: string | number, regionId?: string) {
  const amount = tomanToRial(priceToman);
  if (amount <= 0) return undefined;
  return {
    currency_code: 'irr',
    amount,
    ...(regionId ? { region_id: regionId } : {}),
  };
}

/**
 * گرفتن اولین stock location برای تنظیم موجودی
 */
async function getDefaultStockLocation(): Promise<string | null> {
  try {
    const res = await adminApiFetch<{
      stock_locations: Array<{ id: string }>;
    }>('/admin/stock-locations', { params: { limit: 1 } });
    return res.stock_locations?.[0]?.id || null;
  } catch {
    return null;
  }
}

/**
 * تنظیم موجودی (stock) برای یک واریانت بر اساس SKU
 * Medusa v2 از Inventory Module مجزا استفاده می‌کند
 */
// ─── Order Archive (Soft Delete) ─────────────────────────────────────────────

/**
 * G32 — soft-delete of an order using the CUSTOM `soft-delete` endpoint
 * (sets deleted_at → the order leaves the default list and appears in the
 * «حذف‌شده‌ها» tab). A custom endpoint is required because the built-in
 * archive workflow refuses completed/canceled/draft orders — this works on
 * every status. Separate from the legacy metadata-based `archiveOrder`
 * above which other pages may still rely on.
 */
export async function softDeleteOrderV2(orderId: string, signal?: AbortSignal): Promise<void> {
  await adminApiFetch(`/admin/orders/${orderId}/soft-delete`, {
    method: 'POST',
    signal,
  });
}

/**
 * G32 — restore a soft-deleted order (deleted_at = NULL).
 */
export async function restoreOrder(orderId: string, signal?: AbortSignal): Promise<{ success: boolean; message: string }> {
  return adminApiFetch<{ success: boolean; message: string }>(`/admin/orders/${orderId}/restore`, {
    method: 'POST',
    signal,
  });
}

/**
 * G32 — irreversible hard delete of a soft-deleted order.
 * `force: true` is the explicit second confirmation required for settled
 * (paid) orders — the server refuses them with 409 otherwise.
 */
export async function permanentDeleteOrder(
  orderId: string,
  force: boolean,
  signal?: AbortSignal
): Promise<{ success: boolean; message: string; removed?: Record<string, number> }> {
  return adminApiFetch<{ success: boolean; message: string; removed?: Record<string, number> }>(
    `/admin/orders/${orderId}/permanent`,
    {
      method: 'DELETE',
      body: JSON.stringify({ force }),
      signal,
    }
  );
}

/**
 * G32 — soft-deleted orders list (custom read; the built-in /admin/orders
 * ignores `with_deleted` and `deleted_at[$ne]` — verified live).
 */
export async function getDeletedOrders(): Promise<PaginatedResponse<MedusaOrder>> {
  const response = await adminApiFetch<{
    orders: MedusaOrder[];
    count: number;
    offset: number;
    limit: number;
  }>('/admin/orders/deleted');
  return {
    data: response.orders || [],
    count: response.count || 0,
    offset: response.offset || 0,
    limit: response.limit || 0,
  };
}

/**
 * G32 — status-only update for orders (the built-in POST /admin/orders/:id
 * passes `{ status }` through to the update workflow — no new endpoint).
 */
export async function updateOrderStatus(
  orderId: string,
  status: string,
  signal?: AbortSignal
): Promise<void> {
  await adminApiFetch(`/admin/orders/${orderId}`, {
    method: 'POST',
    body: JSON.stringify({ status }),
    signal,
  });
}

/**
 * Archive (soft-delete) an order via the custom endpoint.
 *
 * Uses POST /admin/custom/orders/archive/:id which works for ALL
 * order statuses by setting metadata.archived=true.
 *
 * The admin panel filters out archived orders from listings.
 */
export async function archiveOrder(orderId: string): Promise<{ success: boolean; message: string }> {
  try {
    const result = await adminApiFetch<{ success: boolean; message: string }>(
      `/admin/custom/orders/archive/${orderId}`,
      { method: 'POST' }
    );
    return { success: result.success, message: result.message };
  } catch (err: any) {
    const msg = err?.message || 'خطا در حذف سفارش';
    if (msg.includes('404') || msg.includes('not_found') || msg.includes('یافت نشد')) {
      return { success: false, message: 'سفارش مورد نظر یافت نشد' };
    }
    if (msg.includes('401') || msg.includes('Unauthorized') || msg.includes('ورود ادمین')) {
      return { success: false, message: 'نشست مدیریت منقضی شده است. لطفاً دوباره وارد شوید.' };
    }
    return { success: false, message: msg };
  }
}

// ─── SMS / IPPanel Settings (Provider-aware) ──────────────────────────────────

import type {
  SmsSettings as SmsSettingsType,
  SmsSettingsResponse as SmsSettingsResponseType,
  SaveResult,
  ConnectionTestResult,
  SendTestResult,
  SmsSettingsBundle,
  SmsLogItem,
  SmsProviderCheckResult,
  SmsSendEventResult,
} from './sms/types';

export type SmsSettings = SmsSettingsType;
export type SmsSettingsResponse = SmsSettingsResponseType;

/**
 * Sentinel value sent to backend when apiKey has NOT been changed
 * Backend will ignore this and keep the existing key
 */
const API_KEY_UNCHANGED = '__UNCHANGED__';

/**
 * دریافت تنظیمات پیامک از backend
 * پاسخ backend شامل hasApiKey (boolean) است، نه خود apiKey
 * فرانت این را به SmsSettings استاندارد تبدیل می‌کند
 */
export async function getSmsSettings(): Promise<SmsSettings> {
  try {
    // نوع خام پاسخ backend — بدون any
    interface RawSmsProvider {
      hasApiKey?: boolean;
      senderNumber?: string;
      baseUrl?: string;
      patterns?: Record<string, string>;
    }

    const response = await adminApiFetch<{ settings: { providers?: Record<string, RawSmsProvider>; activeProvider?: string; serviceStatus?: SmsSettings['serviceStatus']; otp?: SmsSettings['otp'] } }>(
      '/admin/custom/sms-settings'
    );
    const raw = response.settings;

    // تبدیل پاسخ backend (با hasApiKey) به SmsSettings استاندارد
    const providers: Record<string, Omit<SmsSettings['providers'][string], never>> = {};
    for (const [providerId, data] of Object.entries(raw.providers || {})) {
      const pd = data;
      providers[providerId] = {
        // apiKey نیامده، به جاش hasApiKey=true یعنی کلید وجود دارد
        apiKey: pd.hasApiKey ? '***' : '',
        senderNumber: pd.senderNumber || '',
        baseUrl: pd.baseUrl || 'https://edge.ippanel.com/v1',
        patterns: pd.patterns || {},
      };
    }

    return {
      activeProvider: raw.activeProvider || 'ippanel',
      serviceStatus: raw.serviceStatus || {
        smsEnabled: false,
        loginSmsEnabled: false,
        orderSmsEnabled: false,
        orderStatusSmsEnabled: false,
        shipmentSmsEnabled: false,
      },
      providers,
      otp: raw.otp || {
        codeLength: 6,
        validitySeconds: 120,
        resendWaitSeconds: 60,
        maxFailedAttempts: 5,
        resendLimitEnabled: true,
        failedAttemptLimitEnabled: true,
      },
    };
  } catch {
    return {
      activeProvider: 'ippanel',
      serviceStatus: {
        smsEnabled: false,
        loginSmsEnabled: false,
        orderSmsEnabled: false,
        orderStatusSmsEnabled: false,
        shipmentSmsEnabled: false,
      },
      providers: {
        ippanel: {
          apiKey: '',
          senderNumber: '',
          baseUrl: 'https://edge.ippanel.com/v1',
          patterns: {
            loginPattern: '',
            orderPattern: '',
            orderStatusPattern: '',
            shipmentPattern: '',
            otpPattern: '',
            otpCodeVariable: 'code',
          },
        },
      },
      otp: {
        codeLength: 6,
        validitySeconds: 120,
        resendWaitSeconds: 60,
        maxFailedAttempts: 5,
        resendLimitEnabled: true,
        failedAttemptLimitEnabled: true,
      },
    };
  }
}

export async function saveSmsSettings(
  settings: Partial<SmsSettings>
): Promise<{ success: boolean; message: string; settings: SmsSettings }> {
  return adminApiFetch('/admin/custom/sms-settings', {
    method: 'POST',
    body: JSON.stringify(settings),
  });
}

export async function testSmsConnection(): Promise<{
  success: boolean;
  message: string;
  credit?: number;
}> {
  try {
    return await adminApiFetch('/admin/custom/sms-settings/test', {
      method: 'POST',
    });
  } catch (err: any) {
    const msg = err?.message || '';
    if (msg.includes('401') || msg.includes('Unauthorized') || msg.includes('ورود ادمین')) {
      return {
        success: false,
        message: 'نشست مدیریت منقضی شده است. لطفاً دوباره وارد شوید.',
      };
    }
    if (msg.includes('NetworkError') || msg.includes('Failed to fetch') || msg.includes('ERR_CONNECTION_REFUSED')) {
      return {
        success: false,
        message: 'اتصال به سرور برقرار نشد.',
      };
    }
    return {
      success: false,
      message: msg || 'اتصال به سرور برقرار نشد.',
    };
  }
}

export async function sendTestSms(payload: {
  phone: string;
  type: string;
}): Promise<{ success: boolean; message: string; messageId?: string }> {
  try {
    return await adminApiFetch('/admin/custom/sms-settings/send-test', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch (err: any) {
    const msg = err?.message || '';
    if (msg.includes('401') || msg.includes('Unauthorized') || msg.includes('ورود ادمین')) {
      return {
        success: false,
        message: 'نشست مدیریت منقضی شده است. لطفاً دوباره وارد شوید.',
      };
    }
    if (msg.includes('NetworkError') || msg.includes('Failed to fetch') || msg.includes('ERR_CONNECTION_REFUSED')) {
      return {
        success: false,
        message: 'اتصال به سرور برقرار نشد.',
      };
    }
    return {
      success: false,
      message: msg || 'ارسال پیامک با مشکل مواجه شد.',
    };
  }
}

// ─── G50 — رویدادها، لاگ و تست ───────────────────────────────────────────────

const SMS_DEFAULT_SETTINGS: SmsSettingsType = {
  activeProvider: 'ippanel',
  serviceStatus: {
    smsEnabled: false,
    loginSmsEnabled: false,
    orderSmsEnabled: false,
    orderStatusSmsEnabled: false,
    shipmentSmsEnabled: false,
  },
  providers: {
    ippanel: {
      apiKey: '',
      senderNumber: '',
      baseUrl: 'https://edge.ippanel.com/v1',
      patterns: { otpCodeVariable: 'code' },
    },
  },
  otp: {
    codeLength: 6,
    validitySeconds: 120,
    resendWaitSeconds: 60,
    maxFailedAttempts: 5,
    resendLimitEnabled: true,
    failedAttemptLimitEnabled: true,
  },
  events: {},
};

/**
 * G50 — دریافت تنظیمات + آمار + وضعیت env در یک فراخوانی (برای ۵ تب پنل).
 * apiKey هرگز از backend نمی‌آید؛ فقط hasApiKey → '***'
 */
export async function getSmsSettingsFull(): Promise<SmsSettingsBundle> {
  try {
    const response = await adminApiFetch<any>('/admin/custom/sms-settings');
    const raw = response?.settings || {};

    interface RawProvider {
      hasApiKey?: boolean;
      has_password?: boolean;
      hasPassword?: boolean;
      username?: string;
      from?: string;
      senderNumber?: string;
      baseUrl?: string;
      patterns?: Record<string, string>;
    }

    const providers: Record<string, any> = {};
    for (const [providerId, data] of Object.entries(raw.providers || {})) {
      const pd = data as RawProvider;
      if (providerId === 'melipayamak') {
        providers[providerId] = {
          username: pd.username || '',
          from: pd.from || '',
          password: pd.has_password || pd.hasPassword ? '***' : '',
          baseUrl: 'https://rest.payamak-panel.com',
        };
        continue;
      }
      providers[providerId] = {
        apiKey: pd.hasApiKey ? '***' : '',
        senderNumber: pd.senderNumber || '',
        baseUrl: pd.baseUrl || 'https://edge.ippanel.com/v1',
        patterns: pd.patterns || {},
      };
    }

    const settings: SmsSettingsType = {
      activeProvider: raw.activeProvider || 'ippanel',
      serviceStatus: raw.serviceStatus || SMS_DEFAULT_SETTINGS.serviceStatus,
      providers: Object.keys(providers).length ? providers : SMS_DEFAULT_SETTINGS.providers,
      otp: raw.otp || SMS_DEFAULT_SETTINGS.otp,
      events: raw.events || {},
    };

    return {
      settings,
      stats: response?.stats || null,
      env: response?.env || null,
    };
  } catch {
    return { settings: SMS_DEFAULT_SETTINGS, stats: null, env: null };
  }
}

/** G50 — آخرین لاگ‌های sms_log (حداکثر ۵۰) */
export async function getSmsLogs(
  status?: string,
  limit = 50
): Promise<{ success: boolean; logs: SmsLogItem[]; message?: string }> {
  try {
    const qs = new URLSearchParams();
    if (status) qs.set('status', status);
    qs.set('limit', String(limit));
    const res = await adminApiFetch<any>(`/admin/custom/sms/logs?${qs.toString()}`);
    return {
      success: res?.success !== false,
      logs: Array.isArray(res?.logs) ? res.logs : [],
      message: res?.message,
    };
  } catch (err: any) {
    return { success: false, logs: [], message: err?.message || 'خطا در دریافت لاگ‌ها' };
  }
}

/** G50 — ارسال تستی/دستی یک رویداد (همیشه 200 از backend) */
export async function sendSmsEvent(payload: {
  phone: string;
  event_key: string;
  tracking_code?: string;
  order_id?: string;
  params?: Record<string, string>;
}): Promise<SmsSendEventResult> {
  try {
    return await adminApiFetch<SmsSendEventResult>('/admin/custom/sms/send-event', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch (err: any) {
    return { success: false, status: 'failed', message: err?.message || 'خطا در ارسال پیامک' };
  }
}

/** G50 — تست اتصال/اعتبار هر provider */
export async function checkSmsProvider(
  provider: 'ippanel' | 'melipayamak'
): Promise<SmsProviderCheckResult> {
  try {
    return await adminApiFetch<SmsProviderCheckResult>('/admin/custom/sms/provider-check', {
      method: 'POST',
      body: JSON.stringify({ provider }),
    });
  } catch (err: any) {
    return { success: false, message: err?.message || 'خطا در بررسی اتصال' };
  }
}

/** G51 — تبدیل هر متغیر پترن به رشته (آبجکت {name,type,len} → "name") تا JSX کرش نکند */
function toPatternVarLabel(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    for (const key of ['name', 'key', 'variable', 'title', 'code']) {
      const candidate = obj[key];
      if (typeof candidate === 'string' && candidate.trim() !== '') return candidate.trim();
    }
    try {
      return JSON.stringify(value);
    } catch {
      return '';
    }
  }
  return '';
}

export async function fetchPatterns(): Promise<{
  success: boolean;
  patterns?: Array<{
    code: string;
    message: string;
    status: string;
    statusFa: string;
    variables: string[];
  }>;
  message?: string;
}> {
  try {
    const raw = (await adminApiFetch<any>('/admin/custom/sms-settings/patterns', {
      method: 'GET',
    })) as any;

    if (!raw || raw.success !== true || !Array.isArray(raw.patterns)) {
      return { success: false, message: raw?.message || 'خطا در دریافت پترن‌ها' };
    }

    // G51 — Guard: هیچ مقدار آبجکتی نباید به JSX برسد (React error #31 / صفحهٔ سفید)
    const patterns = raw.patterns.map((p: any) => ({
      code: typeof p?.code === 'string' ? p.code : String(p?.code ?? ''),
      message: typeof p?.message === 'string' ? p.message : '',
      status: typeof p?.status === 'string' ? p.status : '',
      statusFa: typeof p?.statusFa === 'string' ? p.statusFa : 'فعال',
      variables: Array.isArray(p?.variables)
        ? p.variables.map(toPatternVarLabel).filter((v: string) => v !== '')
        : [],
    }));

    return { success: true, patterns };
  } catch (err: any) {
    const msg = err?.message || '';
    if (msg.includes('401') || msg.includes('Unauthorized')) {
      return { success: false, message: 'نشست مدیریت منقضی شده است.' };
    }
    return { success: false, message: msg || 'خطا در دریافت پترن‌ها' };
  }
}

export async function setVariantStock(
  sku: string,
  quantity: number
): Promise<boolean> {
  if (!sku || quantity < 0) return false;

  try {
    // ۱. پیدا کردن inventory item با SKU
    const invRes = await adminApiFetch<{
      inventory_items: Array<{ id: string }>;
    }>('/admin/inventory-items', { params: { sku, limit: 1 } });

    const inventoryItemId = invRes.inventory_items?.[0]?.id;
    if (!inventoryItemId) return false;

    // ۲. پیدا کردن اولین stock location
    const locationId = await getDefaultStockLocation();
    if (!locationId) return false;

    // ۳. تنظیم موجودی در location
    await adminApiFetch(
      `/admin/inventory-items/${inventoryItemId}/location-levels`,
      {
        method: 'POST',
        body: JSON.stringify({
          location_id: locationId,
          stocked_quantity: quantity,
        }),
      }
    ).catch(async () => {
      // اگر location-level قبلاً وجود داشت، آپدیتش کن
      await adminApiFetch(
        `/admin/inventory-items/${inventoryItemId}/location-levels/${locationId}`,
        {
          method: 'POST',
          body: JSON.stringify({ stocked_quantity: quantity }),
        }
      );
    });

    return true;
  } catch (e) {
    console.warn('[setVariantStock failed]', sku, e);
    return false;
  }
}

// ─── مقادیر مشخصات فنی (spec-attribute-values) ─────────────────────────────
// همان الگوی `adminApiFetch` موجود برای گروه/شاخصه (spec-attributes-api).

export interface SpecAttributeValue {
  id: string
  attribute_id: string
  value: string
  slug: string
  numeric_value: number | null
  sort_order: number
  created_at: string
  updated_at: string
  deleted_at: string | null
}

export interface SpecAttributeValueListResponse {
  values: SpecAttributeValue[]
  count: number
}

export interface CreateSpecAttributeValuePayload {
  attribute_id: string
  value: string
  slug: string
  numeric_value?: number | null
  sort_order?: number
}

export type UpdateSpecAttributeValuePayload = Partial<
  Omit<CreateSpecAttributeValuePayload, 'attribute_id'>
>

interface SpecAttributeValueResponse {
  value: SpecAttributeValue
}

export async function listSpecAttributeValues(attribute_id: string): Promise<SpecAttributeValue[]> {
  const res = await adminApiFetch<SpecAttributeValueListResponse>(
    '/admin/spec-attribute-values',
    { params: { attribute_id, limit: 100, offset: 0 } }
  )
  return res.values || []
}

export async function createSpecAttributeValue(
  data: CreateSpecAttributeValuePayload
): Promise<SpecAttributeValue> {
  const res = await adminApiFetch<SpecAttributeValueResponse>('/admin/spec-attribute-values', {
    method: 'POST',
    body: JSON.stringify(data),
  })
  return res.value
}

export async function updateSpecAttributeValue(
  id: string,
  data: UpdateSpecAttributeValuePayload
): Promise<SpecAttributeValue> {
  const res = await adminApiFetch<SpecAttributeValueResponse>(
    `/admin/spec-attribute-values/${id}`,
    {
      method: 'PUT',
      body: JSON.stringify(data),
    }
  )
  return res.value
}

export async function deleteSpecAttributeValue(id: string): Promise<{ id: string; deleted: boolean }> {
  return adminApiFetch(`/admin/spec-attribute-values/${id}`, {
    method: 'DELETE',
  })
}

// ─── درخت گروه/شاخصه/مقدار + مقادیر مشخصات یک محصول (phase 4) ─────────────

export type SpecTreeValue = {
  id: string
  value: string
  slug: string
  sort_order: number
  hex_color: string | null
}

export type SpecTreeAttribute = {
  id: string
  name: string
  slug: string
  type: 'text' | 'number' | 'boolean' | 'select' | 'multiselect'
  unit: string | null
  is_filterable: boolean
  values: SpecTreeValue[]
}

export type SpecTreeGroup = {
  group: { id: string; name: string; slug: string }
  attributes: SpecTreeAttribute[]
}

export type ProductSpecValueRow = {
  attribute_id: string
  value_id: string | null
  custom_value: string | null
  numeric_value: number | null
}

/** بارگذاری کل کاتالوگ گروه → شاخصه → مقدار (GET /admin/spec-attributes/tree) */
export async function getSpecAttributesTree(): Promise<SpecTreeGroup[]> {
  return adminApiFetch<SpecTreeGroup[]>('/admin/spec-attributes/tree')
}

/** خواندن مقادیر فعلی مشخصات یک محصول (فقط ردیف‌های فعال) */
export async function getProductSpecValues(productId: string): Promise<ProductSpecValueRow[]> {
  return adminApiFetch<ProductSpecValueRow[]>(
    `/admin/products/${productId}/spec-attribute-values`,
    // no-store: prevents a stale cached GET body (e.g. empty array) from being served
    { cache: 'no-store' as any }
  )
}

/** ذخیره‌ی sync مقادیر مشخصات یک محصول (جاگذاری کامل، نه append) */
export async function saveProductSpecValues(
  productId: string,
  rows: ProductSpecValueRow[]
): Promise<{ updated: boolean }> {
  return adminApiFetch(`/admin/products/${productId}/spec-attribute-values`, {
    method: 'PUT',
    body: JSON.stringify(rows),
  })
}
// ─── Related Products (C5.3) ─────────────────────────────────────────────

export type RelatedMode = 'automatic' | 'manual' | 'hybrid';

export interface RelatedProductSummary {
  id: string;
  title: string;
  thumbnail: string | null;
  handle: string;
  status: string;
}

export interface RelatedTargetEntry {
  product_id: string;
  position: number;
  available: boolean;
  product?: RelatedProductSummary;
}

export interface RelatedState {
  mode: RelatedMode;
  related: RelatedTargetEntry[];
  total: number;
}

/** GET /admin/products/:id/related — mode + ordered manual links. */
export async function getRelatedProductsForProduct(
  productId: string
): Promise<RelatedState> {
  return adminApiFetch<RelatedState>(
    `/admin/products/${encodeURIComponent(productId)}/related`,
    { cache: 'no-store' as any }
  );
}

/**
 * PUT /admin/products/:id/related — full replace of mode + manual links.
 * `selected` are target product ids in the desired order (positions are
 * normalized server-side).
 */
export async function saveRelatedProductsForProduct(
  productId: string,
  mode: RelatedMode,
  selected: string[]
): Promise<RelatedState> {
  return adminApiFetch<RelatedState>(
    `/admin/products/${encodeURIComponent(productId)}/related`,
    {
      method: 'PUT',
      body: JSON.stringify({
        mode,
        related: selected.map((product_id, position) => ({ product_id, position })),
      }),
    }
  );
}

// ─── Content Engine — Pages (CM2-P1, برگه‌ها) ────────────────────────────────
// All calls go through the existing adminApiFetch (Bearer token +
// content-type + 401→login redirect). No new auth logic.

export async function getContentPages(params?: {
  q?: string
  status?: string
  page?: number
  limit?: number
}): Promise<ContentPagesListResponse> {
  return adminApiFetch<ContentPagesListResponse>('/admin/content/pages', {
    params: {
      q: params?.q || undefined,
      status: params?.status || undefined,
      page: params?.page || 1,
      limit: params?.limit || 20,
    },
  })
}

export async function getContentPage(id: string): Promise<{ page: AdminPage }> {
  return adminApiFetch<{ page: AdminPage }>(`/admin/content/pages/${id}`, {
    // no-store: never serve a stale GET body for the form
    cache: 'no-store' as any,
  })
}

export async function validateReactComponentSource(source: string): Promise<{
  ok: boolean
  empty?: boolean
  bytes?: { js: number; css: number }
  compilerVersion?: string | null
  iframes?: number
}> {
  return adminApiFetch('/admin/content/pages/validate', {
    method: 'POST',
    body: JSON.stringify({ source }),
  })
}

export async function createContentPage(payload: PagePayload): Promise<{ page: AdminPage }> {
  return adminApiFetch<{ page: AdminPage }>('/admin/content/pages', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function updateContentPage(
  id: string,
  payload: PagePayload
): Promise<{ page: AdminPage }> {
  return adminApiFetch<{ page: AdminPage }>(`/admin/content/pages/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export async function deleteContentPage(id: string): Promise<{ id: string; deleted: boolean }> {
  return adminApiFetch<{ id: string; deleted: boolean }>(`/admin/content/pages/${id}`, {
    method: 'DELETE',
  })
}

export async function bulkActivateContentPages(ids: string[]): Promise<BulkOperationResult> {
  return adminApiFetch<BulkOperationResult>('/admin/content/pages/bulk/activate', {
    method: 'POST',
    body: JSON.stringify({ ids }),
  })
}

export async function bulkDeactivateContentPages(ids: string[]): Promise<BulkOperationResult> {
  return adminApiFetch<BulkOperationResult>('/admin/content/pages/bulk/deactivate', {
    method: 'POST',
    body: JSON.stringify({ ids }),
  })
}

export async function bulkDeleteContentPages(ids: string[]): Promise<BulkOperationResult> {
  return adminApiFetch<BulkOperationResult>('/admin/content/pages/bulk/delete', {
    method: 'POST',
    body: JSON.stringify({ ids }),
  })
}

// ─── برندها (G34) ─────────────────────────────────────────────
/** One brand row as returned by the G34 admin API. */
export type AdminBrand = {
  id: string
  name: string
  logo_url: string | null
  description: string | null
  /** Latin-kebab slug — NULL = «no dedicated /brands/:slug page». */
  slug: string | null
  is_active: boolean
  /** G45 — ترتیب نمایش در سکشن «برندها» (صفحهٔ اصلی، حالت خودکار). */
  sort_order: number
  created_at: string
  updated_at: string
  deleted_at?: string | null
}

export interface GetBrandsParams {
  limit?: number
  q?: string
  /**
   * G34-Fix — badge count for the «فعال» tab: count of is_active=true,
   * non-deleted brands. Completely independent of `onlyDeleted` (each tab
   * badge comes from its own sub-call with its own filter).
   */
  is_active?: boolean
  /**
   * G34 — «حذف‌شده‌ها» tab: return ONLY soft-deleted brands
   * (`deleted_at IS NOT NULL`) via `only_deleted=true` + `withDeleted`.
   */
  onlyDeleted?: boolean
  /** G29 §3 — cancellation (value is NOT sent as a query param). */
  signal?: AbortSignal
}

export async function getBrands(
  params: GetBrandsParams = {}
): Promise<PaginatedResponse<AdminBrand>> {
  const { q, onlyDeleted, signal } = params
  const response = await adminFetch<{
    brands: AdminBrand[]
    count: number
    page: number
    limit: number
  }>('/admin/brands', {
    q,
    limit: params.limit || 1000,
    ...(typeof params.is_active === 'boolean' ? { is_active: params.is_active ? 'true' : 'false' } : {}),
    ...(onlyDeleted ? { only_deleted: 'true' } : {}),
  }, signal);

  return {
    data: response.brands || [],
    count: response.count || 0,
    offset: (response.page - 1) * response.limit,
    limit: response.limit,
  }
}

export interface CreateBrandPayload {
  name: string
  logo_url?: string | null
  description?: string | null
  slug?: string | null
  is_active?: boolean
  sort_order?: number
}

export interface UpdateBrandPayload {
  name?: string
  logo_url?: string | null
  description?: string | null
  slug?: string | null
  is_active?: boolean
  sort_order?: number
}

export async function createBrand(payload: CreateBrandPayload): Promise<AdminBrand> {
  const res = await adminApiFetch<{ brand: AdminBrand }>('/admin/brands', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  return res.brand
}

/** PATCH — partial update (name / logo / description / slug / is_active). */
export async function updateBrand(id: string, payload: UpdateBrandPayload): Promise<AdminBrand> {
  const res = await adminApiFetch<{ brand: AdminBrand }>(`/admin/brands/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
  return res.brand
}

/** G34 — SOFT delete («حذف نرم»): row moves to the «حذف‌شده‌ها» tab. */
export async function deleteBrand(id: string, signal?: AbortSignal): Promise<void> {
  await adminApiFetch(`/admin/brands/${id}`, { method: 'DELETE', signal })
}

/** G34 — restore a soft-deleted brand (deleted_at = NULL). */
export async function restoreBrand(id: string, signal?: AbortSignal): Promise<void> {
  await adminApiFetch(`/admin/brands/${id}/restore`, { method: 'POST', signal })
}

/**
 * G34 — «حذف دائمی» (irreversible hard delete). The server safety layer
 * refuses anything that is not already soft-deleted («حذف‌شده‌ها» tab only).
 */
export async function permanentlyDeleteBrand(id: string, signal?: AbortSignal): Promise<void> {
  const token = await getValidAdminToken()
  if (!token) {
    redirectToLogin()
    throw new Error('لطفاً دوباره وارد شوید')
  }

  const res = await fetch(`${BACKEND_URL}/admin/brands/${id}/permanent`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
    signal,
  })

  if (res.ok) return

  if (res.status === 401) {
    localStorage.removeItem('medusa_admin_token')
    redirectToLogin()
  }
  const errorData = await res.json().catch(() => ({}))
  throw new Error((errorData as any)?.message || `Admin HTTP ${res.status}`)
}

// ─── Content Engine — Blog (G48) ─────────────────────────────────────────────
// Same contract as the Pages helpers above: every call goes through
// adminApiFetch (Bearer token + content-type + 401→login) — no new auth logic.

export async function getBlogPosts(params?: {
  q?: string
  status?: string
  categoryId?: string;
  page?: number;
  limit?: number;
  /** G48-4 — «حذف‌شده‌ها» tab (withDeleted + deleted_at filter). */
  onlyDeleted?: boolean;
}): Promise<BlogPostsListResponse> {
  return adminApiFetch<BlogPostsListResponse>('/admin/content/blog/posts', {
    params: {
      q: params?.q || undefined,
      status: params?.status || undefined,
      category_id: params?.categoryId || undefined,
      only_deleted: params?.onlyDeleted ? 'true' : undefined,
      page: params?.page || 1,
      limit: params?.limit || 20,
    },
  });
}

export async function getBlogPost(id: string): Promise<{ post: AdminBlogPost }> {
  return adminApiFetch<{ post: AdminBlogPost }>(`/admin/content/blog/posts/${id}`, {
    // no-store: never serve a stale GET body for the form
    cache: 'no-store' as any,
  });
}

export async function createBlogPost(payload: BlogPostPayload): Promise<{ post: AdminBlogPost }> {
  return adminApiFetch<{ post: AdminBlogPost }>('/admin/content/blog/posts', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateBlogPost(
  id: string,
  payload: BlogPostPayload
): Promise<{ post: AdminBlogPost }> {
  return adminApiFetch<{ post: AdminBlogPost }>(`/admin/content/blog/posts/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function deleteBlogPost(id: string): Promise<{ id: string; deleted: boolean }> {
  return adminApiFetch<{ id: string; deleted: boolean }>(`/admin/content/blog/posts/${id}`, {
    method: 'DELETE',
  });
}

export async function getBlogCategories(): Promise<BlogCategoriesListResponse> {
  return adminApiFetch<BlogCategoriesListResponse>('/admin/content/blog/categories', {
    cache: 'no-store' as any,
  });
}

export async function createBlogCategory(
  payload: BlogCategoryPayload
): Promise<{ category: AdminBlogCategory }> {
  return adminApiFetch<{ category: AdminBlogCategory }>('/admin/content/blog/categories', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateBlogCategory(
  id: string,
  payload: Partial<BlogCategoryPayload>
): Promise<{ category: AdminBlogCategory }> {
  return adminApiFetch<{ category: AdminBlogCategory }>(`/admin/content/blog/categories/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function deleteBlogCategory(id: string): Promise<{ id: string; deleted: boolean }> {
  return adminApiFetch<{ id: string; deleted: boolean }>(
    `/admin/content/blog/categories/${id}`,
    { method: 'DELETE' }
  );
}

// ─── G48-4 — bulk / restore / permanent (mirrors the pages bulk contract) ───

export type BlogBulkAction = 'publish' | 'draft' | 'delete' | 'restore' | 'permanent';

export interface BlogBulkResult {
  action: BlogBulkAction;
  success: number;
  failed: Array<{ id: string; error: string }>;
  requested: number;
}

/** One endpoint for all five list operations (server loops + reports per id). */
export async function bulkBlogPosts(
  ids: string[],
  action: BlogBulkAction
): Promise<BlogBulkResult> {
  return adminApiFetch<BlogBulkResult>('/admin/content/blog/posts/bulk', {
    method: 'POST',
    body: JSON.stringify({ ids, action }),
  });
}

export async function restoreBlogPost(id: string): Promise<{ id: string; restored: boolean }> {
  return adminApiFetch<{ id: string; restored: boolean }>(
    `/admin/content/blog/posts/${id}/restore`,
    { method: 'POST' }
  );
}

/**
 * Irreversible. The SERVER refuses live rows (400 not_soft_deleted), so this is
 * only reachable from the «حذف‌شده‌ها» tab.
 */
export async function permanentlyDeleteBlogPost(
  id: string
): Promise<{ id: string; permanent: boolean }> {
  return adminApiFetch<{ id: string; permanent: boolean }>(
    `/admin/content/blog/posts/${id}/permanent`,
    { method: 'DELETE' }
  );
}

