import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CONTENT_MODULE } from "../../../../../modules/content"
import {
  resolveShopByRoom,
  type ShopByRoomBlock,
} from "@atico/content-core"
import { normalizeContentMedia } from "../../../../../modules/content/media-normalizer"

const KEY = "shop_by_room"

/**
 * GET  /admin/content/home/shop-by-room   → current draft + published (auth required)
 * PUT  /admin/content/home/shop-by-room   → save draft OR publish (auth required)
 *
 * Mirrors the categories route (D1): draft_data is the live draft, publishing
 * copies draft → published. This section publishes INDEPENDENTLY of Hero
 * and categories (R3).
 */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const section = await content.getSection(KEY)

  res.json({
    key: KEY,
    status: section?.status || "draft",
    published_at: section?.published_at || null,
    draft: section?.draft_data
      ? normalizeContentMedia(resolveShopByRoom(section.draft_data))
      : section?.published_data
        ? normalizeContentMedia(resolveShopByRoom(section.published_data))
        : normalizeContentMedia(resolveShopByRoom(null)),
    published: section?.published_data
      ? normalizeContentMedia(resolveShopByRoom(section.published_data))
      : null,
  })
}

export async function PUT(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const body = (req.body || {}) as {
    draft?: unknown
    publish?: boolean
  }

  const rawItems = Array.isArray((body.draft as any)?.items)
    ? (body.draft as any).items
    : []

  // CM3-3.5 — hard cap (defense in depth, not just UI): the homepage grid is
  // built for exactly 5 slots; a 6th would break the visual layout. Reject
  // any save/publish payload with >5 items regardless of the client.
  if (rawItems.length > 5) {
    return res.status(400).json({ message: "این بخش حداکثر ۵ فضا می‌پذیرد." })
  }

  // Anti-disaster guard (گام 8): never publish with zero active room cards,
  // mirroring the categories route so the homepage grid never goes blank.
  if (body.publish) {
    const activeCount = rawItems.filter((i: any) => i?.isActive !== false).length
    if (activeCount === 0) {
      return res.status(400).json({
        message: "انتشار با صفر کارت فعال مجاز نیست؛ حداقل یک فضا فعال انتخاب کنید.",
      })
    }
    const parsed = normalizeContentMedia(resolveShopByRoom(body.draft as ShopByRoomBlock | undefined)) as unknown as ShopByRoomBlock
    const updated = await content.upsertSection(KEY, {
      title: "خرید بر اساس فضای خانه",
      status: "published",
      draft_data: parsed as unknown as Record<string, unknown>,
      published_data: parsed as unknown as Record<string, unknown>,
      published_at: new Date(),
    })
    await notifyStoreContentInvalidation()
    return res.json({ key: KEY, status: updated.status, published_at: updated.published_at })
  }

  // Save draft only (live site unchanged)
  const parsed = normalizeContentMedia(resolveShopByRoom(body.draft as ShopByRoomBlock | undefined)) as unknown as ShopByRoomBlock
  const updated = await content.upsertSection(KEY, {
    title: "خرید بر اساس فضای خانه",
    status: "draft",
    draft_data: parsed as unknown as Record<string, unknown>,
  })

  return res.json({ key: KEY, status: updated.status, draft: parsed })
}

/** E4 — best-effort invalidation of the storefront cache (same as hero/categories). */
async function notifyStoreContentInvalidation(): Promise<void> {
  const url = process.env.STOREFRONT_REVALIDATE_URL
  if (!url) return
  try {
    const headers: Record<string, string> = {}
    const secret = process.env.CONTENT_REVALIDATE_SECRET
    if (secret) headers["x-revalidate-token"] = secret

    const controller = new AbortController()
    const t = setTimeout(() => controller.abort(), 3000)
    await fetch(url, { method: "POST", headers, signal: controller.signal })
    clearTimeout(t)
  } catch {
    // Non-fatal: TTL cache will refresh shortly.
  }
}
