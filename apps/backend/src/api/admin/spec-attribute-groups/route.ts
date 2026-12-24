import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { SPEC_ATTRIBUTES_MODULE } from "../../../modules/spec-attributes"

/**
 * GET /admin/spec-attribute-groups?q=&limit=&offset=
 *
 * Lists spec_attribute_group records (soft-deleted excluded by default),
 * optional search on name/slug + pagination.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const q = (req.query.q as string) || ""
  const limit = Number(req.query.limit) || 50
  const offset = Number(req.query.offset) || 0

  try {
    const service = req.scope.resolve(SPEC_ATTRIBUTES_MODULE) as any

    const filters: Record<string, unknown> = {}
    if (q) {
      // listAndCount supports q via searchable fields (name, slug)
      ;(filters as any).q = q
    }

    const [groups, count] = await service.listAndCountSpecAttributeGroups(
      filters,
      { take: limit, skip: offset, order: { sort_order: "ASC" } }
    )

    return res.json({ groups, count })
  } catch (error: any) {
    console.error("[spec-attribute-groups GET error]", error?.stack || error)
    return res.status(500).json({ message: error?.message || "Unknown error" })
  }
}

/**
 * POST /admin/spec-attribute-groups
 *
 * Body:
 * {
 *   name: string        // REQUIRED
 *   slug: string        // REQUIRED (unique)
 *   sort_order?: number
 * }
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = (req.body || {}) as Record<string, unknown>

  const name = typeof body.name === "string" ? body.name.trim() : ""
  const slug = typeof body.slug === "string" ? body.slug.trim() : ""
  const sortOrder = typeof body.sort_order === "number" ? body.sort_order : 0

  if (!name) {
    return res.status(400).json({ message: "name is required" })
  }
  if (!slug) {
    return res.status(400).json({ message: "slug is required" })
  }

  try {
    const service = req.scope.resolve(SPEC_ATTRIBUTES_MODULE) as any

    const created = await service.createSpecAttributeGroups([
      { name, slug, sort_order: sortOrder },
    ])

    return res.status(201).json({ group: created[0] })
  } catch (error: any) {
    console.error("[spec-attribute-groups POST error]", error?.stack || error)
    // Unique violation on slug → clear message
    if (String(error?.message || "").includes("slug")) {
      return res.status(409).json({ message: `گروهی با slug «${slug}» از قبل وجود دارد` })
    }
    return res.status(400).json({ message: error?.message || "Unknown error" })
  }
}