import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { SPEC_ATTRIBUTES_MODULE } from "../../../../modules/spec-attributes"

/**
 * PUT /admin/spec-attribute-values/:id
 *
 * Partial update of a spec_attribute_value.
 * Body supports any subset of: { value, slug, numeric_value, sort_order }
 * Duplicate checks (attribute_id, value) / (attribute_id, slug) exclude the row being edited.
 */
export async function PUT(req: MedusaRequest, res: MedusaResponse) {
  const id = req.params.id as string
  const body = (req.body || {}) as Record<string, unknown>

  if (!id) {
    return res.status(400).json({ message: "id is required" })
  }

  const updateData: Record<string, unknown> = {}
  if (typeof body.value === "string") updateData.value = body.value.trim()
  if (typeof body.slug === "string") updateData.slug = body.slug.trim()
  if (typeof body.numeric_value === "number") updateData.numeric_value = body.numeric_value
  if (typeof body.sort_order === "number") updateData.sort_order = body.sort_order

  if (Object.keys(updateData).length === 0) {
    return res.status(400).json({ message: "No valid fields to update" })
  }

  try {
    const service = req.scope.resolve(SPEC_ATTRIBUTES_MODULE) as any

    await service.validateSpecAttributeValueUpdate({ id, ...updateData })

    const updated = await service.updateSpecAttributeValues([{ id, ...updateData }])

    return res.json({ value: updated[0] })
  } catch (error: any) {
    console.error("[spec-attribute-values PUT error]", error?.stack || error)
    const status =
      error?.status ||
      (String(error?.message || "").toLowerCase().includes("slug") ? 409 : 400)
    return res.status(status).json({ message: error?.message || "Unknown error" })
  }
}

/**
 * DELETE /admin/spec-attribute-values/:id
 *
 * Soft-deletes a spec_attribute_value.
 * Safe-delete: if the value is still linked to any product (via
 * product_spec_attribute_value.value_id) it returns 409 and is NOT deleted.
 */
export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const id = req.params.id as string

  if (!id) {
    return res.status(400).json({ message: "id is required" })
  }

  try {
    const service = req.scope.resolve(SPEC_ATTRIBUTES_MODULE) as any

    await service.ensureSpecAttributeValueNotLinked(id)

    // Soft-delete: keeps the row with deleted_at set, so the (attribute_id, value) /
    // (attribute_id, slug) unique checks ignore it and a new value can be created later.
    await service.softDeleteSpecAttributeValues([id])

    return res.json({ id, deleted: true })
  } catch (error: any) {
    console.error("[spec-attribute-values DELETE error]", error?.stack || error)
    return res.status(error?.status || 400).json({ message: error?.message || "Unknown error" })
  }
}