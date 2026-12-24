/**
 * G61-S4c-B2e-9c — PURE helpers for the bulk edit table.
 * Zero imports → unit-testable with plain tsc (same toolchain as bulk-table-core).
 */

/** «وضعیت موجودی» — the SAME enum the ProductForm InventoryBadge uses. */
export type StockStatus = 'in_stock' | 'out_of_stock' | 'preorder';

export interface StockStatusInput {
  manage_inventory?: boolean | null;
  /** the field the ProductForm reads: variant.inventory_quantity (bulk view: stock.stocked_quantity). */
  inventory_quantity?: number | null;
  allow_backorder?: boolean | null;
}

/**
 * EXACTLY the ProductForm InventoryBadge semantics:
 *   manage_inventory=false  → 'in_stock'    (form: «نامحدود»)
 *   quantity > 0            → 'in_stock'    (form: «N عدد»)
 *   quantity <= 0 + backorder → 'preorder'  (form: «پیش‌سفارش»)
 *   quantity <= 0           → 'out_of_stock' (form: «ناموجود»)
 *   quantity UNKNOWN        → null          (render «—»; NEVER default «ناموجود»)
 */
export function resolveStockStatus(input: StockStatusInput): StockStatus | null {
  if (input.manage_inventory === false) return 'in_stock';
  const qty = input.inventory_quantity;
  if (qty === null || qty === undefined) return null;
  if (qty <= 0) return input.allow_backorder === true ? 'preorder' : 'out_of_stock';
  return 'in_stock';
}

/**
 * Stable React key for the quick modal's inner form — one key per real product,
 * so switching productId never reuses a previous product's cached form state.
 */
export function quickEditFormKey(mode: 'create' | 'edit', productId?: string | null): string {
  return mode === 'edit' && productId ? productId : 'create';
}

/** Product id the quick modal must load in edit mode (null while create). */
export function resolveEditProductId(mode: 'create' | 'edit', productId?: string | null): string | null {
  return mode === 'edit' ? (productId ?? null) : null;
}