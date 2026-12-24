import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { _bestSellersCacheClear } from "../lib/best-sellers-ranking"

/**
 * BS10 — invalidate the best-sellers ranking cache when an order completes.
 *
 * Medusa emits «order.placed» / «order.completed» on the event bus; when the
 * bus is available this clears the in-process cache so the next request
 * recomputes rankings from the fresh order data. The 20-min TTL is always-on
 * fallback if the event never fires (non-fatal — staleness bounded by TTL).
 */
export default async function bestSellersOrderHandler({
  event,
}: SubscriberArgs) {
  try {
    _bestSellersCacheClear()
    console.log(`[best-sellers] cache cleared on ${event.name}`)
  } catch (err: any) {
    console.error("[best-sellers] cache-clear handler failed:", err?.message)
  }
}

export const config: SubscriberConfig = {
  event: ["order.placed", "order.completed"],
}