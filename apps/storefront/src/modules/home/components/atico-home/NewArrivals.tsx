"use server";

import { getHomeNewArrivalsSettings, getMyFavorites } from "@lib/data/content";
import { getNewestProducts } from "@lib/data/products";
import { getRegion } from "@lib/data/regions";
import NewArrivalsSlider from "./NewArrivalsSlider";

/**
 * CM3-4 — server component: fetches CMS settings + real newest products
 * (created_at DESC), then delegates ALL rendering/interactivity to the client
 * NewArrivalsSlider. 0 products OR disabled OR no region -> returns null
 * (section hides gracefully — never empty cards, never crash).
 */
export default async function NewArrivals({ countryCode }: { countryCode: string }) {
  const settings = await getHomeNewArrivalsSettings()
  if (!settings || !settings.is_enabled) return null

  const region = await getRegion(countryCode)
  if (!region) return null

  const products = await getNewestProducts({ limit: settings.max_items, countryCode })
  if (!products.length) return null

  const favorites = await getMyFavorites()

  return (
    <NewArrivalsSlider
      title={settings.title}
      ctaLabel={settings.cta_label}
      ctaHref={settings.cta_href}
      products={products}
      favorites={favorites}
    />
  )
}
