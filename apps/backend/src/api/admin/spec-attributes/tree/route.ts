import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { SPEC_ATTRIBUTES_MODULE } from "../../../../modules/spec-attributes"

const VALUE_TYPES = ["select", "multiselect"]

/**
 * GET /admin/spec-attributes/tree
 *
 * Returns the full spec-attribute catalog in one response:
 *   groups (sort_order ASC) → attributes (sort_order ASC) → values (sort_order ASC)
 *
 * values is only populated for select|multiselect attributes; for
 * number|text|boolean it is an empty array.
 *
 * Response:
 * [
 *   {
 *     group: { id, name, slug },
 *     attributes: [
 *       {
 *         id, name, slug, type, unit, is_filterable,
 *         values: [ { id, value, slug, sort_order, hex_color } ]
 *       }
 *     ]
 *   }
 * ]
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  try {
    const service = req.scope.resolve(SPEC_ATTRIBUTES_MODULE) as any

    const [groups, attributes, values] = await Promise.all([
      service.listSpecAttributeGroups(
        {},
        { order: { sort_order: "ASC", id: "ASC" }, take: 200 }
      ),
      service.listSpecAttributes(
        {},
        { order: { sort_order: "ASC", id: "ASC" }, take: 2000 }
      ),
      service.listSpecAttributeValues(
        {},
        { order: { sort_order: "ASC", id: "ASC" }, take: 10000 }
      ),
    ])

    // group values by attribute_id (already sorted by sort_order from the query)
    const valuesByAttrId = new Map<string, Array<Record<string, unknown>>>()
    for (const v of values) {
      if (!v.attribute_id) continue
      const arr = valuesByAttrId.get(v.attribute_id) || []
      arr.push({
        id: v.id,
        value: v.value,
        slug: v.slug,
        sort_order: v.sort_order,
        // spec_attribute_value does not have a hex_color column yet — always null
        hex_color: null,
      })
      valuesByAttrId.set(v.attribute_id, arr)
    }

    // group attributes by group_id (already sorted by sort_order from the query)
    const attributesByGroupId = new Map<string, Array<Record<string, unknown>>>()
    for (const attr of attributes) {
      if (!attr.group_id) continue
      const arr = attributesByGroupId.get(attr.group_id) || []
      arr.push({
        id: attr.id,
        name: attr.name,
        slug: attr.slug,
        type: attr.type,
        unit: attr.unit,
        is_filterable: attr.is_filterable,
        values: VALUE_TYPES.includes(attr.type)
          ? valuesByAttrId.get(attr.id) || []
          : [],
      })
      attributesByGroupId.set(attr.group_id, arr)
    }

    const tree = groups.map((g) => ({
      group: { id: g.id, name: g.name, slug: g.slug },
      attributes: attributesByGroupId.get(g.id) || [],
    }))

    return res.json(tree)
  } catch (error: any) {
    console.error("[spec-attributes tree GET error]", error?.stack || error)
    return res.status(500).json({ message: error?.message || "Unknown error" })
  }
}