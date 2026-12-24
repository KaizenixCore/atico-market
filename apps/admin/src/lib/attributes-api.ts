import { adminApiFetch } from './medusa-client'

// ─── Types ───────────────────────────────────────────────────────────────

export type AttributeDisplayType = 'text' | 'color' | 'image' | 'dropdown'

export interface ProductAttribute {
  id: string
  name: string
  slug: string
  display_type: AttributeDisplayType
  sort_order: number
  is_active: boolean
  created_at: string
  updated_at: string
  deleted_at: string | null
  values?: ProductAttributeValue[]
}

export interface ProductAttributeValue {
  id: string
  attribute_id: string
  value: string
  slug: string
  color_hex: string | null
  image_url: string | null
  sort_order: number
  is_active: boolean
  created_at: string
  updated_at: string
  deleted_at: string | null
}

export interface AttributeListParams {
  limit?: number
  offset?: number
  q?: string
  is_active?: boolean
  display_type?: AttributeDisplayType
  product_id?: string
}

export interface AttributeListResponse {
  product_attributes: ProductAttribute[]
  count: number
  limit: number
  offset: number
}

export interface AttributeValueListParams {
  limit?: number
  offset?: number
  q?: string
  is_active?: boolean
}

export interface AttributeValueListResponse {
  product_attribute_values: ProductAttributeValue[]
  count: number
  limit: number
  offset: number
}

export interface CreateAttributePayload {
  name: string
  slug: string
  display_type?: AttributeDisplayType
  sort_order?: number
  is_active?: boolean
}

export type UpdateAttributePayload = Partial<CreateAttributePayload>

export interface CreateValuePayload {
  value: string
  slug: string
  color_hex?: string
  image_url?: string
  sort_order?: number
  is_active?: boolean
}

export type UpdateValuePayload = Partial<CreateValuePayload>

interface AttributeResponse {
  product_attribute: ProductAttribute
}

interface ValueResponse {
  product_attribute_value: ProductAttributeValue
}

// ─── Attribute CRUD ──────────────────────────────────────────────────────

export async function listAttributes(
  params: AttributeListParams = {}
): Promise<AttributeListResponse> {
  return adminApiFetch<AttributeListResponse>('/admin/product-attributes', {
    params: {
      limit: params.limit ?? 20,
      offset: params.offset ?? 0,
      q: params.q,
      is_active: params.is_active === undefined ? undefined : String(params.is_active),
      display_type: params.display_type,
      product_id: params.product_id,
    },
  })
}

export async function getAttribute(id: string): Promise<ProductAttribute> {
  const res = await adminApiFetch<AttributeResponse>(`/admin/product-attributes/${id}`)
  return res.product_attribute
}

export async function createAttribute(
  payload: CreateAttributePayload
): Promise<ProductAttribute> {
  const res = await adminApiFetch<AttributeResponse>('/admin/product-attributes', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  return res.product_attribute
}

export async function updateAttribute(
  id: string,
  payload: UpdateAttributePayload
): Promise<ProductAttribute> {
  const res = await adminApiFetch<AttributeResponse>(`/admin/product-attributes/${id}`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  return res.product_attribute
}

export async function deleteAttribute(id: string): Promise<{ id: string; deleted: boolean }> {
  return adminApiFetch(`/admin/product-attributes/${id}`, {
    method: 'DELETE',
  })
}

// ─── Value CRUD ──────────────────────────────────────────────────────────

export async function listAttributeValues(
  attributeId: string,
  params: AttributeValueListParams = {}
): Promise<AttributeValueListResponse> {
  return adminApiFetch<AttributeValueListResponse>(
    `/admin/product-attributes/${attributeId}/values`,
    {
      params: {
        limit: params.limit ?? 20,
        offset: params.offset ?? 0,
        q: params.q,
        is_active: params.is_active === undefined ? undefined : String(params.is_active),
      },
    }
  )
}

export async function createAttributeValue(
  attributeId: string,
  payload: CreateValuePayload
): Promise<ProductAttributeValue> {
  const res = await adminApiFetch<ValueResponse>(
    `/admin/product-attributes/${attributeId}/values`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  )
  return res.product_attribute_value
}

export async function updateAttributeValue(
  attributeId: string,
  valueId: string,
  payload: UpdateValuePayload
): Promise<ProductAttributeValue> {
  const res = await adminApiFetch<ValueResponse>(
    `/admin/product-attributes/${attributeId}/values/${valueId}`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  )
  return res.product_attribute_value
}

export async function deleteAttributeValue(
  attributeId: string,
  valueId: string
): Promise<{ id: string; deleted: boolean }> {
  return adminApiFetch(`/admin/product-attributes/${attributeId}/values/${valueId}`, {
    method: 'DELETE',
  })
}

// ─── Product <-> Attribute Link ──────────────────────────────────────────

export async function linkAttributeToProduct(
  attributeId: string,
  productIds: string[]
): Promise<{ linked: number }> {
  return adminApiFetch(`/admin/product-attributes/${attributeId}/link`, {
    method: 'POST',
    body: JSON.stringify({ product_ids: productIds }),
  })
}

export async function unlinkAttributeFromProduct(
  attributeId: string,
  productId: string
): Promise<{ unlinked: boolean }> {
  return adminApiFetch(
    `/admin/product-attributes/${attributeId}/link?product_id=${encodeURIComponent(productId)}`,
    { method: 'DELETE' }
  )
}
