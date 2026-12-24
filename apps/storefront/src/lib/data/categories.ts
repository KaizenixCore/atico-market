import { sdk } from "@lib/config"
import { HttpTypes } from "@medusajs/types"

/**
 * PROD-HOTFIX-1 (P3) — the category tree is SHARED global data (header mega
 * menu, mobile menu, store rail, category pages, sitemap).
 *
 * PROD-HOTFIX-1 established that revalidateTag/revalidatePath are NOT
 * reliably expiring Next's fetch-cache in this setup (verified: after a
 * category deactivate + revalidate the cached PRESENT response kept being
 * served for 600s). Correctness requirement: a deactivated/deleted category
 * must disappear IMMEDIATELY. Therefore these fetches are always-fresh
 * (`revalidate: 0` — Next's "never serve stale" semantic) and the backend
 * /store/product-categories route is `Cache-Control: no-store` so no
 * intermediate layer can poison them either.
 */
export const CATEGORIES_TAG = "categories"

/**
 * G54-B — explicit field whitelist for the SHARED tree (header mega menu, side
 * menu, home categories showcase, store rail).
 *
 * Measured against the live store API (same 41 roots / 77 nodes either way):
 *   before: `*category_children, *products, *parent_category,
 *            *parent_category.parent_category`  → 1,138,302 B (1,111.6 KB)
 *   after : this whitelist                      →    63,748 B (  62.3 KB)  −94.4%
 *
 * Every kept field has a verified consumer:
 *   id,name,handle,description            → links + mega-menu labels/subtitle
 *   rank,is_active,is_internal,deleted_at → util/categories isVisibleCategory()/byRankNameId()
 *   parent_category_id                    → getTopLevelCategories() root test
 *   metadata                              → CategoryIcon (metadata.thumbnail_url)
 *   category_children                     → getVisibleChildren() + child counts
 *   parent_category (ONE level only)      → kept for safety; the 2nd level had
 *                                           no consumer and is what multiplied
 *                                           every node into its ancestors.
 * Dropped: `*products` (0 consumers storefront-wide — grepped) and the
 * `parent_category.parent_category` expansion. Nested children still carry
 * is_active/is_internal/rank/deleted_at (verified on the live API for every
 * variant tested), so ordering and visibility are unchanged.
 */
const LIST_CATEGORY_FIELDS =
  "id,name,handle,description,rank,is_active,is_internal,deleted_at,parent_category_id,metadata,*category_children,*parent_category"

export const listCategories = async (query?: Record<string, unknown>) => {
  const limit = query?.limit || 100

  return sdk.client
    .fetch<{ product_categories: HttpTypes.StoreProductCategory[] }>(
      "/store/product-categories",
      {
        query: {
          fields: LIST_CATEGORY_FIELDS,
          limit,
          ...query,
        },
        next: { tags: [CATEGORIES_TAG], revalidate: 0 },
      }
    )
    .then(({ product_categories }) => product_categories)
}

/**
 * G54-B — `*products` removed here too (0 consumers storefront-wide).
 * The DEEP ancestor chain is KEPT on purpose: breadcrumbs walk it recursively
 * (`categories/[...category]/page.tsx` → `walk(c.parent_category)`, and
 * `modules/products/templates/index.tsx` → `while (current?.parent_category)`),
 * so this fetcher is deliberately NOT narrowed to one level.
 */
export const getCategoryByHandle = async (categoryHandle: string[]) => {
  const handle = `${categoryHandle.join("/")}`

  return sdk.client
    .fetch<HttpTypes.StoreProductCategoryListResponse>(
      `/store/product-categories`,
      {
        query: {
          fields: "*category_children, *parent_category, *parent_category.parent_category.parent_category",
          handle,
        },
        next: { tags: [CATEGORIES_TAG], revalidate: 0 },
      }
    )
    .then(({ product_categories }) => product_categories[0])
}
