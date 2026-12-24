import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { SPEC_ATTRIBUTES_MODULE } from "../../../../../modules/spec-attributes"

// Types whose product value is stored as value_id references
const MULTI_TYPES = ["select", "multiselect"]

/**
 * GET /store/products/:id/spec-attribute-values
 *
 * Public read-only endpoint feeding the storefront product spec sheet.
 * Returns JOINED data (catalog already resolved) so the front-end needs no
 * admin auth and a single fetch:
 *
 * {
 *   "groups": [
 *     {
 *       "id", "name", "sort_order",
 *       "attributes": [
 *         {
 *           "id", "name", "type", "unit", "sort_order",
 *           "numeric_value": number|null,
 *           "custom_value": string|null,
 *           "labels": string[]   // select: 1, multiselect: 1..n, number/text: []
 *         }
 *       ]
 *     }
 *   ]
 * }
 *
 * Rules: only deleted_at IS NULL rows; no internal fields (value_id/timestamps/
 * metadata); no N+1; a product with no active values returns { "groups": [] }
 * with 200 so the front-end can fall back to metadata.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const productId = req.params.id as string
  if (!productId) {
    return res.status(400).json({ message: "id is required" })
  }

  try {
    const service = req.scope.resolve(SPEC_ATTRIBUTES_MODULE) as any

    // Source of truth: this product's active value rows (soft-deleted excluded automatically)
    const rows = await service.listProductSpecAttributeValues({ product_id: productId })
    if (rows.length === 0) {
      return res.json({ groups: [] })
    }

    // One fetch per catalog piece, grouped in memory (no N+1)
    const [values, attributes, groups] = await Promise.all([
      service.listSpecAttributeValues({}, { take: 10000, order: { sort_order: "ASC", id: "ASC" } }),
      service.listSpecAttributes({}, { take: 5000, order: { sort_order: "ASC", id: "ASC" } }),
      service.listSpecAttributeGroups({}, { take: 1000, order: { sort_order: "ASC", id: "ASC" } }),
    ])

    // rows by attribute_id
    const rowsByAttr = new Map<string, any[]>()
    for (const r of rows) {
      const arr = rowsByAttr.get(r.attribute_id) || []
      arr.push(r)
      rowsByAttr.set(r.attribute_id, arr)
    }

    const resultGroups: any[] = []
    for (const g of groups) {
      const groupAttrs: any[] = []
      for (const a of attributes) {
        if (a.group_id !== g.id) continue

        const attrRows = rowsByAttr.get(a.id)
        // skip attributes with no value for this product
        if (!attrRows || attrRows.length === 0) continue

        const attrOut: any = {
          id: a.id,
          name: a.name,
          type: a.type,
          unit: a.unit || null,
          sort_order: a.sort_order,
          numeric_value: null,
          custom_value: null,
          labels: [],
        }

        if (MULTI_TYPES.includes(a.type)) {
          const rowValueIds = new Set<string>(
            attrRows.map((r: any) => r.value_id).filter((x: any) => x)
          )
          const labelSet: string[] = []
          // `values` is already ordered by sort_order → labels follow value order
          for (const v of values) {
            if (rowValueIds.has(v.id)) labelSet.push(v.value)
          }
          attrOut.labels = labelSet
        } else {
          const r = attrRows[0]
          attrOut.numeric_value = r.numeric_value ?? null
          attrOut.custom_value = r.custom_value ?? null
        }

        groupAttrs.push(attrOut)
      }

      // skip groups left empty (no attribute had a value)
      if (groupAttrs.length === 0) continue

      resultGroups.push({
        id: g.id,
        name: g.name,
        sort_order: g.sort_order,
        attributes: groupAttrs,
      })
    }

    return res.json({ groups: resultGroups })
  } catch (error: any) {
    console.error("[store spec-values GET error]", error?.stack || error)
    // generic message — never leak DB internals
    return res.status(500).json({ message: "خطا در دریافت مشخصات فنی محصول" })
  }
}
