import { MetadataRoute } from "next"
import { getBaseURL } from "@lib/util/env"
import { getServerBackendUrl } from "@lib/server-backend-url"

/**
 * Dynamic sitemap — https://aticomarket.com/sitemap.xml
 *
 * Rules:
 *  - Only the DEFAULT locale/country (ir) is listed as a primary URL.
 *    Other locales are NOT emitted as separate entries (that would look like
 *    duplicate content to Google); they only appear as hreflang alternates on
 *    the homepage. Every localized page also emits its own canonical+hreflang
 *    via `generateMetadata`.
 *  - Products are fetched paginated (limit=100) — never all at once — so the
 *    sitemap stays fast and never runs into Medusa timeouts on large catalogs.
 *  - Google's per-sitemap limit is 50k URLs; we stop fetching past that.
 *  - Revalidated every 6h (`revalidate = 21600`); product catalogs don't change
 *    hourly, this keeps API pressure at a minimum.
 *  - Every fetch is wrapped so an API timeout degrades to the static pages
 *    instead of failing the whole sitemap.
 *  - Served from the storefront domain (proxied Nginx → Next :8000). There is
 *    no proxy_cache on the storefront location, so /sitemap.xml is never
 *    stale-cached by the Nginx API cache layer.
 */

export const revalidate = 21600

const MAX_URLS = 50_000
const BATCH_SIZE = 100

const BASE_URL = getBaseURL()
const DEFAULT_COUNTRY = (
  process.env.NEXT_PUBLIC_DEFAULT_REGION || "ir"
).toLowerCase()

const BACKEND_URL = getServerBackendUrl()
const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY

/** Static, locale-independent routes appended under /{country}/... */
const STATIC_ROUTES = ["", "/store", "/rules", "/faq"]

type CategoryNode = {
  handle?: string | null
  name?: string | null
  category_children?: CategoryNode[]
  parent_category?: CategoryNode | CategoryNode[] | null
}

/**
 * Collects every category handle chain (root → leaf) from the category tree.
 * The `[...category]` route accepts nested segments, so a child of a parent
 * must be listed as /categories/{parent}/{child}. Falls back to the flat
 * handle when depth resolution fails.
 */
function collectCategoryPaths(
  nodes: CategoryNode[] | undefined,
  chain: string[] = [],
  out: string[] = []
): string[] {
  if (!Array.isArray(nodes)) return out
  for (const node of nodes) {
    const handle = node?.handle
    if (!handle) continue
    const nextChain = [...chain, handle]
    out.push(nextChain.join("/"))
    collectCategoryPaths(
      node.category_children as CategoryNode[] | undefined,
      nextChain,
      out
    )
  }
  return out
}
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = BASE_URL.replace(/\/$/, "")
  const urls: MetadataRoute.Sitemap["0"][] = []
  const seen = new Set<string>()

  const pushUrl = (
    path: string,
    lastModified?: string,
    changeFrequency?: string,
    priority?: number
  ) => {
    const url = `${base}/${DEFAULT_COUNTRY}${path}`
    if (seen.has(url)) return
    seen.add(url)
    urls.push({
      url,
      ...(lastModified ? { lastModified } : {}),
      ...(changeFrequency ? { changeFrequency } : {}),
      ...(priority !== undefined ? { priority } : {}),
    } as MetadataRoute.Sitemap["0"])
  }

  // ── 1) Static pages (always, even when the API is down) ──────────────────
  for (const route of STATIC_ROUTES) {
    pushUrl(route === "" ? "" : route, undefined, "weekly", route === "" ? 1 : 0.8)
  }

  // ── 2) Product categories (tree → nested handles) ────────────────────────
  try {
    if (BACKEND_URL && PUBLISHABLE_KEY) {
      const res = await fetch(
        `${BACKEND_URL}/store/product-categories?fields=*category_children&limit=100`,
        {
          headers: { "x-publishable-api-key": PUBLISHABLE_KEY },
          next: { revalidate: 21600, tags: ["sitemap-categories"] },
        }
      )
      if (res.ok) {
        const data = (await res.json()) as {
          product_categories?: CategoryNode[]
        }
        const paths = collectCategoryPaths(data.product_categories)
        for (const path of paths) {
          if (seen.size >= MAX_URLS) break
          pushUrl(`/categories/${path}`, undefined, "weekly", 0.7)
        }
      }
    }
  } catch {
    // API timeout → sitemap still serves static pages
  }

  // ── 3) Products (paginated, never all at once) ───────────────────────────
  try {
    if (BACKEND_URL && PUBLISHABLE_KEY) {
      let offset = 0
      while (seen.size < MAX_URLS) {
        const res = await fetch(
          `${BACKEND_URL}/store/products?limit=${BATCH_SIZE}&offset=${offset}&fields=handle,updated_at`,
          {
            headers: { "x-publishable-api-key": PUBLISHABLE_KEY },
            next: { revalidate: 21600, tags: ["sitemap-products"] },
          }
        )
        if (!res.ok) break
        const data = (await res.json()) as {
          products?: { handle?: string | null; updated_at?: string }[]
          count?: number
        }
        const products = data.products ?? []
        const count = data.count ?? offset + products.length

        for (const product of products) {
          if (!product?.handle) continue
          if (seen.size >= MAX_URLS) break
          pushUrl(
            `/products/${product.handle}`,
            product.updated_at,
            "weekly",
            0.5
          )
        }

        // Bounded pagination: stop when covered the full list or hit 50k.
        if (offset + products.length >= count || products.length === 0) break
        offset += BATCH_SIZE
      }
    }
  } catch {
    // API timeout → products omitted, static pages still served
  }

  return urls
}