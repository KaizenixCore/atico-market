import { z } from "zod"
import { mediaSchema } from "../media"

/**
 * Shop By Room (F4) block schema — the single source of truth for the
 * "خرید بر اساس فضای خانه" grid on the homepage.
 *
 * Mirrors the current static `shopByRoom` array (see atico-home-data.ts):
 *   - `id` is one of the FIXED icon keys (kitchen/living/bedroom/laundry/
 *     smarthome) — it selects the inline SVG the same way roomIcons[id]
 *     did before (R5: keys stay fixed strings).
 *   - `icon` is the emoji fallback string (🍳/🛋/🛏/🫧/🏠) shown only when an
 *     unknown/future id is not present in roomIcons (R5).
 *   - `image` is a canonical media object { url, alt, ... } so it can be
 *     managed through the same media pipeline as hero/categories.
 *   - `href` points to /categories/{handle}.
 *
 * Zero visual-diff guarantee (R1): defaultShopByRoomBlock below embeds the
 * exact current 5 rows, so the first deploy renders pixel-identical.
 */
export const shopByRoomItemSchema = z.object({
  /** Fixed SVG icon key: kitchen | living | bedroom | laundry | smarthome. */
  id: z.string().min(1, "شناسهٔ فضا الزامی است"),
  /** Display label (e.g. "آشپزخانه"). */
  name: z.string().min(1, "نام فضا الزامی است"),
  /** Emoji fallback for unknown/future icon keys (R5). */
  icon: z.string().default(""),
  /** Room image (stored/served via the shared media pipeline). */
  image: mediaSchema,
  /** Destination category link. */
  href: z.string().min(1, "آدرس مقصد الزامی است"),
  isActive: z.boolean().default(true),
})
export type ShopByRoomItem = z.infer<typeof shopByRoomItemSchema>

export const shopByRoomSettingsSchema = z.object({
  title: z.string().default("خرید بر اساس فضای خانه"),
})
export type ShopByRoomSettings = z.infer<typeof shopByRoomSettingsSchema>

export const shopByRoomBlockSchema = z.object({
  settings: shopByRoomSettingsSchema,
  items: z.array(shopByRoomItemSchema),
})
export type ShopByRoomBlock = z.infer<typeof shopByRoomBlockSchema>

/** The exact 5 rows currently hardcoded in atico-home-data.ts (R1). */
export const defaultShopByRoomBlock: ShopByRoomBlock = {
  settings: { title: "خرید بر اساس فضای خانه" },
  items: [
    {
      id: "kitchen",
      name: "آشپزخانه",
      icon: "🍳",
      image: { url: "/images/pexels/25-pexels-photo-7028113.jpeg", alt: "آشپزخانه" },
      href: "/categories/kitchen",
      isActive: true,
    },
    {
      id: "living",
      name: "پذیرایی",
      icon: "🛋",
      image: { url: "/images/pexels/20-pexels-photo-6487954.jpeg", alt: "پذیرایی" },
      href: "/categories/living-room",
      isActive: true,
    },
    {
      id: "bedroom",
      name: "اتاق خواب",
      icon: "🛏",
      image: { url: "/images/pexels/32-pexels-photo-8082562.jpeg", alt: "اتاق خواب" },
      href: "/categories/bedroom",
      isActive: true,
    },
    {
      id: "laundry",
      name: "شست‌وشو",
      icon: "🫧",
      image: { url: "/images/pexels/08-pexels-photo-34397245.jpeg", alt: "شست‌وشو" },
      href: "/categories/laundry",
      isActive: true,
    },
    {
      id: "smarthome",
      name: "خانه هوشمند",
      icon: "🏠",
      image: { url: "/images/pexels/09-pexels-photo-34558045.jpeg", alt: "خانه هوشمند" },
      href: "/categories/smart-home",
      isActive: true,
    },
  ],
}

/**
 * Shared resolver (admin GET + store GET) — aligns invalid data to the
 * canonical default (zero visual diff), mirroring resolveHero/resolveCategories.
 * Invalid items are dropped individually; only when no active item remains do we
 * fall back to defaultShopByRoomBlock — so the grid is never empty/broken (R2).
 */
export function resolveShopByRoom(raw: unknown): ShopByRoomBlock {
  const block = (raw || {}) as { items?: unknown[]; settings?: unknown }
  const arr = Array.isArray(block.items) ? block.items : []

  const items = arr
    .map((i) => {
      const p = shopByRoomItemSchema.safeParse(i)
      return p.success ? p.data : null
    })
    .filter((i): i is ShopByRoomItem => i !== null)

  if (items.length === 0 || !items.some((i) => i.isActive !== false)) {
    return defaultShopByRoomBlock
  }

  const settings = shopByRoomSettingsSchema.safeParse(block.settings).success
    ? shopByRoomSettingsSchema.parse(block.settings)
    : defaultShopByRoomBlock.settings

  // CM3-3.5 — never render an empty heading: empty/whitespace title falls back
  // to the canonical static text (same contract the admin + storefront rely on).
  return {
    settings: {
      title: settings.title?.trim() ? settings.title : defaultShopByRoomBlock.settings.title,
    },
    items,
  }
}
