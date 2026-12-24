import { adminApiFetch } from './medusa-client'

// ─── Types ───────────────────────────────────────────────────────────────

export type SpecAttributeType = 'select' | 'multiselect' | 'text' | 'number' | 'boolean'

export interface SpecAttributeGroup {
  id: string
  name: string
  slug: string
  sort_order: number
  created_at: string
  updated_at: string
  deleted_at: string | null
}

export interface SpecAttribute {
  id: string
  group_id: string | null
  name: string
  slug: string
  type: SpecAttributeType
  unit: string | null
  is_filterable: boolean
  is_visible: boolean
  sort_order: number
  metadata: Record<string, unknown> | null
  created_at: string
  updated_at: string
  deleted_at: string | null
}

export interface SpecAttributeGroupListResponse {
  groups: SpecAttributeGroup[]
  count: number
}

export interface SpecAttributeListResponse {
  attributes: SpecAttribute[]
  count: number
}

export interface CreateGroupPayload {
  name: string
  slug: string
  sort_order?: number
}

export type UpdateGroupPayload = Partial<CreateGroupPayload>

export interface CreateAttributePayload {
  group_id: string
  name: string
  slug: string
  type: SpecAttributeType
  unit?: string | null
  is_filterable?: boolean
  is_visible?: boolean
  sort_order?: number
}

export type UpdateAttributePayload = Partial<CreateAttributePayload>

interface GroupResponse {
  group: SpecAttributeGroup
}

interface AttributeResponse {
  attribute: SpecAttribute
}

// ─── Group CRUD ──────────────────────────────────────────────────────────

export async function listSpecAttributeGroups(
  params: { q?: string; limit?: number; offset?: number } = {}
): Promise<SpecAttributeGroupListResponse> {
  return adminApiFetch<SpecAttributeGroupListResponse>('/admin/spec-attribute-groups', {
    params: {
      q: params.q,
      limit: params.limit ?? 100,
      offset: params.offset ?? 0,
    },
  })
}

export async function createSpecAttributeGroup(
  payload: CreateGroupPayload
): Promise<SpecAttributeGroup> {
  const res = await adminApiFetch<GroupResponse>('/admin/spec-attribute-groups', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  return res.group
}

export async function updateSpecAttributeGroup(
  id: string,
  payload: UpdateGroupPayload
): Promise<SpecAttributeGroup> {
  const res = await adminApiFetch<GroupResponse>(`/admin/spec-attribute-groups/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
  return res.group
}

export async function deleteSpecAttributeGroup(id: string): Promise<{ id: string; deleted: boolean }> {
  return adminApiFetch(`/admin/spec-attribute-groups/${id}`, {
    method: 'DELETE',
  })
}

// ─── Attribute CRUD ──────────────────────────────────────────────────────

export async function listSpecAttributes(
  params: { group_id?: string; q?: string; limit?: number; offset?: number } = {}
): Promise<SpecAttributeListResponse> {
  return adminApiFetch<SpecAttributeListResponse>('/admin/spec-attributes', {
    params: {
      group_id: params.group_id,
      q: params.q,
      limit: params.limit ?? 100,
      offset: params.offset ?? 0,
    },
  })
}

export async function createSpecAttribute(
  payload: CreateAttributePayload
): Promise<SpecAttribute> {
  const res = await adminApiFetch<AttributeResponse>('/admin/spec-attributes', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  return res.attribute
}

export async function updateSpecAttribute(
  id: string,
  payload: UpdateAttributePayload
): Promise<SpecAttribute> {
  const res = await adminApiFetch<AttributeResponse>(`/admin/spec-attributes/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
  return res.attribute
}

export async function deleteSpecAttribute(id: string): Promise<{ id: string; deleted: boolean }> {
  return adminApiFetch(`/admin/spec-attributes/${id}`, {
    method: 'DELETE',
  })
}