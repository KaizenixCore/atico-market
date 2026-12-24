import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ModuleRegistrationName } from "@medusajs/framework/utils"
import { computeBestSellers } from "../../../../lib/best-sellers-ranking"

/**
 * GET /admin/content/best-sellers-preview?window_days=30&category=all|pcat_x&limit=5
 *
 * Read-only admin preview: returns the CURRENTLY computed auto-ranking (id +
 * product title/thumbnail/model), so the admin can prove the ranking works
 * without manually curating anything. No writes.
 */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  try {
    const categoryRaw = (req.query.category as string) || "all"
    const windowRaw = Number(req.query.window_days ?? 30)
    const limitRaw = Number(req.query.limit ?? 5)
    const window = Number.isFinite(windowRaw) && [7, 30, 90].includes(windowRaw) ? windowRaw : 30
    const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(12, Math.floor(limitRaw)) : 5
    const categoryId = categoryRaw && categoryRaw !== "all" ? categoryRaw : null

    const ids = await computeBestSellers({ windowDays: window, categoryId, limit })

    const productModule = (req.scope as any).resolve(ModuleRegistrationName.PRODUCT) as any
    const products = ids.length
      ? await productModule.listProducts({ id: ids }, { take: ids.length })
      : []

    const byId = new Map<string, any>((products || []).map((p: any) => [p.id, p]))
    res.json({
      category: categoryRaw,
      window_days: window,
      limit,
      ranking: ids.map((id: string, i: number) => {
        const p = byId.get(id)
        return {
          rank: i + 1,
          id,
          title: p?.title || "",
          thumbnail: p?.thumbnail || "",
          model: (p?.metadata || {})?.model || "",
        }
      }),
    })
  } catch (e: any) {
    res.status(500).json({ message: "خطا در پیش‌نمایش پرفروش‌ترین‌ها", error: e?.message })
  }
}