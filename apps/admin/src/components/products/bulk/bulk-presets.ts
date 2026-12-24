/**
 * G61-S4b — column PRESETS (tabs), short headers, tooltips and the fixed
 * <colgroup> widths for the bulk table.
 *
 * UI-ONLY module: nothing here touches payloads, dirty state, dry-run calls or
 * pricing logic (the S4a.1 dry-run contract stays untouched). Presets are keyed
 * by column KEY because lib/bulk-table-core.ts (and its 15 unit tests) is frozen
 * for this slice — adding a 4th ColumnGroup would have changed core.
 */
import { BULK_COLUMNS, type BulkColumnDef, type ColumnGroup } from '@/lib/bulk-table';

export type ColumnPresetId = 'basic' | 'price' | 'content' | 'attrs';

// ── G61-S4c-B2e-9b-fix — display-only columns (table display layer only) ──
/** SKU / stock fields are real view-payload fields but NOT 9a-editable keys. */
export type DisplayColumnKey = 'sku' | 'inventory_quantity' | 'manage_inventory' | 'stock_status';

export interface DisplayColumnDef {
  key: BulkColumnDef['key'] | DisplayColumnKey;
  label: string;
  group: ColumnGroup;
  kind: BulkColumnDef['kind'] | 'readonly';
}

/** Column as shown by the bulk table: real editable fields + display-only ones. */
export type TableColumnDef = BulkColumnDef | DisplayColumnDef;

/** Columns shown in the bulk table, EXACTLY mirroring the product creation
 *  form: خرید → حمل → حالت قیمت‌گذاری → سود → رند → فروش ویژه → SKU/موجودی/
 *  مدیریت موجودی/وضعیت موجودی. Removed from display (no creation-form field):
 *  قیمت لیست، سود ثابت، سود ویژه ثابت، تخفیف، قیمت ویژه، برند/دسته/وضعیت/متا.
 *  «تصویر و نام» and «ویرایش» are the FIXED sticky columns and are not listed. */
const displayByKey = (key: BulkColumnDef['key']) => BULK_COLUMNS.find((c) => c.key === key)!;

export const BULK_DISPLAY_COLUMNS: TableColumnDef[] = [
  displayByKey('supplier_id'),
  displayByKey('supplier_cost_toman'),
  displayByKey('shipping_cost_toman'),
  displayByKey('pricing_mode'),
  displayByKey('profit_percent'),
  displayByKey('special_profit_percent'),
  displayByKey('rounding'),
  displayByKey('sale_enabled'),
  { key: 'sku', label: 'SKU', group: 'identity', kind: 'readonly' },
  { key: 'inventory_quantity', label: 'موجودی', group: 'identity', kind: 'readonly' },
  { key: 'manage_inventory', label: 'مدیریت موجودی', group: 'identity', kind: 'readonly' },
  { key: 'stock_status', label: 'وضعیت موجودی', group: 'identity', kind: 'readonly' },
];

/** Default: ALL allowed columns visible (exactly like the creation form). */
export const DEFAULT_VISIBLE_KEYS: string[] = BULK_DISPLAY_COLUMNS.map((c) => c.key);

/** What each preset TAB selects (only keys allowed in BULK_DISPLAY_COLUMNS). */
export const PRESET_DISPLAY_KEYS: Record<ColumnPresetId, string[]> = {
  basic: ['supplier_id', 'sku', 'inventory_quantity', 'manage_inventory', 'stock_status'],
  price: [
    'supplier_cost_toman', 'shipping_cost_toman', 'pricing_mode', 'profit_percent',
    'special_profit_percent', 'rounding', 'sale_enabled',
  ],
  content: [],
  attrs: [],
};

/** Short Persian header per column KEY (max two words, no « · », no tech copy). */
export const HEADER_BY_KEY: Record<string, string> = {
  title: 'عنوان',
  status: 'وضعیت',
  brand_id: 'برند',
  supplier_id: 'تامین‌کننده',
  category_ids: 'دسته',
  short_description: 'توضیح کوتاه',
  meta_title: 'عنوان متا',
  meta_description: 'توضیح متا',
  pricing_mode: 'حالت قیمت‌گذاری',
  supplier_cost_toman: 'قیمت خرید',
  shipping_cost_toman: 'هزینه حمل',
  profit_percent: 'سود فروش',
  profit_fixed_toman: 'سود ثابت',
  special_profit_percent: 'سود فروش ویژه',
  special_profit_fixed_toman: 'سود ویژه ثابت',
  rounding: 'رند کردن',
  sale_enabled: 'فروش ویژه',
  price_list: 'قیمت لیست',
  price_special: 'قیمت ویژه',
  price_discount: 'تخفیف',
  sale_starts_at: 'شروع تخفیف',
  sale_ends_at: 'پایان تخفیف',
  sku: 'SKU',
  inventory_quantity: 'موجودی',
  manage_inventory: 'مدیریت موجودی',
  stock_status: 'وضعیت موجودی',
};

export const headerOf = (col: TableColumnDef): string => HEADER_BY_KEY[col.key] ?? col.label;

/** Technical note per column KEY — rendered ONLY inside the ⓘ tooltip (change #3). */
export const HINT_BY_KEY: Record<string, string> = {
  title: 'عنوان محصول؛ نامی که در فروشگاه نمایش داده می‌شود',
  status: 'وضعیت انتشار: پیش‌نویس، پیشنهادی، منتشرشده، ردشده یا بایگانی',
  brand_id: 'برند محصول از فهرست برندهای فعال',
  supplier_id: 'تامین‌کننده‌ای که این کالا از او خریداری می‌شود',
  category_ids: 'دسته‌بندی‌های محصول در درخت دسته‌ها (چند انتخابی)',
  short_description: 'توضیح کوتاه محصول؛ حداکثر ۲۰۰۰ کاراکتر',
  meta_title: 'عنوان متا برای موتورهای جست‌وجو؛ حداکثر ۳۰۰ کاراکتر',
  meta_description: 'توضیحات متا برای موتورهای جست‌وجو؛ حداکثر ۶۰۰ کاراکتر',
  pricing_mode: 'خودکار: قیمت از فرمول سود ساخته می‌شود — دستی: قیمت ثابت است و با ذخیرهٔ گروهی تغییر نمی‌کند',
  supplier_cost_toman: 'قیمت خرید از تامین‌کننده، به تومان',
  shipping_cost_toman: 'هزینهٔ حمل هر واحد، به تومان',
  profit_percent: 'درصد سود روی قیمت خرید (حالت خودکار)',
  profit_fixed_toman: 'مبلغ سود ثابت، به تومان',
  special_profit_percent: 'درصد سود ویژه برای قیمت حراج',
  special_profit_fixed_toman: 'مبلغ سود ویژهٔ ثابت، به تومان',
  rounding: 'گام رند کردن قیمت محاسبه‌شده؛ پیش‌فرض ۱۰۰۰ تومان',
  sale_enabled: 'فعال بودن فروش ویژه و پنجرهٔ تخفیف',
  price_list: 'قیمت لیست محاسبه‌شده روی سرور — فقط نمایش',
  price_special: 'قیمت ویژهٔ محاسبه‌شده روی سرور — فقط نمایش',
  price_discount: 'درصد تخفیف محاسبه‌شده روی سرور — فقط نمایش',
  sale_starts_at: 'آغاز پنجرهٔ تخفیف (تاریخ شمسی)',
  sale_ends_at: 'پایان پنجرهٔ تخفیف (تاریخ شمسی)',
  sku: 'کد یکتای محصول (SKU) — از اولین واریانت محصول',
  inventory_quantity: 'موجودی انبار اولین واریانت (stocked_quantity)',
  manage_inventory: 'مدیریت موجودی انبار برای اولین واریانت',
  stock_status: 'وضعیت موجودی — از متادیتای محصول',
};

export interface ColumnPreset {
  id: ColumnPresetId;
  label: string;
  hint: string;
  keys: string[];
}

export const PRESETS: ColumnPreset[] = [
  {
    id: 'basic',
    label: 'پایه',
    hint: 'ستون‌های پایه: وضعیت، برند، دسته، تامین‌کننده و موجودی',
    keys: ['status', 'brand_id', 'category_ids', 'supplier_id'],
  },
  {
    id: 'price',
    label: 'قیمت و هزینه',
    hint: 'قیمت خرید، حمل، سود، قیمت لیست و ویژه و حالت قیمت‌گذاری',
    keys: [
      'pricing_mode', 'supplier_cost_toman', 'shipping_cost_toman',
      'profit_percent', 'profit_fixed_toman',
      'special_profit_percent', 'special_profit_fixed_toman',
      'price_list', 'price_special', 'price_discount', 'sale_enabled', 'rounding',
    ],
  },
  {
    id: 'content',
    label: 'محتوا و سئو',
    hint: 'متون کوتاه و متا؛ پیش‌نمایش یک‌خطی با شمارندهٔ کاراکتر',
    keys: ['short_description', 'meta_title', 'meta_description'],
  },
  {
    id: 'attrs',
    label: 'ویژگی‌ها و برچسب',
    hint: 'برند، تامین‌کننده، وضعیت و بازهٔ زمانی تخفیف',
    keys: ['supplier_id', 'brand_id', 'status', 'sale_starts_at', 'sale_ends_at'],
  },
];

/** Tab order above the table. */
export const PRESET_ORDER: ColumnPresetId[] = ['basic', 'price', 'content', 'attrs'];

/** Default visible preset = NONE → the per-column «ستون‌ها» picker rules
 *  (all creation-form columns shown) unless the user picks a tab. */
export const DEFAULT_PRESETS: ColumnPresetId[] = [];

const PRESET_KEYS: Record<string, string[]> = PRESETS.reduce(
  (acc, p) => {
    acc[p.id] = p.keys;
    return acc;
  },
  {} as Record<string, string[]>
);

/** Visible when one of the active presets lists it, else the manual picker decides. */
export function isVisible(
  col: BulkColumnDef,
  activePresets: ColumnPresetId[],
  manual: Record<ColumnGroup, boolean>
): boolean {
  if (activePresets.length > 0) {
    return activePresets.some((id) => (PRESET_KEYS[id] ?? []).indexOf(col.key) !== -1);
  }
  return manual[col.group] !== false;
}

/** Fixed <colgroup> widths (px) under `table-layout: fixed` (change #1). */
export const COL_WIDTH: Record<string, number> = {
  title: 268,
  status: 92,
  brand_id: 120,
  category_ids: 168,
  supplier_id: 148,
  short_description: 184,
  meta_title: 172,
  meta_description: 184,
  pricing_mode: 116,
  supplier_cost_toman: 112,
  shipping_cost_toman: 100,
  profit_percent: 84,
  profit_fixed_toman: 108,
  special_profit_percent: 92,
  special_profit_fixed_toman: 116,
  rounding: 96,
  sale_enabled: 96,
  price_list: 128,
  price_special: 128,
  price_discount: 84,
  sale_starts_at: 108,
  sale_ends_at: 108,
  sku: 110,
  inventory_quantity: 84,
  manage_inventory: 108,
  stock_status: 96,
};

export const PRODUCT_COL_WIDTH = 268;
export const ACTIONS_COL_WIDTH = 56;
export const FIXED_COL_WIDTH = 132;

export const widthOf = (key: string): number => COL_WIDTH[key] ?? FIXED_COL_WIDTH;

/** Row heights: normal / «متراکم» (change #1). */
export const ROW_HEIGHT = { normal: 56, dense: 44 } as const;

/** Columns rendered with tabular-nums + a small «تومان» unit under the number. */
export const NUMERIC_KEYS: string[] = [
  'supplier_cost_toman', 'shipping_cost_toman', 'profit_percent', 'profit_fixed_toman',
  'special_profit_percent', 'special_profit_fixed_toman', 'rounding',
  'price_list', 'price_special', 'price_discount',
];

export const isNumericKey = (key: string): boolean => NUMERIC_KEYS.indexOf(key) !== -1;

/** Character limits for the long-text drawer (mirrors the inline editor limits). */
export const CONTENT_LIMITS: Record<string, number> = {
  short_description: 2000,
  meta_title: 300,
  meta_description: 600,
};

/** Shared 36px-tall toolbar controls (change #6: one aligned row). */
export const TOOLBAR_BTN =
  'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-white px-3 text-xs font-bold text-slate-600 ring-1 ring-slate-200 transition-colors hover:text-indigo-600 hover:ring-indigo-200 disabled:opacity-40';

export const TOOLBAR_CHIP =
  'h-9 shrink-0 rounded-xl bg-slate-100 px-2.5 text-xs font-bold text-slate-600 outline-none';