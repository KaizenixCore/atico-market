import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { SPEC_ATTRIBUTES_MODULE } from "../../../../modules/spec-attributes"

const VALID_TYPES = ["select", "multiselect", "text", "number", "boolean"]

/**
 * PUT /admin/spec-attributes/:id
 *
 * Partial update. Body supports any subset of:
 * { group_id, name, slug, type, unit, is_filterable, is_visible, sort_order, metadata }
 *
 * Validation:
 *  - if is_filterable is being set true, validateSpecAttribute is called
 *  - if group_id provided, it must reference an active group
 */
export async function PUT(req: MedusaRequest, res: MedusaResponse) {
  const id = req.params.id as string
  const body = (req.body || {}) as Record<string, unknown>

  if (!id) {
    return res.status(400).json({ message: "id is required" })
  }

  const updateData: Record<string, unknown> = {}
  if (typeof body.name === "string") updateData.name = body.name.trim()
  if (typeof body.slug === "string") updateData.slug = body.slug.trim()
  if (typeof body.type === "string") updateData.type = body.type
  if (typeof body.unit === "string") updateData.unit = body.unit
  if (typeof body.is_filterable === "boolean") updateData.is_filterable = body.is_filterable
  if (typeof body.is_visible === "boolean") updateData.is_visible = body.is_visible
  if (typeof body.sort_order === "number") updateData.sort_order = body.sort_order
  if (body.metadata !== undefined) updateData.metadata = body.metadata
  if (typeof body.group_id === "string") updateData.group_id = body.group_id

  if (Object.keys(updateData).length === 0) {
    return res.status(400).json({ message: "No valid fields to update" })
  }

  if (updateData.type !== undefined && !VALID_TYPES.includes(updateData.type as string)) {
    return res.status(400).json({ message: `type must be one of: ${VALID_TYPES.join(", ")}` })
  }

  try {
    const service = req.scope.resolve(SPEC_ATTRIBUTES_MODULE) as any

    // If group_id provided, validate it exists and is active
    if (updateData.group_id !== undefined) {
      const groups = await service.listSpecAttributeGroups({ id: updateData.group_id })
      if (groups.length === 0) {
        return res.status(400).json({ message: "گروه یافت نشد" })
      }
    }

    // Validate via service — pass id so it can resolve current type on partial update
    try {
      await service.validateSpecAttribute({ id, ...updateData })
    } catch (valErr: any) {
      return res.status(400).json({ message: valErr.message })
    }

    const updated = await service.updateSpecAttributes([{ id, ...updateData }])

    return res.json({ attribute: updated[0] })
  } catch (error: any) {
    console.error("[spec-attributes PUT error]", error?.stack || error)
    return res.status(400).json({ message: error?.message || "Unknown error" })
  }
}

/**
 * DELETE /admin/spec-attributes/:id
 *
 * Safe soft-delete (with cascade):
 *  - if the attribute is linked to any product → 409
 *  - otherwise soft-deletes its active values, then the attribute.
 * Returns the number of soft-deleted values.
 */
export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const id = req.params.id as string

  if (!id) {
    return res.status(400).json({ message: "id is required" })
  }

  try {
    const service = req.scope.resolve(SPEC_ATTRIBUTES_MODULE) as any

    const result = await service.safeDeleteSpecAttribute(id)

    return res.json({ id, deleted: true, ...result })
  } catch (error: any) {
    console.error("[spec-attributes DELETE error]", error?.stack || error)
    return res.status(error?.status || 400).json({ message: error?.message || "Unknown error" })
  }
}