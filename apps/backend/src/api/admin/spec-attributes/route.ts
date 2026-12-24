import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { SPEC_ATTRIBUTES_MODULE } from "../../../modules/spec-attributes"

/**
 * GET /admin/spec-attributes?group_id=&q=&limit=&offset=
 *
 * Lists spec_attribute records (soft-deleted excluded by default).
 * Optional filter by group_id, search on name/slug, pagination.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const groupId = (req.query.group_id as string) || undefined
  const q = (req.query.q as string) || ""
  const limit = Number(req.query.limit) || 50
  const offset = Number(req.query.offset) || 0

  try {
    const service = req.scope.resolve(SPEC_ATTRIBUTES_MODULE) as any

    const filters: Record<string, unknown> = {}
    if (groupId) filters.group_id = groupId
    if (q) (filters as any).q = q

    const [attributes, count] = await service.listAndCountSpecAttributes(
      filters,
      { take: limit, skip: offset, order: { sort_order: "ASC" }, relations: ["group"] }
    )

    return res.json({ attributes, count })
  } catch (error: any) {
    console.error("[spec-attributes GET error]", error?.stack || error)
    return res.status(500).json({ message: error?.message || "Unknown error" })
  }
}

/**
 * POST /admin/spec-attributes
 *
 * Body:
 * {
 *   group_id: string        // REQUIRED — must reference an active group
 *   name: string            // REQUIRED
 *   slug: string            // REQUIRED (unique)
 *   type: string            // select | multiselect | text | number | boolean
 *   unit?: string
 *   is_filterable?: boolean
 *   is_visible?: boolean
 *   sort_order?: number
 *   metadata?: Record<string, unknown>
 * }
 *
 * Validation:
 *  - group_id must reference an existing spec_attribute_group with deleted_at IS NULL
 *  - service.validateSpecAttribute (checks is_filterable + type compatibility)
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = (req.body || {}) as Record<string, unknown>

  const groupId = typeof body.group_id === "string" ? body.group_id : ""
  const name = typeof body.name === "string" ? body.name.trim() : ""
  const slug = typeof body.slug === "string" ? body.slug.trim() : ""
  const type = typeof body.type === "string" ? body.type : "text"
  const unit = typeof body.unit === "string" ? body.unit : null
  const isFilterable = typeof body.is_filterable === "boolean" ? body.is_filterable : false
  const isVisible = typeof body.is_visible === "boolean" ? body.is_visible : true
  const sortOrder = typeof body.sort_order === "number" ? body.sort_order : 0
  const metadata = body.metadata !== undefined ? body.metadata : null

  if (!name) {
    return res.status(400).json({ message: "name is required" })
  }
  if (!slug) {
    return res.status(400).json({ message: "slug is required" })
  }
  if (!groupId) {
    return res.status(400).json({ message: "group_id is required" })
  }

  const validTypes = ["select", "multiselect", "text", "number", "boolean"]
  if (!validTypes.includes(type)) {
    return res.status(400).json({ message: `type must be one of: ${validTypes.join(", ")}` })
  }

  try {
    const service = req.scope.resolve(SPEC_ATTRIBUTES_MODULE) as any

    // Validate group_id exists and is active
    const groups = await service.listSpecAttributeGroups({ id: groupId })
    if (groups.length === 0) {
      return res.status(400).json({ message: "گروه یافت نشد" })
    }

    // Validate via service (is_filterable + type compatibility)
    try {
      await service.validateSpecAttribute({ type, is_filterable: isFilterable })
    } catch (valErr: any) {
      return res.status(400).json({ message: valErr.message })
    }

    const created = await service.createSpecAttributes([
      { group_id: groupId, name, slug, type, unit, is_filterable: isFilterable, is_visible: isVisible, sort_order: sortOrder, metadata },
    ])

    return res.status(201).json({ attribute: created[0] })
  } catch (error: any) {
    console.error("[spec-attributes POST error]", error?.stack || error)
    if (String(error?.message || "").includes("slug")) {
      return res.status(409).json({ message: `شاخصه‌ای با slug «${slug}» از قبل وجود دارد` })
    }
    return res.status(400).json({ message: error?.message || "Unknown error" })
  }
}