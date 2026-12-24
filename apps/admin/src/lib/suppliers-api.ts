import { adminApiFetch } from './medusa-client'

/**
 * G60-B — typed admin client for /admin/suppliers/* (backend contract mirrored
 * from apps/backend/src/api/admin/suppliers/* — field names are never invented).
 * ADMIN-ONLY routes; there is no /store counterpart.
 */

export interface SupplierRow {
  id: string
  name: string
  phone: string | null
  address: string | null
  notes: string | null
  is_active: boolean
  deleted_at: string | null
}

export type SupplierStatus = 'active' | 'archived' | 'all'

export interface SupplierListParams {
  q?: string
  status?: SupplierStatus
  page?: number
  pageSize?: number
}

export interface SupplierListResponse {
  suppliers: SupplierRow[]
  count: number
  page: number
  pageSize: number
  totalPages: number
}

export interface SupplierPayload {
  name: string
  phone?: string | null
  address?: string | null
  notes?: string | null
  is_active?: boolean
}

export interface SupplierProductItem {
  product_id: string
  title: string | null
}

export interface SupplierProductsResponse {
  supplier: SupplierRow
  products: SupplierProductItem[]
  count: number
  page: number
  pageSize: number
  totalPages: number
}

export interface SupplierPurchaseItem {
  id: string
  supplier_id: string
  variant_id: string
  quantity: number
  unit_cost_toman: number | null
  purchased_at: string | null
  invoice_no: string | null
  notes: string | null
}

export interface PurchaseTotals {
  purchase_count: number
  total_quantity: number
  total_amount_toman: number
  last_purchased_at: string | null
  last_unit_cost_toman: number | null
}

export interface SupplierPurchasesResponse {
  supplier: SupplierRow
  purchases: SupplierPurchaseItem[]
  count: number
  page: number
  pageSize: number
  totalPages: number
  totals: PurchaseTotals
}

/** GET /admin/suppliers — server-side q/status/pagination (pageSize max 50). */
export async function listSuppliers(params: SupplierListParams = {}) {
  return adminApiFetch<SupplierListResponse>('/admin/suppliers', {
    params: {
      q: params.q || undefined,
      status: params.status || 'active',
      page: params.page ?? 1,
      pageSize: params.pageSize ?? 20,
    },
  })
}

export async function createSupplier(data: SupplierPayload) {
  return adminApiFetch<{ supplier: SupplierRow }>('/admin/suppliers', {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export async function getSupplier(id: string) {
  return adminApiFetch<{ supplier: SupplierRow }>(
    `/admin/suppliers/${encodeURIComponent(id)}`
  )
}

export async function updateSupplier(id: string, data: Partial<SupplierPayload>) {
  return adminApiFetch<{ supplier: SupplierRow }>(
    `/admin/suppliers/${encodeURIComponent(id)}`,
    { method: 'PATCH', body: JSON.stringify(data) }
  )
}

/** Archive (soft delete, deleted_at) / restore. */
export async function archiveSupplier(id: string, archived: boolean) {
  return adminApiFetch<{ supplier: SupplierRow; archived: boolean; changed: boolean }>(
    `/admin/suppliers/${encodeURIComponent(id)}/archive`,
    { method: 'POST', body: JSON.stringify({ archived }) }
  )
}

/**
 * HARD delete (permanent). Referenced suppliers come back as a 409 whose
 * `reason`/`count` are attached to the thrown error by adminApiFetch.
 */
export async function deleteSupplier(id: string) {
  return adminApiFetch<{ id: string; name: string; permanent: boolean }>(
    `/admin/suppliers/${encodeURIComponent(id)}`,
    { method: 'DELETE' }
  )
}

export async function listSupplierProducts(id: string, page = 1, pageSize = 50) {
  return adminApiFetch<SupplierProductsResponse>(
    `/admin/suppliers/${encodeURIComponent(id)}/products`,
    { params: { page, pageSize } }
  )
}

export async function listSupplierPurchases(id: string, page = 1, pageSize = 50) {
  return adminApiFetch<SupplierPurchasesResponse>(
    `/admin/suppliers/${encodeURIComponent(id)}/purchases`,
    { params: { page, pageSize } }
  )
}
