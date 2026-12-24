import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { Modules } from "@medusajs/framework/utils"

/**
 * GET /admin/content/new-arrivals-preview?limit=5
 *
 * CM3-4 — read-only admin preview: returns the CURRENT newest products (id +
 * title/thumbnail/model) sorted by created_at DESC, so the admin can SEE what
 * will render live without manually curating anything. No writes.
 */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  try {
    const limitRaw = Number(req.query.limit ?? 5)
    const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(12, Math.floor(limitRaw)) : 5

    const productModule = req.scope.resolve(Modules.PRODUCT) as any
    const found = await productModule.listProducts(
      {},
      { take: Math.max(limit * 4, 48), select: ["id", "title", "thumbnail", "metadata", "created_at", "status"], order: { created_at: "DESC" } }
    )

    // Same comparator as the store route (created_at DESC, id-lex tie-break).
    const idTie = (a: any, b: any) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
    const pub = (found || [])
      .filter((p: any) => p.status === "published")
      .sort((a: any, b: any) => {
        const byDate = new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        return byDate !== 0 ? byDate : idTie(a, b)
      })
      .slice(0, limit)

    res.json({
      limit,
      ranking: pub.map((p: any, i: number) => ({
        rank: i + 1,
        id: p.id,
        title: p.title || "",
        thumbnail: p.thumbnail || "",
        model: (p.metadata || {})?.model || "",
        created_at: p.created_at,
      })),
    })
  } catch (e: any) {
    res.status(500).json({ message: "خطا در پیش‌نمایش تازه‌ها", error: e?.message })
  }
}