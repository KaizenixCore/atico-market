import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { getHomeCategories, type CmsCategoryItem } from "@lib/data/content";
import { listCategories } from "@lib/data/categories";
import { type CategoryNode } from "@lib/util/categories";
import MobileCategoriesCarousel from "./MobileCategoriesCarousel";
import { CardShell, CardImage } from "./category-card-parts";

// G35-Fix2 — the presentational card pieces live in `category-card-parts.tsx` so the
// mobile carousel client island can reuse them WITHOUT pulling this Server Component
// (and its `@lib/data/*` / `next/headers` chain) into the client bundle.
export { CardShell, CardImage };
export type { MobileCard } from "./category-card-parts";

interface DisplayCat {
  id: string
  name: string
  /** "" ⇒ the CMS item is an empty shell (no live handle, no stored handle) — render the card WITHOUT a link. */
  handle: string
  /** null ⇒ no image available; the card renders a clean gradient panel. */
  image: string | null
  /** G35-Fix3 — optional mobile-art URL (carousel square cards); falls back to `image`. */
  mobileImage: string | null
  count?: string
  featured?: boolean
}

/**
 * G18 — index every id the LIVE tree contains, preferring the copy that carries
 * the visibility flags.
 *
 * Why this shape: the `/store/product-categories` payload does NOT return
 * `is_active` / `is_internal` / `deleted_at` on the FLAT rows — verified
 * experimentally: 0 of 39 flat rows carry them. Only the nested
 * `category_children` expansion carries them. So we index both, and the nested
 * (flag-carrying) copy wins because it is written last.
 */
export function indexLiveTree(all: CategoryNode[]): Map<string, CategoryNode> {
  const byId = new Map<string, CategoryNode>()
  for (const c of all) {
    if (!c?.id) continue
    if (!byId.has(c.id) || c.is_active !== undefined) byId.set(c.id, c)
  }
  for (const parent of all) {
    for (const child of parent?.category_children || []) {
      if (child?.id) byId.set(child.id, child)
    }
  }
  return byId
}

/**
 * G18b — OWNER AUTHORITY. The "دسته‌بندی محصولات" block is a MANUAL showcase
 * owned in the CMS: the owner picks each card's image, title and (implicitly)
 * target. It has NO logical dependency on the taxonomy table and must never be
 * gated by it.
 *
 * The live `product_category` tree is therefore an ENRICHER, not a doorman:
 *   • name   = titleOverride ← else live?.name ← else it.name
 *   • image  = it.image?.url  (always CMS — never from taxonomy)
 *   • handle = live?.handle  ← else it.handle  (live wins, so a rename by the
 *     owner does not break an already-published card; the CMS handles are
 *     snapshots and may be empty)
 *
 * An item is dropped ONLY when it is a genuinely empty shell: no title AND no
 * image AND no handle. A missing / inactive / soft-deleted category never
 * removes the card — it only means the card may render without a link.
 */
export function toDisplay(
  items: CmsCategoryItem[],
  liveTree: Map<string, CategoryNode>
): { cards: DisplayCat[]; unresolved: string[] } {
  const cards: DisplayCat[] = []
  const unresolved: string[] = []
  for (const it of items) {
    const live = liveTree.get(it.categoryId)
    if (!live && it.categoryId) unresolved.push(it.categoryId)
    const name = (it.titleOverride || "").trim() || live?.name || it.name || ""
    const image = it.image?.url || null
    const mobileImage = it.image?.mobileUrl || null // G35-Fix3 — fallback به دسکتاپ در کاروسل
    const handle = live?.handle || it.handle || ""
    // truly-empty shell only
    if (!name && !image && !handle) continue
    cards.push({ id: it.categoryId, name, image, mobileImage, handle, count: undefined })
  }
  return { cards, unresolved }
}

// G18b — C4 NOTE: the old fallback that injected the live TOP-LEVEL taxonomy
// into this block (liveFallback) was DELETED on purpose. This section is an
// owner-authored showcase, and an empty showcase must hide itself rather than
// display taxonomy rows the owner never picked. Never re-introduce it.

// G35-Fix2 — CardShell/CardImage moved to `./category-card-parts` (re-exported below)
// so the mobile carousel client island can reuse the exact same card markup.

export default async function CategoriesSection() {
  const cmsItems = await getHomeCategories();

  // Owner authority: the ONLY reason to hide this section is an empty
  // showcase. Zero CMS items ⇒ render nothing (never inject taxonomy rows).
  if (cmsItems.length === 0) {
    console.warn(
      "[home/categories] section hidden: the CMS 'categories' showcase has 0 items (taxonomy fallback removed by design)"
    );
    return null
  }

  // The live tree is consulted for fresher name/handle ONLY. It can never add
  // or drop a card that the owner authored.
  const liveNodes = (await listCategories().catch(() => [])) as CategoryNode[];
  const liveTree = indexLiveTree(liveNodes);
  const { cards: categories, unresolved } = toDisplay(cmsItems, liveTree);
  if (categories.length === 0) {
    console.warn(
      `[home/categories] section hidden: all ${cmsItems.length} CMS item(s) are empty shells (no title, no image, no handle)`
    );
    return null
  }
  if (unresolved.length > 0) {
    console.warn(
      `[home/categories] ${categories.length} card(s) rendered from CMS; ${unresolved.length} categoryId(s) not present in the live tree (their cards render without a link until the owner fixes the target): ${unresolved.join(", ")}`
    );
  }

  const featured = categories[0];
  const rest = categories.slice(1);

  return (
    <section className="bg-white rounded-xl shadow-sm mx-auto content-container my-3 overflow-hidden">
      {/* Section Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-gray-50">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-bold text-[#1a2744]">دسته‌بندی محصولات</h2>
        </div>
        <Link
          href="/categories"
          className="text-[#f47b20] text-sm font-medium hover:underline flex items-center gap-1"
        >
          <ChevronLeft size={16} />
          مشاهده همه
        </Link>
      </div>

      {/* Desktop Layout */}
      <div className="hidden lg:flex gap-2 p-4">
        {/* Featured large category */}
        <CardShell
          href={featured.handle ? `/categories/${featured.handle}` : null}
          className="relative flex-shrink-0 w-[220px] h-[300px] rounded-xl overflow-hidden group bg-gray-50"
        >
          <CardImage image={featured.image} alt={featured.name} sizes="220px" fit="contain" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
          <div className="absolute bottom-0 right-0 left-0 p-4 text-white">
            <p className="font-bold text-base">{featured.name}</p>
            <p className="text-xs text-white/80 mt-0.5">{featured.count ? `${featured.count} محصول` : ''}</p>
          </div>
        </CardShell>

        {/* Grid of other categories */}
        <div className="flex-1 grid grid-cols-4 grid-rows-2 gap-2">
          {rest.map((cat) => (
            <CardShell
              key={cat.id}
              href={cat.handle ? `/categories/${cat.handle}` : null}
              className="relative rounded-xl overflow-hidden group bg-gray-50 h-[145px]"
            >
              <CardImage image={cat.image} alt={cat.name} sizes="(min-width: 1024px) 290px, 45vw" fit="cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
              <div className="absolute bottom-0 right-0 left-0 p-3 text-white">
                <p className="font-semibold text-sm">{cat.name}</p>
                <p className="text-[11px] text-white/80">{cat.count ? `${cat.count} محصول` : ''}</p>
              </div>
            </CardShell>
          ))}
        </div>
      </div>

      {/* Mobile Layout — G35-Fix2: auto-playing, looping carousel with equal square
          cards (replaces the old squeezed 2-column grid; desktop is untouched). */}
      <div className="lg:hidden">
        <MobileCategoriesCarousel
          cards={categories.map((cat) => ({
            id: cat.id,
            name: cat.name,
            handle: cat.handle,
            image: cat.image,
            mobileImage: cat.mobileImage, // G35-Fix3 — اختیاری؛ fallback به دسکتاپ در کاروسل
            count: cat.count,
          }))}
        />
      </div>
    </section>
  );
}
