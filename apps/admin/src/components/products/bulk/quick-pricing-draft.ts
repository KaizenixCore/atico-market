/**
 * G61-S4c-B2e-7 — quick Tab 2 → post-create pricing bridge.
 *
 * The QuickTabPricing keeps ONE cost row (the OFFICIAL CostFormRow shape) in its
 * own compact form. While the quick modal creates a product there is no id yet,
 * so the SAME persist path as the edit page (putProductPricing / applyPricing)
 * cannot run from inside the tab. This tiny module-level slot carries the row to
 * NewProductPage's submit, which PUTs + applies it right after createProduct —
 * so a quick-created product opens on the edit page with IDENTICAL cost values
 * and the same engine summary. Pure plumbing: no math, no SQL, no new fields.
 */
import type { CostFormRow } from '@/components/products/ProductCostPricingTab';

let draftRow: CostFormRow | null = null;

/** The quick tab publishes its live row here on every change. */
export function setQuickPricingDraft(row: CostFormRow | null): void {
  draftRow = row;
}

/** Read the latest row without consuming it. */
export function getQuickPricingDraft(): CostFormRow | null {
  return draftRow;
}

/** Read-and-clear — the product submit calls this exactly once per save. */
export function takeQuickPricingDraft(): CostFormRow | null {
  const d = draftRow;
  draftRow = null;
  return d;
}