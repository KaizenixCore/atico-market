import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ModuleRegistrationName } from "@medusajs/framework/utils"
import { CONTENT_MODULE } from "../../../../modules/content"
import {
  resolveHero,
  resolveCategories,
  resolveAmazingOffers,
  resolveInspiringBanners,
  resolveBestSellers,
  resolveShopByRoom,
  resolveNewArrivals,
  resolveBrands,
  resolveBrandHref,
} from "@atico/content-core"
import { normalizeContentMedia } from "../../../../modules/content/media-normalizer"
import { BRAND_MODULE } from "../../../../modules/brand"
import {
  normalizeImageUrl,
  getMediaPublicBase,
} from "../../../../modules/modules/media-utils"

/** G45+G45.1 — one row of the «برندها» section (mirrors CmsBrandItem in the storefront). */
type HomeBrandItem = {
  id: string
  name: string
  slug: string | null
  href: string | null
  logo_url: string | null
}

/**
 * GET /store/content/home — public, requires publishable API key,
 * no admin auth.
 *
 * E3: returns ONLY published sections' `published_data`. draft_data, status,
 * timestamps and any internal bookkeeping are never exposed. If a published
 * section is empty (e.g. seeded), it hydrates from the content-core default so
 * the live site shows real content (E2 — zero visual change on first deploy).
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  try {
    const content = req.scope.resolve(CONTENT_MODULE) as any
    const sections = await content.listHomepageSections(
      { status: "published" },
      { order: { key: "ASC" } }
    )

    const result = await Promise.all((sections || []).map(async (s: any) => {
      let data = s.published_data ?? null
      // F8.5 — hydrate empty hero with the canonical default (single source).
      if (s.key === "hero") {
        data = resolveHero(data) as unknown as Record<string, unknown>
      }
      // گام 8 — categories: resolve + (read-only) attach name/handle from the
      // real catalog so the storefront can link to /categories/{handle}.
      if (s.key === "categories") {
        const resolved = resolveCategories(data)
        const ids = (resolved.items || [])
          .filter((i) => i.isActive !== false)
          .map((i) => i.categoryId)
        let lookup: Record<string, { name: string; handle: string }> = {}
        if (ids.length > 0) {
          try {
            const productModuleService = (req.scope as any).resolve(ModuleRegistrationName.PRODUCT)
            const cats = await productModuleService.listProductCategories(
              { id: ids },
              { take: 500, select: ["id", "name", "handle"] }
            )
            lookup = (cats || []).reduce((acc: any, c: any) => {
              acc[c.id] = { name: c.name, handle: c.handle }
              return acc
            }, {})
          } catch {
            // Read-only best-effort: fall back to titleOverride only.
          }
        }
        data = {
          ...resolved,
          items: resolved.items
            .filter((i) => i.isActive !== false)
            .map((i) => ({ ...i, name: lookup[i.categoryId]?.name || "", handle: lookup[i.categoryId]?.handle || "" })),
        } as unknown as Record<string, unknown>
      }
      // S4 — amazing_offers via the reusable section template: resolve the
      // settings-only block (title/subtitle/sale window/selection policy).
      if (s.key === "amazing_offers") {
        data = resolveAmazingOffers(data) as unknown as Record<string, unknown>
      }
      // R7 — inspiring_banners via the reusable section template.
      if (s.key === "inspiring_banners") {
        data = resolveInspiringBanners(data) as unknown as Record<string, unknown>
      }
            // BS10 — best_sellers via the reusable section template (settings only;
      // the storefront computes+ranks products from the /store/best-sellers API).
      if (s.key === "best_sellers") {
        data = resolveBestSellers(data) as unknown as Record<string, unknown>
      }
      // F4 — shop_by_room: resolve the room-card grid to defaults so an
      // empty/invalid payload never renders a broken section (E2 zero diff).
      // CM3-4a — STORE output = ACTIVE items only (deactivated cards stay in
      // the admin draft so they can be re-activated, but never render live).
      // resolveShopByRoom keeps all valid items (the admin GET needs them);
      // the active-only filter lives here, on the public read path.
      if (s.key === "shop_by_room") {
        const resolved = resolveShopByRoom(data)
        data = {
          ...resolved,
          items: (resolved.items || []).filter((i) => i.isActive !== false),
        } as unknown as Record<string, unknown>
      }
      // CM3-4 — new_arrivals via the reusable section template (settings only;
      // the storefront fetches real newest products from /store/new-arrivals).
      if (s.key === "new_arrivals") {
        data = resolveNewArrivals(data) as unknown as Record<string, unknown>
      }
      // G45.1 — «برندها»: settings-only section; the resolved rows are joined
      // LIVE on every read (never snapshotted in the row):
      //   auto   → all active brands, sort_order ASC then name ASC, capped
      //   manual → `manual_items` (custom), in exact order, active-only; a
      //            pre-G45.1 payload with only legacy `brand_ids` still resolves
      //            those ids live so the section doesn't vanish.
      // The whole join is inside its own try/catch: a brand-module hiccup must
      // degrade to `brands: []` (storefront hides the section) and NEVER take
      // down the entire homepage payload.
      if (s.key === "brands") {
        const block = resolveBrands(data)
        const settings = block.settings
        let brands: HomeBrandItem[] = []
        try {
          const brandService: any = req.scope.resolve(BRAND_MODULE)
          const mediaBase = getMediaPublicBase()
          const toAutoItem = (r: any): HomeBrandItem | null => {
            if (!r || typeof r.id !== "string" || typeof r.name !== "string") return null
            const logo = typeof r.logo_url === "string" ? r.logo_url.trim() : ""
            return {
              id: r.id,
              name: r.name,
              slug: typeof r.slug === "string" && r.slug ? r.slug : null,
              href: resolveBrandHref(null, r.slug),
              logo_url: logo ? normalizeImageUrl(logo, mediaBase) || null : null,
            }
          }

          const maxItems = Math.max(1, Number(settings.max_items) || 20)

          if (settings.mode === "manual") {
            const manual = (settings.manual_items || [])
              .filter((it: any) => it && it.is_active !== false)
              .slice(0, maxItems)
            const legacyIds = (settings.brand_ids || [])
              .filter((v) => typeof v === "string" && v.length > 0)
              .slice(0, maxItems)

            if (manual.length > 0) {
              brands = manual.map((it: any, i: number) => {
                const logo = typeof it.logo_url === "string" ? it.logo_url.trim() : ""
                return {
                  id: typeof it.id === "string" && it.id ? it.id : `manual-${i}`,
                  name: typeof it.name === "string" ? it.name : "",
                  slug: typeof it.slug === "string" && it.slug ? it.slug : null,
                  href: resolveBrandHref(it.href, it.slug),
                  logo_url: logo ? normalizeImageUrl(logo, mediaBase) || null : null,
                } as HomeBrandItem
              })
            } else if (legacyIds.length > 0) {
              // Soft-deleted rows are excluded by default; is_active is explicit.
              const rows: any[] = await brandService.listBrands(
                { id: legacyIds, is_active: true },
                { take: legacyIds.length }
              )
              const byId = new Map((rows || []).filter((r) => !r.deleted_at).map((r) => [r.id, r]))
              brands = legacyIds
                .map((id) => toAutoItem(byId.get(id)))
                .filter((b): b is HomeBrandItem => b !== null)
            }
          } else {
            const rows: any[] = await brandService.listBrands(
              { is_active: true },
              { take: maxItems, order: { sort_order: "ASC", name: "ASC" } }
            )
            brands = (rows || [])
              .filter((r) => !r.deleted_at)
              .map(toAutoItem)
              .filter((b): b is HomeBrandItem => b !== null)
          }
        } catch (e: any) {
          console.error("[store/content/home brands resolve]", e?.message || e)
          brands = []
        }
        data = { ...block, brands } as unknown as Record<string, unknown>
      }
      return { key: s.key, data: normalizeContentMedia(data) }
    }))

    res.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate")
    res.json({ sections: result, generated_at: new Date().toISOString() })
  } catch (e: any) {
    res.status(500).json({ message: "خطا در خواندن محتوا", error: e?.message })
  }
}