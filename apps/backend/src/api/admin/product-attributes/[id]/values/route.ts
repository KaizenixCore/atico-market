import { z } from "zod"
import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { PRODUCT_ATTRIBUTES_MODULE } from "../../../../../modules/product-attributes"
import {
  createValueSchema,
  handleServiceError,
  parseListQuery,
  parseZodError,
} from "../../helpers"

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(PRODUCT_ATTRIBUTES_MODULE)
  const { id } = req.params as { id: string }

  // Verify the attribute exists
  try {
    await service.retrieveProductAttribute(id)
  } catch (err) {
    const handled = await handleServiceError(res, err, async () => null)
    if (handled) return
    return res.status(500).json({ message: "خطای داخلی سرور" })
  }

  let query
  try {
    query = parseListQuery((req.query || {}) as Record<string, unknown>)
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ message: parseZodError(err) })
    }
    return res.status(400).json({ message: "پارامترهای کوئری نامعتبرند" })
  }

  const filters: any = { attribute_id: id }
  if (query.isActive !== undefined) filters.is_active = query.isActive
  if (query.q) filters.q = query.q

  const config: any = {
    take: query.limit,
    skip: query.offset,
    order: { sort_order: "ASC", created_at: "ASC" },
  }

  try {
    const [values, count] = await service.listAndCountProductAttributeValues(
      filters,
      config
    )
    return res.json({
      product_attribute_values: values,
      count,
      limit: query.limit,
      offset: query.offset,
    })
  } catch (err) {
    const handled = await handleServiceError(res, err, async () => null)
    if (handled) return
    return res.status(500).json({ message: "خطای داخلی سرور" })
  }
}

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(PRODUCT_ATTRIBUTES_MODULE)
  const { id } = req.params as { id: string }

  // Verify the attribute exists before creating a value under it
  try {
    await service.retrieveProductAttribute(id)
  } catch (err) {
    const handled = await handleServiceError(res, err, async () => null)
    if (handled) return
    return res.status(500).json({ message: "خطای داخلی سرور" })
  }

  let body
  try {
    body = createValueSchema.parse(req.body || {})
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ message: parseZodError(err) })
    }
    return res.status(400).json({ message: "بدنهٔ درخواست نامعتبر است" })
  }

  try {
    const created = await service.createProductAttributeValues([
      { ...body, attribute_id: id },
    ])
    return res.status(201).json({ product_attribute_value: created[0] })
  } catch (err) {
    const handled = await handleServiceError(res, err, async () => {
      const existing = await service.listProductAttributeValues(
        { attribute_id: id, slug: body.slug },
        { take: 1 }
      )
      return existing.length > 0 ? "value-slug" : null
    })
    if (handled) return
    return res.status(500).json({ message: "خطای داخلی سرور" })
  }
}