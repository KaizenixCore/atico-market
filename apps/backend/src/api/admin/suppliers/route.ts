import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { isUniqueViolation } from "../../../modules/content/pages-utils"
import {
  SupplierCreateSchema,
  normalizeSupplierName,
  parseListParams,
  resolveSupplierService,
  serializeSupplier,
} from "./helpers"

/**
 * GET /admin/suppliers?q=&status=active|archived|all&page=&pageSize= (max 50)
 *   active   (default) -> live rows (deleted_at IS NULL)
 *   archived           -> soft-deleted rows only
 *   all                -> live + soft-deleted
 * Sorted by name ASC.
 *
 * POST /admin/suppliers -> create (zod-validated, admin auth required).
 * ADMIN-ONLY: no /store counterpart exists for this module.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service = resolveSupplierService(req.scope)
  const { q, status, page, pageSize, skip } = parseListParams(req.query as Record<string, unknown>)

  const filters: Record<string, unknown> = {}
  if (q) filters.q = q
  const opts: Record<string, unknown> = { take: pageSize, skip, order: { name: "ASC" } }
  if (status === "archived") {
    filters.deleted_at = { $ne: null }
    opts.withDeleted = true
  } else if (status === "all") {
    opts.withDeleted = true
  }

  try {
    const [rows, count] = await service.listAndCountSuppliers(filters, opts)
    return res.json({
      suppliers: (rows || []).map(serializeSupplier),
      count: count || 0,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil((count || 0) / pageSize)),
    })
  } catch (err) {
    console.error("[admin/suppliers GET error]", err instanceof Error ? err.message : err)
    return res.status(500).json({ message: "خطا در دریافت تامین‌کننده‌ها." })
  }
}

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const parsed = SupplierCreateSchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({
      message: "دادهٔ تامین‌کننده نامعتبر است",
      errors: parsed.error.issues.map((i) => ({
        path: i.path.join("."),
        message: i.message,
      })),
    })
  }

  const service = resolveSupplierService(req.scope)
  const d = parsed.data
  try {
    const created = await service.createSuppliers([
      {
        name: normalizeSupplierName(d.name),
        phone: d.phone ?? null,
        address: d.address ?? null,
        notes: d.notes ?? null,
        is_active: d.is_active === undefined ? true : d.is_active,
      },
    ])
    const supplier = Array.isArray(created) ? created[0] : created
    return res.status(201).json({ supplier: serializeSupplier(supplier) })
  } catch (err) {
    if (isUniqueViolation(err)) {
      return res.status(409).json({ message: "تامین‌کننده‌ای با این نام از قبل ثبت شده است." })
    }
    console.error("[admin/suppliers POST error]", err instanceof Error ? err.message : err)
    return res.status(500).json({ message: "خطا در ایجاد تامین‌کننده." })
  }
}
