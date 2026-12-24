import { z } from "zod"
import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { PRODUCT_ATTRIBUTES_MODULE } from "../../../../modules/product-attributes"
import {
  handleServiceError,
  parseZodError,
  updateProductAttributeSchema,
} from "../helpers"

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(PRODUCT_ATTRIBUTES_MODULE)
  const { id } = req.params as { id: string }

  try {
    const attr = await service.retrieveProductAttribute(id, {
      relations: ["values"],
    })
    return res.json({ product_attribute: attr })
  } catch (err) {
    const handled = await handleServiceError(res, err, async () => null)
    if (handled) return
    return res.status(500).json({ message: "خطای داخلی سرور" })
  }
}

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(PRODUCT_ATTRIBUTES_MODULE)
  const { id } = req.params as { id: string }

  let body
  try {
    body = updateProductAttributeSchema.parse(req.body || {})
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ message: parseZodError(err) })
    }
    return res.status(400).json({ message: "بدنهٔ درخواست نامعتبر است" })
  }

  try {
    const updated = await service.updateProductAttributes([
      { id, ...body },
    ])
    const attr = await service.retrieveProductAttribute(updated[0].id, {
      relations: ["values"],
    })
    return res.json({ product_attribute: attr })
  } catch (err) {
    const handled = await handleServiceError(res, err, async () => {
      if (typeof body.slug === "string") {
        const existing = await service.listProductAttributes(
          { slug: body.slug },
          { take: 1 }
        )
        if (existing.length > 0 && existing[0].id !== id) {
          return "attribute-slug"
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
  const { id } = req.params as { id: string }

  try {
    // Verify existence first so we can return 404 with a clear Persian message
    await service.retrieveProductAttribute(id)
    await service.softDeleteProductAttributes([id])
    return res.json({ id, deleted: true })
  } catch (err) {
    const handled = await handleServiceError(res, err, async () => null)
    if (handled) return
    return res.status(500).json({ message: "خطای داخلی سرور" })
  }
}