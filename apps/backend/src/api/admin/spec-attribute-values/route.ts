import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { SPEC_ATTRIBUTES_MODULE } from "../../../modules/spec-attributes"

/**
 * GET /admin/spec-attribute-values?attribute_id=&limit=&offset=
 *
 * Lists spec_attribute_value records (soft-deleted excluded by default).
 * Results are ordered by sort_order ASC.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const attributeId = (req.query.attribute_id as string) || undefined
  const limit = Number(req.query.limit) || 100
  const offset = Number(req.query.offset) || 0

  try {
    const service = req.scope.resolve(SPEC_ATTRIBUTES_MODULE) as any

    const filters: Record<string, unknown> = {}
    if (attributeId) filters.attribute_id = attributeId

    const [values, count] = await service.listAndCountSpecAttributeValues(
      filters,
      { take: limit, skip: offset, order: { sort_order: "ASC" } }
    )

    return res.json({ values, count })
  } catch (error: any) {
    console.error("[spec-attribute-values GET error]", error?.stack || error)
    return res.status(500).json({ message: error?.message || "Unknown error" })
  }
}

/**
 * POST /admin/spec-attribute-values
 *
 * Body:
 * {
 *   attribute_id: string       // REQUIRED — must reference an active select|multiselect attribute
 *   value: string              // REQUIRED — the value text (column is "value", not "name")
 *   slug: string               // REQUIRED — unique within the attribute
 *   numeric_value?: number
 *   sort_order?: number        // default 0
 * }
 *
 * Errors:
 *  - 404 «شاخصه یافت نشد»                → attribute_id invalid / not active
 *  - 400 «مقدار فقط برای شاخصههای نوع...» → attribute type is not select|multiselect
 *  - 409 «این مقدار برای این شاخصه از قبل وجود دارد» → duplicate (attribute_id, value) or (attribute_id, slug) among active rows
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = (req.body || {}) as Record<string, unknown>

  const attributeId = typeof body.attribute_id === "string" ? body.attribute_id.trim() : ""
  const value = typeof body.value === "string" ? body.value.trim() : ""
  const slug = typeof body.slug === "string" ? body.slug.trim() : ""
  const numericValue = typeof body.numeric_value === "number" ? body.numeric_value : null
  const sortOrder = typeof body.sort_order === "number" ? body.sort_order : 0

  if (!attributeId) {
    return res.status(400).json({ message: "attribute_id is required" })
  }
  if (!value) {
    return res.status(400).json({ message: "value is required" })
  }
  if (!slug) {
    return res.status(400).json({ message: "slug is required" })
  }

  try {
    const service = req.scope.resolve(SPEC_ATTRIBUTES_MODULE) as any

    // Validates attribute existence (404), type (400) and duplicates (409)
    await service.validateSpecAttributeValueCreation({
      attribute_id: attributeId,
      value,
      slug,
    })

    const created = await service.createSpecAttributeValues([
      {
        attribute_id: attributeId,
        value,
        slug,
        numeric_value: numericValue,
        sort_order: sortOrder,
      },
    ])

    return res.status(201).json({ value: created[0] })
  } catch (error: any) {
    console.error("[spec-attribute-values POST error]", error?.stack || error)
    // Fallback mapping for DB unique violations (e.g. concurrent saves)
    const status =
      error?.status ||
      (String(error?.message || "").toLowerCase().includes("slug") ? 409 : 400)
    return res.status(status).json({ message: error?.message || "Unknown error" })
  }
}