/**
 * G61-S4a — Bulk Product Table: DRY-RUN client + re-export of the pure core
 * (lib/bulk-table-core.ts).
 *
 * HARD RULES enforced by construction:
 *   • The client ONLY issues POST to /admin/bulk-products/product and
 *     /admin/bulk-products/cost with `dry_run=1`, plus the read-only
 *     POST /admin/bulk-products/view. There is no apply=1 and no non-dry
 *     product/cost POST anywhere in this file (grep gate).
 *
 * G61-S4c-B2e-9a — «ذخیره و اعمال» (S4b) enables ONE write path: the EXISTING
 * cost route's `apply=1` mode (bulkCostApply below). Product fields are saved
 * through the EXISTING single-product endpoint POST /admin/products/:id with
 * the 8j-confirmed `categories:[{id}]` shape (see bulk-save-core.ts). No new
 * endpoint is introduced.
 */
import { adminApiFetch } from '@/lib/medusa-client';

export * from './bulk-table-core';
export type { BulkProductView } from './bulk-table-core';
import type {
  BulkCostPayloadRow,
  BulkProductPayloadRow,
  BulkViewResponse,
  DryRunCostResponse,
  DryRunProductResponse,
} from './bulk-table-core';

/** POST /admin/bulk-products/view — read-only bulk read (limit <= 500). */
export async function fetchBulkView(body: {
  ids?: string[]; limit?: number; offset?: number; q?: string; status?: string;
}): Promise<BulkViewResponse> {
  return adminApiFetch<BulkViewResponse>('/admin/bulk-products/view', {
    method: 'POST',
    body: JSON.stringify({
      ...(body.ids && body.ids.length > 0 ? { ids: body.ids } : {}),
      ...(body.limit !== undefined ? { limit: body.limit } : {}),
      ...(body.offset !== undefined ? { offset: body.offset } : {}),
      ...(body.q ? { q: body.q } : {}),
      ...(body.status ? { status: body.status } : {}),
    }),
  });
}

/** POST /admin/bulk-products/product?dry_run=1 — validate, ZERO writes. */
export async function bulkProductDryRun(
  rows: BulkProductPayloadRow[]
): Promise<DryRunProductResponse> {
  return adminApiFetch<DryRunProductResponse>('/admin/bulk-products/product', {
    method: 'POST',
    params: { dry_run: '1' },
    body: JSON.stringify({ rows }),
  });
}

/** POST /admin/bulk-products/cost?dry_run=1 — validate, ZERO writes. */
export async function bulkCostDryRun(
  rows: BulkCostPayloadRow[]
): Promise<DryRunCostResponse> {
  return adminApiFetch<DryRunCostResponse>('/admin/bulk-products/cost', {
    method: 'POST',
    params: { dry_run: '1' },
    body: JSON.stringify({ rows }),
  });
}

/** G61-S4c-B2e-9a — POST /admin/bulk-products/cost?apply=1 (EXISTING G61-S3
 *  write mode): save cost rows AND apply the computed prices per product. */
export interface BulkCostApplyRow {
  product_id: string;
  list_toman: number | null;
  sale_toman?: number | null;
}
export interface BulkCostApplyResponse {
  dry_run: false;
  apply: true;
  requested: number;
  applied: BulkCostApplyRow[];
  failed: Array<{ product_id: string; code: string; message: string }>;
}

export async function bulkCostApply(
  rows: BulkCostPayloadRow[]
): Promise<BulkCostApplyResponse> {
  return adminApiFetch<BulkCostApplyResponse>('/admin/bulk-products/cost', {
    method: 'POST',
    params: { apply: '1' },
    body: JSON.stringify({ rows }),
  });
}
