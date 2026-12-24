import { z } from "zod"
import { mediaSchema } from "../media"

/**
 * Categories (S3) block schema — selector over the real product_category
 * catalog. Only references category ids; never owns/writes catalog data (L2).
 *
 * Important: this section is a GRID, not a slider. Per owner decision:
 *   - image stored in the section payload (NOT in product_category.metadata)
 *   - categoryId + handle can be resolved/attached read-only at store time
 *   - default = empty items → renderer hides the whole section (safe fallback)
 */
export const categoryItemSchema = z.object({
  /** Reference to a real product_category.id. */
  categoryId: z.string().min(1, "انتخاب دسته الزامی است"),
  /** Desktop image (required; alt enforced via mediaSchema url+alt at publish). */
  image: mediaSchema,
  /** Optional mobile image. */
  mobileImage: mediaSchema.optional().nullable().default(null),
  /** Optional display title; if empty, the storefront uses the category name. */
  titleOverride: z.string().default(""),
  isActive: z.boolean().default(true),
})

export type CategoryItem = z.infer<typeof categoryItemSchema>

export const categoriesSettingsSchema = z.object({
  title: z.string().default("دسته‌بندی محصولات"),
  showAllLink: z.string().default(""),
})

export type CategoriesSettings = z.infer<typeof categoriesSettingsSchema>

export const categoriesBlockSchema = z.object({
  settings: categoriesSettingsSchema,
  items: z.array(categoryItemSchema),
})

export type CategoriesBlock = z.infer<typeof categoriesBlockSchema>

export const defaultCategoriesBlock: CategoriesBlock = {
  settings: { title: "دسته‌بندی محصولات", showAllLink: "" },
  items: [],
}

/**
 * Shared resolver (admin GET + store GET).
 *
 * پرونده‌شده تا بلاک کامل با یک آیتم نامعتبر از بین نرود (باگ گام ۸):
 * هر آیتم جدا parse می‌شود؛ آیتم‌های معتبر حفظ و نامعتبرها حذف می‌شوند.
 * فقط وقتی هیچ آیتم معتبرِ فعالی نباشد → empty default (هید در renderer).
 */
export function resolveCategories(raw: unknown): CategoriesBlock {
  const block = (raw || {}) as { items?: unknown[]; settings?: unknown }
  const arr = Array.isArray(block.items) ? block.items : []

  const items = arr
    .map((i) => {
      const p = categoryItemSchema.safeParse(i)
      return p.success ? p.data : null
    })
    .filter((i): i is CategoryItem => i !== null)

  if (items.length === 0 || !items.some((i) => i.isActive !== false)) {
    return defaultCategoriesBlock
  }

  const settings = categoriesSettingsSchema.safeParse(block.settings).success
    ? categoriesSettingsSchema.parse(block.settings)
    : defaultCategoriesBlock.settings

  return { settings, items }
}