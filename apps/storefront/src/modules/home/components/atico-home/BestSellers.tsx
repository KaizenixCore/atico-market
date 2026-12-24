import {
  getHomeBestSellersSettings,
  getHomeBestSellersRanking,
  getHomeBestSellersTabs,
  getHomeTopCategories,
  getMyFavorites,
} from "@lib/data/content"
import { getBestSellersProducts } from "@lib/data/products"
import { getRegion } from "@lib/data/regions"
import BestSellersCarousel from "./best-sellers-carousel"

/**
 * BS10/BS11 — homepage Best Sellers section (server).
 *
 * Both modes render through the SAME `<BestSellersCarousel>` (one rendering
 * path — the only difference is WHERE the product list came from):
 *   - AUTO (default): sales-ranked by the backend engine. Tabs are derived
 *     from the DATA: the ranking engine's per-category result must intersect
 *     the category's own live product links (getHomeBestSellersTabs), so a
 *     category only ever becomes a tab when it really contains qualifying
 *     best-selling products. Categories with no ranked products vanish — no
 *     empty/fallback tabs. «همه» = the global ranking, always first.
 *   - MANUAL: the admin-picked tabs (id/name/product_ids from the published
 *     settings) are used verbatim; the ranking is bypassed entirely.
 *     «همه» = the union of all manually picked products in admin order.
 */
export default async function BestSellers({ countryCode }: { countryCode: string }) {
  const settings = await getHomeBestSellersSettings()
  if (!settings) return null

  const region = await getRegion(countryCode)
  if (!region) return null

  const windowDays = settings.ranking_window_days
  const limit = settings.max_items
  // Autoplay + loop need more slides than the maximum visible count (5 at
  // desktop). AUTO mode therefore requests a fuller pool (engine clamps at 12);
  // max_items still soft-caps what the admin considers "per tab", but the
  // carousel auto-scrolls through the full ranked pool continuously.
  const rankLimit = Math.max(limit, 12)
  const favorites = await getMyFavorites()

  // ── MANUAL mode: explicit admin-picked tabs (no ranking calls at all) ──
  if (settings.mode === "manual") {
    const tabs = settings.manual_tabs.filter((t) => t.product_ids.length > 0)

    // «همه» = union of all manual ids in tab order (deduped), soft-capped.
    const allManual: string[] = []
    for (const t of tabs) {
      for (const id of t.product_ids) {
        if (!allManual.includes(id)) allManual.push(id)
        if (allManual.length >= limit) break
      }
      if (allManual.length >= limit) break
    }

    const [tabMaps, allProducts] = await Promise.all([
      Promise.all(
        tabs.map(async (t) => {
          const products = await getBestSellersProducts({ ids: t.product_ids.slice(0, limit), countryCode })
          return { id: t.id || t.name, name: t.name || "تب", products }
        })
      ),
      getBestSellersProducts({ ids: allManual.slice(0, limit), countryCode }),
    ])

    return (
      <BestSellersCarousel
        settings={settings}
        allProducts={allProducts}
        tabs={tabMaps}
        favorites={favorites}
      />
    )
  }

  // ── AUTO mode: sales-ranking engine + data-derived tabs ──
  const [topCategories, allIds, tabsInfo] = await Promise.all([
    getHomeTopCategories(),
    getHomeBestSellersRanking(null, windowDays, rankLimit),
    getHomeBestSellersTabs(settings.category_ids, windowDays, rankLimit),
  ])

  const allProducts = await getBestSellersProducts({ ids: allIds, countryCode })

  // Resolve admin-configured category ids → real top-level categories (admin
  // order preserved), then keep ONLY the categories that actually have
  // qualifying ranked products (C1 — no empty/fallback tabs) and show each
  // category's OWN products from the intersection the backend returned.
  const byId = new Map(topCategories.map((c) => [c.id, c]))
  const gated = tabsInfo
    .filter((t) => t.has_ranked && t.product_ids.length > 0)
    .map((t) => ({ category: byId.get(t.category_id), product_ids: t.product_ids }))
    .filter((t) => Boolean(t.category))

  const tabMaps = await Promise.all(
    gated.map(async ({ category, product_ids }) => ({
      id: category!.id,
      name: category!.name,
      products: await getBestSellersProducts({ ids: product_ids, countryCode }),
    }))
  )

  return (
    <BestSellersCarousel
      settings={settings}
      allProducts={allProducts}
      tabs={tabMaps}
      favorites={favorites}
    />
  )
}
