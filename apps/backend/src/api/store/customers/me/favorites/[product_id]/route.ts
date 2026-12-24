import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { FAVORITES_MODULE } from "../../../../../../modules/favorites"

/**
 * POST /store/customers/me/favorites/:product_id — add to favorites (real).
 * Idempotent: a repeated POST is a no-op success.
 */
export async function POST(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const customer = (req as any).auth?.actor ?? (req as any).customer
  if (!customer?.id) return res.status(401).json({ message: "ابتدا وارد شوید" })
  const productId = (req.params as any).product_id as string
  if (!productId) return res.status(400).json({ message: "product_id الزامی است" })

  const favoritesService = req.scope.resolve(FAVORITES_MODULE) as any
  const existing = await favoritesService.listFavorites(
    { customer_id: customer.id, product_id: productId },
    { take: 1 }
  )
  if (!existing?.length) {
    await favoritesService.createFavorites([
      { customer_id: customer.id, product_id: productId },
    ])
  }
  res.json({ ok: true, favorited: true })
}

export async function DELETE(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const customer = (req as any).auth?.actor ?? (req as any).customer
  if (!customer?.id) return res.status(401).json({ message: "ابتدا وارد شوید" })
  const productId = (req.params as any).product_id as string
  if (!productId) return res.status(400).json({ message: "product_id الزامی است" })

  const favoritesService = req.scope.resolve(FAVORITES_MODULE) as any
  const existing = await favoritesService.listFavorites(
    { customer_id: customer.id, product_id: productId },
    { take: 1 }
  )
  if (existing?.length) {
    await favoritesService.deleteFavorites({ id: existing[0].id })
  }
  res.json({ ok: true, favorited: false })
}