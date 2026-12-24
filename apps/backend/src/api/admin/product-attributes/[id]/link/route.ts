import { z } from "zod"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import ProductModule from "@medusajs/medusa/product"
import ProductAttributesModule from "../../../../../modules/product-attributes"
import { parseZodError } from "../../helpers"

const PRODUCT = (ProductModule.linkable.product as any).toJSON()
const PRODUCT_SN = PRODUCT.serviceName
const PRODUCT_FIELD = PRODUCT.linkable
const ATTR = (ProductAttributesModule.linkable.productAttribute as any).toJSON()
const ATTR_SN = ATTR.serviceName
const ATTR_FIELD = ATTR.linkable

const linkBodySchema = z.object({
  product_ids: z.array(z.string().min(1)).min(1, "حداقل یک محصول باید انتخاب شود"),
}).strict()

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const { id: attributeId } = req.params as { id: string }

  let body
  try {
    body = linkBodySchema.parse(req.body || {})
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ message: parseZodError(err) })
    }
    return res.status(400).json({ message: "بدنهٔ درخواست نامعتبر است" })
  }

  const link = req.scope.resolve(ContainerRegistrationKeys.LINK)
  const links = body.product_ids.map((productId) => ({
    [PRODUCT_SN]: { [PRODUCT_FIELD]: productId },
    [ATTR_SN]: { [ATTR_FIELD]: attributeId },
  }))

  try {
    await link.create(links)
    return res.status(201).json({ linked: body.product_ids.length })
  } catch (err: any) {
    console.error("LINK CREATE ERROR:", err?.stack || err)
    return res.status(500).json({ message: err?.message || "خطا در ایجاد لینک" })
  }
}

export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const { id: attributeId } = req.params as { id: string }
  const { product_id } = (req.query || {}) as { product_id?: string }

  if (!product_id) {
    return res.status(400).json({ message: "product_id در query الزامی است" })
  }

  const link = req.scope.resolve(ContainerRegistrationKeys.LINK)
  try {
    await link.dismiss({
      [PRODUCT_SN]: { [PRODUCT_FIELD]: product_id },
      [ATTR_SN]: { [ATTR_FIELD]: attributeId },
    })
    return res.json({ unlinked: true })
  } catch (err: any) {
    console.error("LINK DISMISS ERROR:", err?.stack || err)
    return res.status(500).json({ message: err?.message || "خطا در حذف لینک" })
  }
}