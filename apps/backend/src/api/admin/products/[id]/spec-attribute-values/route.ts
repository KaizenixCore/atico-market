import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { SPEC_ATTRIBUTES_MODULE } from "../../../../../modules/spec-attributes"

// Types that store value_id references (can hold several values per product+attribute)
const MULTI_TYPES = ["select", "multiselect"]

/**
 * GET /admin/products/:id/spec-attribute-values
 *
 * Returns the current (deleted_at IS NULL) spec-value rows of the product.
 * Only the link data is returned; the front-end resolves display name/type
 * through /admin/spec-attributes/tree.
 *
 * Response: [ { attribute_id, value_id, custom_value, numeric_value } ]
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const productId = req.params.id as string
  if (!productId) {
    return res.status(400).json({ message: "id is required" })
  }
  try {
    const service = req.scope.resolve(SPEC_ATTRIBUTES_MODULE) as any

    const rows = await service.listProductSpecAttributeValues({ product_id: productId })

    return res.json(
      rows.map((r: any) => ({
        attribute_id: r.attribute_id,
        value_id: r.value_id,
        custom_value: r.custom_value,
        numeric_value: r.numeric_value,
      }))
    )
  } catch (error: any) {
    console.error("[product spec-values GET error]", error?.stack || error)
    return res.status(500).json({ message: error?.message || "Unknown error" })
  }
}

/**
 * PUT /admin/products/:id/spec-attribute-values
 *
 * Full-sync of the product's spec values (replace, not append).
 * Body: [ { attribute_id, value_id?, custom_value?, numeric_value? } ] (no id)
 *
 * Behavior:
 *  - an attribute_id not present in the body but with existing rows → those rows
 *    are soft-deleted
 *  - select | multiselect: several value_id per attribute → create new value rows,
 *    keep the still-selected ones, soft-delete the deselected ones
 *  - number | text | boolean (scalar, value_id=null): update the single existing
 *    row (or create it) using custom_value / numeric_value — never two rows
 *    (unique index: product_id+attribute_id WHERE value_id IS NULL)
 * Everything is soft-delete (deleted_at), never hard-delete.
 */
export async function PUT(req: MedusaRequest, res: MedusaResponse) {
  const productId = req.params.id as string
  if (!productId) {
    return res.status(400).json({ message: "id is required" })
  }

  const body: unknown = req.body
  let items = Array.isArray(body) ? body : (body as any)?.values
  if (!Array.isArray(items)) {
    return res.status(400).json({ message: "body must be an array of spec values" })
  }

  items = items
    .map((it: any) => ({
      attribute_id: it?.attribute_id ?? null,
      value_id: it?.value_id ?? null,
      custom_value: it?.custom_value ?? null,
      numeric_value: it?.numeric_value ?? null,
    }))
    .filter((i: any) => i.attribute_id)

  try {
    const service = req.scope.resolve(SPEC_ATTRIBUTES_MODULE) as any

    const payloadAttrIds = [...new Set(items.map((i: any) => i.attribute_id))] as string[]
    const typeByAttr = await resolveAttributeTypes(service, payloadAttrIds)
    for (const id of payloadAttrIds) {
      if (!typeByAttr.has(id)) {
        return res.status(400).json({ message: "شاخصه یافت نشد" })
      }
    }

    const existing = await service.listProductSpecAttributeValues({ product_id: productId })
    const payloadAttrSet = new Set(payloadAttrIds)

    const rowsToDelete: string[] = []
    const rowsToCreate: any[] = []
    const rowsToUpdate: any[] = []

    // 1) attribute_id no longer in payload → soft-delete all its rows
    for (const row of existing) {
      if (!payloadAttrSet.has(row.attribute_id)) rowsToDelete.push(row.id)
    }

    // 2) per-payload-attribute handling
    for (const attrId of payloadAttrIds) {
      const type = typeByAttr.get(attrId) as string
      const attrExisting = existing.filter((r: any) => r.attribute_id === attrId)
      const attrItems = items.filter((i: any) => i.attribute_id === attrId)

      if (MULTI_TYPES.includes(type)) {
        const newValueIds = new Set(
          attrItems.map((i: any) => i.value_id).filter((v: any) => Boolean(v)) as string[]
        )
        const existingValueIds = new Set(
          attrExisting.map((r: any) => r.value_id).filter((v: any) => Boolean(v)) as string[]
        )

        for (const row of attrExisting) {
          if (row.value_id && !newValueIds.has(row.value_id)) rowsToDelete.push(row.id)
        }
        for (const valueId of newValueIds) {
          if (!existingValueIds.has(valueId)) {
            rowsToCreate.push({ product_id: productId, attribute_id: attrId, value_id: valueId })
          }
        }
      } else {
        // scalar (number | text | boolean) → single row with value_id = null
        const scalarItem = attrItems[attrItems.length - 1] || {}
        const scalarRows = attrExisting.filter((r: any) => !r.value_id)
        for (const r of attrExisting.filter((r: any) => r.value_id)) rowsToDelete.push(r.id)

        if (scalarRows.length > 0) {
          const target = scalarRows[0]
          rowsToUpdate.push({
            id: target.id,
            custom_value: scalarItem.custom_value,
            numeric_value: scalarItem.numeric_value,
          })
          for (const extra of scalarRows.slice(1)) rowsToDelete.push(extra.id)
        } else {
          rowsToCreate.push({
            product_id: productId,
            attribute_id: attrId,
            value_id: null,
            custom_value: scalarItem.custom_value,
            numeric_value: scalarItem.numeric_value,
          })
        }
      }
    }

    if (rowsToDelete.length > 0) {
      await service.softDeleteProductSpecAttributeValues(rowsToDelete)
    }
    if (rowsToUpdate.length > 0) {
      await service.updateProductSpecAttributeValues(rowsToUpdate)
    }
    if (rowsToCreate.length > 0) {
      await service.createProductSpecAttributeValues(rowsToCreate)
    }

    return res.json({ updated: true })
  } catch (error: any) {
    console.error("[product spec-values PUT error]", error?.stack || error)
    return res.status(400).json({ message: error?.message || "Unknown error" })
  }
}

async function resolveAttributeTypes(service: any, attrIds: string[]): Promise<Map<string, string>> {
  const map = new Map<string, string>()
  if (attrIds.length === 0) return map
  const attributes = await service.listSpecAttributes({}, { take: 5000 })
  for (const a of attributes) map.set(a.id, a.type)
  return map
}