import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { Modules } from "@medusajs/framework/utils"
import { PRODUCT_COST_MODULE } from "../../../../../modules/product-cost"
import { parsePageParams, resolveSupplierService, serializeSupplier } from "../../helpers"

/**
 * GET /admin/suppliers/:id/products?page=&pageSize= (max 50)
 *
 * The distinct products whose cost rows reference this supplier, with their
 * titles resolved through the product module. Read-only, ADMIN-ONLY.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const { id } = req.params as { id?: string }
  if (!id) return res.status(400).json({ message: "شناسه تامین‌کننده الزامی است" })

  try {
    const service = resolveSupplierService(req.scope)
    const found = await service.listSuppliers({ id }, { take: 1, withDeleted: true })
    const supplier = Array.isArray(found) && found.length > 0 ? found[0] : null
    if (!supplier) return res.status(404).json({ message: "تامین‌کننده یافت نشد" })

    const costService = req.scope.resolve(PRODUCT_COST_MODULE) as any
    const costRows = await costService.listProductCosts({ supplier_id: id })
    const ids = Array.from(
      new Set((costRows || []).map((r: any) => r.product_id).filter(Boolean))
    ) as string[]

    const titles = new Map<string, string | null>()
    if (ids.length > 0) {
      const productService = req.scope.resolve(Modules.PRODUCT) as any
      const products = await productService.listProducts(
        { id: ids },
        { select: ["id", "title"] }
      )
      for (const p of products || []) titles.set(p.id, p.title ?? null)
    }

    const all = ids
      .map((pid) => ({ product_id: pid, title: titles.get(pid) ?? null }))
      .sort((a, b) => String(a.title ?? "").localeCompare(String(b.title ?? ""), "fa"))

    const total = all.length
    const { page, pageSize, skip } = parsePageParams(req.query)
    const pageRows = all.slice(skip, skip + pageSize)

    return res.json({
      supplier: serializeSupplier(supplier),
      products: pageRows,
      count: total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    })
  } catch (err) {
    console.error(
      "[admin/suppliers/:id/products error]",
      err instanceof Error ? err.message : err
    )
    return res.status(500).json({ message: "خطا در دریافت محصولات تامین‌کننده." })
  }
}
