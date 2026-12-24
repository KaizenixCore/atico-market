import { z } from "zod"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import ProductModule from "@medusajs/medusa/product"
import ProductAttributesModule, { PRODUCT_ATTRIBUTES_MODULE } from "../../../modules/product-attributes"
import {
  createProductAttributeSchema,
  handleServiceError,
  parseListQuery,
  parseZodError,
} from "./helpers"

const PRODUCT = (ProductModule.linkable.product as any).toJSON()
const PRODUCT_SN = PRODUCT.serviceName
const PRODUCT_FIELD = PRODUCT.linkable
const ATTR = (ProductAttributesModule.linkable.productAttribute as any).toJSON()
const ATTR_SN = ATTR.serviceName
const ATTR_FIELD = ATTR.linkable

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(PRODUCT_ATTRIBUTES_MODULE)
  const { product_id } = (req.query || {}) as { product_id?: string }

  let query
  try {
    query = parseListQuery((req.query || {}) as Record<string, unknown>)
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ message: parseZodError(err) })
    }
    return res.status(400).json({ message: "پارامترهای کوئری نامعتبرند" })
  }

  // If product_id is provided, return only attributes linked to that product
  if (product_id) {
    let links: any[] = []
    try {
      // Use the generic link service with both module keys (required for key detection)
      const link = req.scope.resolve(ContainerRegistrationKeys.LINK)
      links = await link.list({
        [PRODUCT_SN]: { [PRODUCT_FIELD]: product_id },
        [ATTR_SN]: { [ATTR_FIELD]: undefined },
      })
      const attributeIds = (links || []).map((l: any) => l[ATTR_FIELD])
      if (attributeIds.length === 0) {
        return res.json({ product_attributes: [], count: 0, limit: query.limit, offset: query.offset })
      }
      const [productAttributes, count] = await service.listAndCountProductAttributes(
        { id: attributeIds },
        {
          take: query.limit,
          skip: query.offset,
          order: { sort_order: "ASC", created_at: "ASC" },
          relations: ["values"],
        }
      )
      return res.json({
        product_attributes: productAttributes,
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

  const filters: any = {}
  if (query.isActive !== undefined) filters.is_active = query.isActive
  if (query.displayType) filters.display_type = query.displayType

  const config: any = {
    take: query.limit,
    skip: query.offset,
    order: { sort_order: "ASC", created_at: "ASC" },
    relations: ["values"],
  }

  if (query.q) filters.q = query.q

  try {
    const [productAttributes, count] = await service.listAndCountProductAttributes(
      filters,
      config
    )
    return res.json({
      product_attributes: productAttributes,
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

  let body
  try {
    body = createProductAttributeSchema.parse(req.body || {})
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ message: parseZodError(err) })
    }
    return res.status(400).json({ message: "بدنهٔ درخواست نامعتبر است" })
  }

  try {
    const created = await service.createProductAttributes([body])
    const attr = await service.retrieveProductAttribute(created[0].id, {
      relations: ["values"],
    })
    return res.status(201).json({ product_attribute: attr })
  } catch (err) {
    const handled = await handleServiceError(res, err, async () => {
      const existing = await service.listProductAttributes(
        { slug: body.slug },
        { take: 1 }
      )
      return existing.length > 0 ? "attribute-slug" : null
    })
    if (handled) return
    return res.status(500).json({ message: "خطای داخلی سرور" })
  }
}