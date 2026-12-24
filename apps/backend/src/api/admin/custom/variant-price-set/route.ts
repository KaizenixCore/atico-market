import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { Modules } from "@medusajs/framework/utils"

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const variantId = req.query.variant_id as string
  if (!variantId) {
    return res.status(400).json({ message: "variant_id query parameter is required" })
  }

  try {
    const pricingModuleService = req.scope.resolve(Modules.PRICING) as any
    const prices = await pricingModuleService.listPrices({ variant_id: variantId })

    if (!prices?.length) {
      return res.status(404).json({ 
        message: `No prices found for variant ${variantId}`,
        variant_id: variantId
      })
    }

    const priceSetId = prices[0].price_set_id
    return res.json({
      variant_id: variantId,
      price_set_id: priceSetId
    })
  } catch (error: any) {
    return res.status(500).json({ 
      message: "Failed to resolve price_set_id",
      error: error?.message || String(error)
    })
  }
}
