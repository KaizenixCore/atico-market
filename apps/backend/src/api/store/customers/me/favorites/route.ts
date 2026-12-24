import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { FAVORITES_MODULE } from "../../../../../modules/favorites"

/**
 * GET /store/customers/me/favorites — the current customer's favorite product
 * ids (empty list when anonymous). Replaces the dead heart icon: the heart now
 * reflects real persisted state.
 */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const customer = (req as any).auth?.actor ?? (req as any).customer
  if (!customer?.id) return res.json({ favorites: [] })

  const favoritesService = req.scope.resolve(FAVORITES_MODULE) as any
  const rows = await favoritesService.listFavorites(
    { customer_id: customer.id },
    { take: 1000 }
  )
  res.json({ favorites: (rows || []).map((r: any) => r.product_id) })
}