import { z } from "zod"
import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { PRODUCT_ATTRIBUTES_MODULE } from "../../../../../../modules/product-attributes"
import {
  handleServiceError,
  parseZodError,
  updateValueSchema,
} from "../../../helpers"

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(PRODUCT_ATTRIBUTES_MODULE)
  const { id, valueId } = req.params as { id: string; valueId: string }

  // Verify the attribute exists
  try {
    await service.retrieveProductAttribute(id)
  } catch (err) {
    const handled = await handleServiceError(res, err, async () => null)
    if (handled) return
    return res.status(500).json({ message: "خطای داخلی سرور" })
  }

  let body
  try {
    body = updateValueSchema.parse(req.body || {})
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ message: parseZodError(err) })
    }
    return res.status(400).json({ message: "بدنهٔ درخواست نامعتبر است" })
  }

  try {
    const updated = await service.updateProductAttributeValues([
      { id: valueId, attribute_id: id, ...body },
    ])
    return res.json({ product_attribute_value: updated[0] })
  } catch (err) {
    const handled = await handleServiceError(res, err, async () => {
      // Check duplicate value-slug under the same attribute (excluding current valueId)
      if (typeof body.slug === "string") {
        const existing = await service.listProductAttributeValues(
          { attribute_id: id, slug: body.slug },
          { take: 1 }
        )
        if (existing.length > 0 && existing[0].id !== valueId) {
          return "value-slug"
        }
      }
      return null
    })
    if (handled) return
    return res.status(500).json({ message: "خطای داخلی سرور" })
  }
}

export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(PRODUCT_ATTRIBUTES_MODULE)
  const { id, valueId } = req.params as { id: string; valueId: string }

  // Verify the attribute exists
  try {
    await service.retrieveProductAttribute(id)
  } catch (err) {
    const handled = await handleServiceError(res, err, async () => null)
    if (handled) return
    return res.status(500).json({ message: "خطای داخلی سرور" })
  }

  try {
    // Verify the value exists
    await service.retrieveProductAttributeValue(valueId)
    await service.softDeleteProductAttributeValues([valueId])
    return res.json({ id: valueId, deleted: true })
  } catch (err) {
    const handled = await handleServiceError(res, err, async () => null)
    if (handled) return
    return res.status(500).json({ message: "خطای داخلی سرور" })
  }
}