import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { BRAND_MODULE } from "../../../modules/brand"
import { normalizeOnWrite } from "../../../modules/modules/media-utils"
import { isValidSlug, isUniqueViolation } from "../../../modules/content/pages-utils"

const SLUG_MSG = "slug فقط می‌تواند شامل حروف انگلیسی کوچک، اعداد و خط تیره (-) باشد."

/** Validates an optional brand slug (empty → null = «no dedicated page»). */
export function normalizeBrandSlug(raw: unknown): { slug: string | null; error?: string } {
  if (raw === undefined || raw === null) return { slug: null }
  const s = String(raw).trim()
  if (s === "") return { slug: null }
  if (!isValidSlug(s)) return { slug: null, error: SLUG_MSG }
  return { slug: s }
}

/**
 * GET /admin/brands?q=&is_active=&page=&limit=&only_deleted= → paginated list.
 *
 * G34 — keeps the old contract (`{ brands }` array) so the product-form
 * quick-add dropdown keeps working, while adding:
 *   - `q` search (name is searchable)
 *   - `is_active` filter (active/inactive management table)
 *   - pagination (`page`/`limit`, default limit 1000 — the form relies on
 *     getting ALL brands in one call)
 *   - `only_deleted=true` → the «حذف‌شده‌ها» tab: rows with deleted_at set
 *     (withDeleted=true + `deleted_at $ne null` filter, same split as the
 *     products G30 flow but through the module service instead of the
 *     core products endpoint).
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const brandService = req.scope.resolve(BRAND_MODULE)
  const q = (req.query.q as string) || ""
  const onlyDeleted = req.query.only_deleted === "true"
  const isActiveRaw = req.query.is_active as string | undefined
  const page = Math.max(1, Number(req.query.page) || 1)
  const limit = Math.min(1000, Math.max(1, Number(req.query.limit) || 1000))
  const skip = (page - 1) * limit

  const filters: Record<string, unknown> = {}
  if (q) filters.q = q
  if (isActiveRaw === "true" || isActiveRaw === "false") filters.is_active = isActiveRaw === "true"
  if (onlyDeleted) filters.deleted_at = { $ne: null }

  const [rows, count] = await brandService.listAndCountBrands(filters, {
    take: limit,
    skip,
    order: { created_at: "DESC" },
    ...(onlyDeleted ? { withDeleted: true } : {}),
  })

  res.json({
    brands: rows || [],
    count,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil((count || 0) / limit)),
  })
}

/**
 * POST /admin/brands → create.
 * Body: { name (required), logo_url?, description?, slug?, is_active? }
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const brandService = req.scope.resolve(BRAND_MODULE)
  const body = (req.body || {}) as Record<string, any>

  // ز — normalize-on-write: لوگوی برند هرگز localhost/نسبی در DB ذخیره نشود.
  normalizeOnWrite(body, { mediaKeys: ["logo_url", "logo", "banner"] })

  const name = typeof body.name === 'string' ? body.name : ''
  const logo_url = typeof body.logo_url === 'string' ? body.logo_url : ''
  const description = typeof body.description === 'string' ? body.description : ''

  if (!name.trim()) {
    return res.status(400).json({ message: "نام برند الزامی است" })
  }

  const { slug, error } = normalizeBrandSlug(body.slug)
  if (error) {
    return res.status(400).json({ message: error })
  }

  const is_active = body.is_active === undefined ? true : Boolean(body.is_active)

  /**
   * G45 — ترتیب نمایش در سکشن «برندها» (حالت خودکار).
   * پنل مقدار را از قبل clamp می‌کند (Math.max(0, floor)); این‌جا هم دفاعی
   * دوباره clamp می‌شود تا مقدار منفی/اعشاری/رشته‌ای هرگز به DB نرسد.
   */
  const sort_order =
    body.sort_order === undefined || body.sort_order === null
      ? 0
      : Math.max(0, Math.floor(Number(body.sort_order) || 0))

  try {
    const brand = await brandService.createBrands([
      {
        name: name.trim(),
        logo_url: logo_url || null,
        description: description || null,
        slug: slug || null,
        is_active,
        sort_order,
      },
    ])

    res.status(201).json({ brand: brand[0] })
  } catch (err) {
    if (isUniqueViolation(err)) {
      return res.status(409).json({ message: "برند دیگری با این slug ثبت شده است؛ از slug دیگری استفاده کنید." })
    }
    console.error("[admin/brands POST error]", err instanceof Error ? err.message : err)
    return res.status(500).json({ message: "خطا در ایجاد برند." })
  }
}
