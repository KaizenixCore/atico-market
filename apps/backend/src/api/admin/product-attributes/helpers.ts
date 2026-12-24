import { z } from "zod"
import { MedusaError } from "@medusajs/framework/utils"
import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { PRODUCT_ATTRIBUTES_MODULE } from "../../../modules/product-attributes"

export const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export const createProductAttributeSchema = z.object({
  name: z.string().min(1, "نام الزامی است").max(255),
  slug: z.string().regex(SLUG_REGEX, "نامک فقط حروف کوچک، اعداد و خط تیره (مثلاً my-attr)"),
  display_type: z.enum(["text", "color", "image", "dropdown"]).default("text"),
  sort_order: z.number().int().min(0).default(0),
  is_active: z.boolean().default(true),
}).strict()

export const updateProductAttributeSchema = z.object({
  name: z.string().min(1, "نام الزامی است").max(255).optional(),
  slug: z.string().regex(SLUG_REGEX, "نامک فقط حروف کوچک، اعداد و خط تیره").optional(),
  display_type: z.enum(["text", "color", "image", "dropdown"]).optional(),
  sort_order: z.number().int().min(0).optional(),
  is_active: z.boolean().optional(),
}).strict()

export const createValueSchema = z.object({
  value: z.string().min(1, "مقدار الزامی است").max(255),
  slug: z.string().regex(SLUG_REGEX, "نامک فقط حروف کوچک، اعداد و خط تیره"),
  color_hex: z.string().regex(/^#[0-9a-fA-F]{6}$/, "کد رنگ باید به شکل #RRGGBB باشد").optional().or(z.literal("")),
  image_url: z.string().optional().or(z.literal("")),
  sort_order: z.number().int().min(0).default(0),
  is_active: z.boolean().default(true),
}).strict()

export const updateValueSchema = z.object({
  value: z.string().min(1).max(255).optional(),
  slug: z.string().regex(SLUG_REGEX, "نامک فقط حروف کوچک، اعداد و خط تیره").optional(),
  color_hex: z.string().regex(/^#[0-9a-fA-F]{6}$/, "کد رنگ باید به شکل #RRGGBB باشد").optional().or(z.literal("")),
  image_url: z.string().optional().or(z.literal("")),
  sort_order: z.number().int().min(0).optional(),
  is_active: z.boolean().optional(),
}).strict()

export const listQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
  q: z.string().optional(),
  is_active: z.enum(["true", "false"]).optional(),
  display_type: z.string().optional(),
  product_id: z.string().optional(),
}).strict()

export interface ParsedListQuery {
  limit: number
  offset: number
  q?: string
  isActive?: boolean
  displayType?: string
}

export function parseListQuery(query: Record<string, unknown>): ParsedListQuery {
  const parsed = listQuerySchema.parse(query)
  return {
    limit: parsed.limit,
    offset: parsed.offset,
    q: parsed.q,
    isActive: parsed.is_active === undefined ? undefined : parsed.is_active === "true",
    displayType: parsed.display_type,
  }
}

export function parseZodError(error: z.ZodError): string {
  const first = error.issues[0]
  if (first) return first.message
  return "دادهٔ ارسال‌شده نامعتبر است"
}

/**
 * Catch a MedusaError from a service call and respond appropriately.
 * - INVALID_DATA + "already exists" → performs a pre-check lookup to distinguish
 *   between duplicate attribute slug vs duplicate value slug under same attribute,
 *   then responds 409 with a clear Persian message.
 * - NOT_FOUND → 404 with a clear Persian message.
 * - Otherwise → 400 with the (English) message from Medusa.
 */
export async function handleServiceError(
  res: MedusaResponse,
  err: unknown,
  preCheck: () => Promise<"attribute-slug" | "value-slug" | null>
): Promise<boolean> {
  if (err instanceof MedusaError) {
    if (err.type === MedusaError.Types.INVALID_DATA && err.message.includes("already exists")) {
      const context = await preCheck()
      if (context === "attribute-slug") {
        res.status(409).json({ message: "این نامک قبلاً استفاده شده است." })
        return true
      }
      if (context === "value-slug") {
        res.status(409).json({ message: "این مقدار در این ویژگی قبلاً تعریف شده است." })
        return true
      }
      // Fallback: couldn't distinguish — let Medusa's 400 through
      res.status(400).json({ message: err.message })
      return true
    }
    if (err.type === MedusaError.Types.NOT_FOUND) {
      res.status(404).json({ message: "مورد درخواستی یافت نشد." })
      return true
    }
    res.status(400).json({ message: err.message })
    return true
  }
  return false
}

export async function resolveProductAttributeService(req: MedusaRequest): Promise<any> {
  return req.scope.resolve(PRODUCT_ATTRIBUTES_MODULE)
}