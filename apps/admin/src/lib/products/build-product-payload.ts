/**
 * G61-S4c-B2d-B3 — SHARED product payload builders.
 *
 * `buildSimpleProductPayload` used to live inside `NewProductPage.tsx`. It is
 * moved here VERBATIM (zero behaviour change) so the new Quick-Create modal and
 * the full form produce byte-identical payloads from the same input. The full
 * form imports it from here instead of defining its own copy.
 */
/** Injected so this module stays dependency-free (unit-testable with plain tsc). */
export interface ProductPayloadDeps {
  rialOf: (toman: number | string) => number;
  regionId: string;
}

/** Normalise an optional inventory quantity. Kept local (module-private). */
function normalizeInventoryQuantity(manageInventory: boolean, quantity?: string): number | undefined {
  if (!manageInventory) return undefined;
  if (quantity === undefined || quantity === null || quantity.toString().trim() === '') {
    return undefined;
  }
  const qty = Number(quantity);
  if (isNaN(qty) || qty < 0) return 0;
  return qty;
}

/**
 * The single-variant ("ساده") product payload: options + one default variant
 * with price / sku / inventory. Moved verbatim from NewProductPage.
 */
export function buildSimpleProductPayload(values: any, deps: ProductPayloadDeps) {
  const priceToman = Number(values.price_toman || 0);
  const rialAmount = deps.rialOf(priceToman);
  const prices = rialAmount > 0
    ? [{ currency_code: 'irr' as const, amount: rialAmount, region_id: deps.regionId }]
    : undefined;
  const options = [{ title: 'نوع', values: ['پیش‌فرض'] }];
  const manageInventory = values.manage_inventory ?? true;
  const inventoryQuantity = normalizeInventoryQuantity(manageInventory, values.inventory_quantity);
  const variants: Record<string, any> = {
    title: 'پیش‌فرض', sku: values.sku?.trim() || undefined,
    manage_inventory: manageInventory, allow_backorder: values.allow_backorder ?? false,
    options: { 'نوع': 'پیش‌فرض' },
  };
  if (inventoryQuantity !== undefined) {
    variants.inventory_quantity = inventoryQuantity;
  }
  if (prices) {
    variants.prices = prices;
  }
  return { options, variants: [variants] };
}