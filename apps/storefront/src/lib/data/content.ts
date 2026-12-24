import { sdk } from "@lib/config"
import { getAuthHeaders } from "./cookies"
import type { HttpTypes } from "@medusajs/types"

export type CmsHeroSlide = {
  id: string
  image: { url: string; alt: string; mobileUrl?: string }
  /**
   * G12 — whole-image link carrier (`href`); the entire slide image is
   * clickable. `label` is deprecated and no longer rendered.
   */
  cta1?: { label?: string; href: string; newTab?: boolean } | null
  /** @deprecated G12 — button 2 removed from UI and storefront. */
  cta2?: { label?: string; href: string; newTab?: boolean } | null
  /** @deprecated G12 — overlay/scrim removed; retained for backward-compat payloads. */
  overlay?: number
  /** @deprecated G12 — not rendered. */
  title?: string
  /** @deprecated G12 — not rendered. */
  subtitle?: string
  isActive?: boolean
}

export type CmsCategoryItem = {
  categoryId: string
  /** G35-Fix3 — `mobileUrl` (همانند hero) داخل همان media است؛ تصویر موبایل اختیاری. */
  image: { url: string; alt: string; mobileUrl?: string }
  mobileImage?: { url: string; alt: string } | null
  titleOverride?: string
  isActive?: boolean
  /** Attached read-only at store time from the catalog (L2 — never written). */
  name?: string
  handle?: string
}

/**
 * F4/CM-2 — one room card of the "خرید بر اساس فضای خانه" grid. The `id` is
 * the FIXED SVG icon key (kitchen/living/bedroom/laundry/smarthome, R5);
 * `icon` is the emoji fallback for unknown/future keys. `image.url` is the
 * card image path (same media pipeline as hero/categories).
 */
export type CmsShopByRoomItem = {
  id: string
  name: string
  icon: string
  image: { url: string; alt: string }
  href: string
  isActive?: boolean
}

/** CM3-3.5 — published shop-by-room section: settings.title (admin-editable) + the ≤5 cards. */
export type CmsShopByRoomSection = {
  settings: { title: string }
  items: CmsShopByRoomItem[]
}

export type CmsInspiringBannerItem = {
  id: string
  /** G12 — whole-image destination; the whole banner card is the link. `label` is deprecated. */
  cta: { label?: string; href: string; newTab?: boolean }
  image: { url: string; alt: string; width?: number; height?: number }
  /** @deprecated G12 — scrim removed; retained for backward-compat payloads. */
  scrim?: 'auto' | 'dark' | 'light'
  /** @deprecated G12 — text overlay removed. */
  text_align?: 'start' | 'center'
  /** @deprecated G12 — button overlay removed. */
  ctaVariant?: 'primary' | 'navy'
  /** @deprecated G12 — not rendered. */
  title?: string
  /** @deprecated G12 — not rendered. */
  subtitle?: string
  isActive?: boolean
  sort_order?: number
}

export type CmsInspiringBanners = {
  settings: { title: string; subtitle: string; layout: '2-up' | '3-up' }
  items: CmsInspiringBannerItem[]
}

/** BS11 — one manual-mode tab definition (persisted in the settings schema). */
export type CmsBestSellersManualTab = {
  id: string
  name: string
  category_id: string | null
  product_ids: string[]
}

/** BS10/BS11 — published best-sellers section settings. */
export type CmsBestSellersSettings = {
  title: string
  subtitle: string
  cta_label: string
  cta_href: string
  max_items: number
  ranking_window_days: '7' | '30' | '90'
  category_ids: string[]
  /** auto = sales ranking (default); manual = admin-picked tabs. */
  mode: 'auto' | 'manual'
  manual_tabs: CmsBestSellersManualTab[]
  is_enabled: boolean
}

export type CmsBestSellersTab = {
  id: string
  name: string
  products: HttpTypes.StoreProduct[]
}

/** CM3-4 — published "تازه‌های آتیکو" section settings (no tabs, auto newest-first). */
export type CmsNewArrivalsSettings = {
  title: string
  cta_label: string
  cta_href: string
  max_items: number
  is_enabled: boolean
}

/**
 * G45/G45.1 — one brand as resolved by /store/content/home for the «برندها» section.
 * The backend resolves the list live from the brand module (never stored in the
 * section row): auto = all active sorted by sort_order ASC then name; manual =
 * only the configured manual_items (custom) in their exact order. `slug: null`
 * means there is no /brands/:slug page; `href` (optional) is the explicit link
 * from a manual item — it wins over slug, and when both are absent the card is
 * NOT clickable.
 */
export type CmsBrandItem = {
  id: string
  name: string
  slug: string | null
  /** G45.1 — explicit destination (internal "/..." or https://); null = not clickable. */
  href?: string | null
  logo_url: string | null
}

/** G45 — published «برندها» section settings. */
export type CmsBrandsSettings = {
  title: string
  mode: 'auto' | 'manual'
  max_items: number
  is_enabled: boolean
}

/** G45 — fully resolved «برندها» section the storefront renders. */
export type CmsBrandsSection = {
  title: string
  mode: 'auto' | 'manual'
  is_enabled: boolean
  brands: CmsBrandItem[]
}

type HomeContentResponse = {
  sections?: Array<{
    key: string
    data:
      | { slides?: CmsHeroSlide[] }
      | { items?: CmsCategoryItem[]; settings?: { title?: string; showAllLink?: string } }
      | { items?: CmsShopByRoomItem[]; settings?: { title?: string } }
      | { settings?: CmsNewArrivalsSettings }
      | { settings?: CmsBrandsSettings; brands?: CmsBrandItem[] }
      | null
  }>
}

/** Cache tag for the homepage content — used by ISR and publish invalidation (E4). */
export const CONTENT_HOME_TAG = "content-home"

/**
 * Server-side fetch of the CMS homepage content (SSR, ISR-cached 60s).
 *
 * E1 fallback contract:
 *   - On any error/timeout OR when the hero has no published slides, returns []
 *   -> the client HeroSlider falls back to the exact current mock content,
 *      so the homepage never breaks (no white screen / no throw).
 *
 * E4 invalidation: the fetch is tagged + revalidated every 60s (stale-while-revalidate).
 * An admin Publish can trigger an on-demand `revalidateTag(CONTENT_HOME_TAG)` to make
 * the live site update immediately (see /api/revalidate-content).
 */
export async function getHomeHeroSlides(): Promise<CmsHeroSlide[]> {
  try {
    const data = await sdk.client.fetch<HomeContentResponse>("/store/content/home", {
      next: { tags: [CONTENT_HOME_TAG], revalidate: 60 },
    })
    const hero = data?.sections?.find((s) => s.key === "hero")
    const slides = hero?.data && "slides" in hero.data ? hero.data.slides : undefined
    if (!slides || slides.length === 0) return []
    return slides
  } catch {
    return []
  }
}

/**
 * گام 8 — fetch published CMS categories section.
 * E1 fallback: on error OR empty/no active items → returns [] so the client
 * CategoriesSection falls back to the exact current mock (zero regression).
 */
export async function getHomeCategories(): Promise<CmsCategoryItem[]> {
  try {
    const data = await sdk.client.fetch<HomeContentResponse>("/store/content/home", {
      next: { tags: [CONTENT_HOME_TAG], revalidate: 60 },
    })
    const cat = data?.sections?.find((s) => s.key === "categories")
    const items = cat?.data && "items" in cat.data ? (cat.data.items as CmsCategoryItem[]) : undefined
    if (!items || items.length === 0) return []
    return items.filter((i) => i.isActive !== false)
  } catch {
    return []
  }
}

/**
 * F4/CM-2 — fetch published CMS shop-by-room section.
 * E1 fallback: on error OR empty/no active cards → returns an EMPTY section
 * ({ settings: { title: "" }, items: [] }) so the client ShopByRoom component
 * falls back to the exact current static array + static heading
 * (zero visual diff on first deploy, R1 / CM3-3.5).
 */
export async function getHomeShopByRoom(): Promise<CmsShopByRoomSection> {
  try {
    const data = await sdk.client.fetch<HomeContentResponse>("/store/content/home", {
      next: { tags: [CONTENT_HOME_TAG], revalidate: 60 },
    })
    const sec = data?.sections?.find((s) => s.key === "shop_by_room")
    const secData = sec?.data
    const items = secData && "items" in secData ? (secData.items as CmsShopByRoomItem[] | undefined) : undefined
    const title = secData && "settings" in secData && typeof secData.settings?.title === "string" ? secData.settings.title : ""
    if (!items || items.length === 0) return { settings: { title }, items: [] }
    return {
      settings: { title },
      items: items.filter((i) => i.isActive !== false),
    }
  } catch {
    return { settings: { title: "" }, items: [] }
  }
}

/**
 * CM3-4 — fetch published CMS new-arrivals section settings.
 * Returns null on error/absent/disabled → the storefront NewArrivals section
 * hides itself entirely (no mock, no empty cards, never crashes).
 */
export async function getHomeNewArrivalsSettings(): Promise<CmsNewArrivalsSettings | null> {
  try {
    const data = await sdk.client.fetch<HomeContentResponse>("/store/content/home", {
      next: { tags: [CONTENT_HOME_TAG], revalidate: 60 },
    })
    const sec = data?.sections?.find((s) => s.key === "new_arrivals")
    const settings = sec?.data && "settings" in sec.data ? (sec.data.settings as CmsNewArrivalsSettings | undefined) : undefined
    if (!settings) return null
    return {
      title: settings.title || "تازه‌های آتیکو",
      cta_label: settings.cta_label || "مشاهده تازه‌ها",
      cta_href: settings.cta_href || "/store?sortBy=created_at",
      max_items: Number.isFinite(settings.max_items) && settings.max_items > 0 ? Math.min(12, settings.max_items) : 5,
      is_enabled: settings.is_enabled !== false,
    }
  } catch {
    return null
  }
}

/**
 * G45 — fetch the published CMS «برندها» section (settings + brand list already
 * resolved backend-side). Returns null when the section is absent/disabled or
 * the resolved brand list is empty → caller renders NOTHING (no hardcoded fallback).
 */
export async function getHomeBrandsSection(): Promise<CmsBrandsSection | null> {
  try {
    const data = await sdk.client.fetch<HomeContentResponse>("/store/content/home", {
      next: { tags: [CONTENT_HOME_TAG], revalidate: 60 },
    })
    const sec = data?.sections?.find((s) => s.key === "brands")
    const d = sec?.data
    const settings = d && "settings" in d ? (d.settings as CmsBrandsSettings | undefined) : undefined
    const brands = d && "brands" in d ? (d.brands as CmsBrandItem[] | undefined) : undefined
    if (!settings || !Array.isArray(brands) || brands.length === 0) return null
    return {
      title: settings.title || "برندهایی که به آن‌ها اعتماد داریم",
      mode: settings.mode === "manual" ? "manual" : "auto",
      is_enabled: settings.is_enabled !== false,
      brands: brands
        .filter((b) => b && typeof b.id === "string" && typeof b.name === "string")
        .map((b) => ({
          id: b.id,
          name: b.name,
          slug: typeof b.slug === "string" && b.slug ? b.slug : null,
          href: typeof b.href === "string" && b.href ? b.href : null,
          logo_url: typeof b.logo_url === "string" && b.logo_url ? b.logo_url : null,
        })),
    }
  } catch {
    return null
  }
}

/**
 * گام S4 — fetch published CMS amazing_offers section.
 * E1 fallback: on error OR section disabled/absent → returns null so the client
 * AmazingOffers component hides itself entirely (no mock, no broken render).
 */
export async function getHomeAmazingOffers(): Promise<{
  title: string
  subtitle: string
  sale_ends_at: string
  selection_mode: 'auto' | 'manual'
  manual_product_ids: string[]
  max_items: number
  is_enabled: boolean
  promo: {
    eyebrow: string
    heading_1: string
    heading_2: string
    subtitle: string
    image_url: string
    cta_label: string
    cta_href: string
  }
} | null> {
  try {
    const data = await sdk.client.fetch<HomeContentResponse>("/store/content/home", {
      next: { tags: [CONTENT_HOME_TAG], revalidate: 60 },
    })
    const sec = data?.sections?.find((s) => s.key === "amazing_offers")
    const settings = sec?.data && "settings" in sec.data ? (sec.data as any).settings : undefined
    if (!settings || settings.is_enabled === false) return null
    const p = settings.promo || {}
    // Title-split fallback for heading lines (legacy drafts that only set title).
    const tokens = (settings.title || "پیشنهادهای شگفت‌انگیز").split(" ")
    const fallback2 = tokens.length > 1 ? tokens[tokens.length - 1] : "شگفت‌انگیز"
    const fallback1 = tokens.length > 1 ? tokens.slice(0, -1).join(" ") : settings.title
    return {
      title: settings.title || "پیشنهادهای شگفت‌انگیز",
      subtitle: settings.subtitle || "",
      sale_ends_at: typeof settings.sale_ends_at === "string" ? settings.sale_ends_at : "",
      selection_mode: settings.selection_mode === "manual" ? "manual" : "auto",
      manual_product_ids: Array.isArray(settings.manual_product_ids) ? settings.manual_product_ids : [],
      max_items: typeof settings.max_items === "number" && settings.max_items > 0 ? settings.max_items : 5,
      is_enabled: settings.is_enabled !== false,
      promo: {
        eyebrow: typeof p.eyebrow === "string" && p.eyebrow ? p.eyebrow : "فرصت محدود",
        heading_1: typeof p.heading_1 === "string" && p.heading_1 ? p.heading_1 : fallback1,
        heading_2: typeof p.heading_2 === "string" && p.heading_2 ? p.heading_2 : fallback2,
        subtitle: typeof p.subtitle === "string" ? p.subtitle : "",
        image_url: typeof p.image_url === "string" ? p.image_url : "",
        cta_label: typeof p.cta_label === "string" && p.cta_label ? p.cta_label : "مشاهده همه پیشنهادها",
        cta_href: typeof p.cta_href === "string" && p.cta_href ? p.cta_href : "/store?on_sale=true",
      },
    }
  } catch (err) {
    // R7-0.3 — a configured+active section must never vanish silently.
    console.warn("[content] getHomeAmazingOffers failed to resolve settings:", err)
    return null
  }
}

export async function getHomeInspiringBanners(): Promise<CmsInspiringBanners | null> {
  try {
    const data = await sdk.client.fetch<HomeContentResponse>("/store/content/home", {
      next: { tags: [CONTENT_HOME_TAG], revalidate: 60 },
    })
    const sec = data?.sections?.find((s) => s.key === "inspiring_banners")
    if (!sec?.data || !("items" in sec.data)) {
      console.warn("[content] inspiring_banners section missing from published content")
      return null
    }
    const raw = sec.data as unknown as CmsInspiringBanners
    const settings = raw.settings || { title: "بنرهای الهام‌بخش", subtitle: "", layout: "2-up" as const }
    const items = Array.isArray(raw.items)
      ? raw.items.filter((i) => i.isActive !== false)
      : []
    if (items.length === 0) {
      // 0.3 — configured+active but nothing eligible → warn, still return null (hidden).
      console.warn(
        `[content] inspiring_banners has no active items (settings.title=${settings.title}, total=${Array.isArray(raw.items) ? raw.items.length : 0}). Rendered as hidden.`
      )
      return null
    }
    return { settings, items }
  } catch (err) {
    console.warn("[content] getHomeInspiringBanners failed:", err)
    return null
  }
}
/**
 * BS10/BS11 — published best-sellers section SETTINGS (title/subtitle/cta/tabs/
 * window/mode). The AUTO ranking is computed separately per tab (server-side)
 * and never stored in the content schema; MANUAL mode carries its own explicit
 * tab definitions (id/name/product_ids) persisted here.
 */
export async function getHomeBestSellersSettings(): Promise<CmsBestSellersSettings | null> {
  try {
    const data = await sdk.client.fetch<HomeContentResponse>("/store/content/home", {
      next: { tags: [CONTENT_HOME_TAG], revalidate: 60 },
    })
    const sec = data?.sections?.find((s) => s.key === "best_sellers")
    const settings = sec?.data && "settings" in sec.data ? (sec.data as any).settings : undefined
    if (!settings || settings.is_enabled === false) return null
    const manualTabs = Array.isArray(settings.manual_tabs)
      ? (settings.manual_tabs as any[])
          .filter((t) => t && typeof t === "object")
          .map((t) => ({
            id: typeof t.id === "string" ? t.id : "",
            name: typeof t.name === "string" ? t.name : "",
            category_id: typeof t.category_id === "string" ? t.category_id : null,
            product_ids: Array.isArray(t.product_ids)
              ? t.product_ids.filter((x: unknown): x is string => typeof x === "string")
              : [],
          }))
      : []
    return {
      title: typeof settings.title === "string" && settings.title ? settings.title : "پرفروش‌ترین‌های آتیکو",
      subtitle: typeof settings.subtitle === "string" ? settings.subtitle : "",
      cta_label: typeof settings.cta_label === "string" && settings.cta_label ? settings.cta_label : "مشاهده همه",
      cta_href:
        typeof settings.cta_href === "string" && settings.cta_href ? settings.cta_href : "/store?sortBy=best_sellers",
      max_items: typeof settings.max_items === "number" && settings.max_items > 0 ? settings.max_items : 5,
      ranking_window_days: settings.ranking_window_days === "7" || settings.ranking_window_days === "90" ? settings.ranking_window_days : "30",
      category_ids: Array.isArray(settings.category_ids) ? settings.category_ids : [],
      mode: settings.mode === "manual" ? "manual" : "auto",
      manual_tabs: manualTabs,
      is_enabled: settings.is_enabled !== false,
    }
  } catch (err) {
    console.warn("[content] getHomeBestSellersSettings failed:", err)
    return null
  }
}

/** BS10 — top-level categories for the tabs (from the real catalog). */
export async function getHomeTopCategories(): Promise<{ id: string; name: string; handle: string }[]> {
  try {
    const res = await sdk.client.fetch<{ categories: { id: string; name: string; handle: string }[] }>(
      "/store/categories/top-level",
      // PROD-HOTFIX-1 (P3) — the tabs pull the same category tree as the nav.
      // Always-fresh (revalidate: 0): a deactivated category must vanish from
      // the tabs immediately, and tag invalidation proved unreliable in prod.
      { next: { tags: [CONTENT_HOME_TAG, "categories"], revalidate: 0 } }
    )
    return res?.categories || []
  } catch (err) {
    console.warn("[content] getHomeTopCategories failed:", err)
    return []
  }
}

/** BS10 — computed ranking for one tab (auto, sales-ranked, cached server-side 20min). */
export async function getHomeBestSellersRanking(
  categoryId: string | null,
  windowDays: string,
  limit: number
): Promise<string[]> {
  try {
    const res = await sdk.client.fetch<{ product_ids: string[] }>("/store/best-sellers", {
      query: {
        category: categoryId || "all",
        window_days: windowDays,
        limit,
      },
      cache: "no-store",
    })
    return res?.product_ids || []
  } catch (err) {
    console.warn("[content] getHomeBestSellersRanking failed:", err)
    return []
  }
}

/**
 * BS11 — auto-mode tab gating. For the admin-configured category ids, returns
 * which categories ACTUALLY contain qualifying best-selling products
 * (`has_ranked`) together with that category's OWN ranked product ids (ranked
 * ∩ live product↔category links). A category with no qualifying products is
 * simply not rendered as a tab — no empty/fallback tabs. Reuses the ranking
 * engine backend-side; this is the only AUTO tab source for the storefront.
 */
export async function getHomeBestSellersTabs(
  categoryIds: string[],
  windowDays: string,
  limit: number
): Promise<{ category_id: string; has_ranked: boolean; product_ids: string[] }[]> {
  if (!categoryIds?.length) return []
  try {
    const res = await sdk.client.fetch<{ tabs: { category_id: string; has_ranked: boolean; product_ids: string[] }[] }>(
      "/store/best-sellers/tabs",
      {
        query: { category_ids: categoryIds.join(","), window_days: windowDays, limit },
        cache: "no-store",
      }
    )
    return res?.tabs || []
  } catch (err) {
    console.warn("[content] getHomeBestSellersTabs failed:", err)
    return []
  }
}

/** BS10 — the current customer's favorited product ids (empty when anonymous). */
export async function getMyFavorites(): Promise<string[]> {
  try {
    const headers = await getAuthHeaders()
    const res = await sdk.client.fetch<{ favorites: string[] }>("/store/customers/me/favorites", {
      headers,
      cache: "no-store",
    })
    return res?.favorites || []
  } catch {
    return []
  }
}