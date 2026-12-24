import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { SPEC_ATTRIBUTES_MODULE } from "../../../../modules/spec-attributes"

/**
 * PUT /admin/spec-attribute-groups/:id
 *
 * Partial update of a spec_attribute_group.
 * Body supports any subset of: { name, slug, sort_order }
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
  if (typeof body.sort_order === "number") updateData.sort_order = body.sort_order

  if (Object.keys(updateData).length === 0) {
    return res.status(400).json({ message: "No valid fields to update" })
  }

  try {
    const service = req.scope.resolve(SPEC_ATTRIBUTES_MODULE) as any

    const updated = await service.updateSpecAttributeGroups([
      { id, ...updateData },
    ])

    return res.json({ group: updated[0] })
  } catch (error: any) {
    console.error("[spec-attribute-groups PUT error]", error?.stack || error)
    return res.status(400).json({ message: error?.message || "Unknown error" })
  }
}

/**
 * DELETE /admin/spec-attribute-groups/:id
 *
 * Soft-deletes a group. Before deleting, checks whether any active
 * spec_attribute (deleted_at IS NULL) references this group_id.
 * If so, returns 409 with a clear message.
 */
export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const id = req.params.id as string

  if (!id) {
    return res.status(400).json({ message: "id is required" })
  }

  try {
    const service = req.scope.resolve(SPEC_ATTRIBUTES_MODULE) as any

    // Safe delete: block if active attributes reference this group
    const activeAttrs = await service.listSpecAttributes({ group_id: id })
    if (activeAttrs.length > 0) {
      return res.status(409).json({
        message: `این گروه دارای ${activeAttrs.length} شاخصه فعال است، ابتدا شاخصه‌ها را حذف یا منتقل کنید`,
        active_attribute_count: activeAttrs.length,
      })
    }

    // Soft-delete (not hard): keeps the row with deleted_at set
    await service.softDeleteSpecAttributeGroups([id])

    return res.json({ id, deleted: true })
  } catch (error: any) {
    console.error("[spec-attribute-groups DELETE error]", error?.stack || error)
    return res.status(error?.status || 400).json({ message: error?.message || "Unknown error" })
  }
}