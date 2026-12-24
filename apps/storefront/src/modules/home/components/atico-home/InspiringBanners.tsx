import { getHomeInspiringBanners } from "@lib/data/content"
import { InspiringBannersCarousel } from "./InspiringBannersCarousel"

/**
 * Inspiring Banners — CMS-driven homepage section (image-only cards, G12).
 *
 * Responsive contract:
 *   mobile  (<640px)   → auto-playing 1-per-view carousel with dot indicators
 *   tablet  (640-1023) → 2-up
 *   desktop (≥1024)    → 3-up (layout=3-up with ≥3 items) or 2-up
 *
 * G14 — every card is a FIXED 16:10 landscape box at mobile/tablet, 16:9 on
 * desktop (≥1024) — uniform through ONE `ASPECT_CLS` constant applied to both
 * the slide wrapper and the card, with object-cover. The 4:5 portrait frame
 * shipped in G13 was wrong: every real asset is landscape with baked-in Persian
 * headlines, so portrait zoomed ~2x, rendered each card ~583px tall on a 466px
 * column, and cut the Fino headline mid-word. G15 adds the comfortably compact
 * 16:9 desktop box (col ≈ 453px → card ≈ 255px on a 1392px container) and a
 * native CSS scroll-snap carousel (no Swiper) so the SSR layout is final before
 * any JS runs — no pre-hydration flash. 1600×1000 → 0% crop; legacy 1920×1080
 * → ~10% horizontal crop (inside the 8% safe zone). Column count degrades with
 * the number of active items, so a 3-up configured with only 2 banners shows a
 * clean 2-up instead of a dangling empty slot.
 *
 * Rendering is delegated to a client child for the autoplay/scroll logic, but
 * the layout itself is a static flex + snap track already present in the SSR
 * HTML — no JS is required for the correct 1/2/3-column layout (G15).
 */
export default async function InspiringBanners() {
  const data = await getHomeInspiringBanners()
  if (!data) return null

  const layout = data.settings.layout === "3-up" ? "3-up" : "2-up"
  const items = data.items

  // Column count adapts to available active items so a 2-up with 1 item or a
  // 3-up with 2 items never shows a dangling empty slot.
  const cols: 1 | 2 | 3 =
    layout === "3-up"
      ? items.length >= 3
        ? 3
        : items.length === 2
          ? 2
          : 1
      : items.length >= 2
        ? 2
        : 1

  const sizes =
    cols === 3
      ? "(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 33vw"
      : cols === 1
        ? "(max-width: 1023px) 100vw, 75vw"
        : "(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 50vw"

  return (
    <section dir="rtl" className="mx-auto content-container my-3">
      <InspiringBannersCarousel items={items} cols={cols} sizes={sizes} />
    </section>
  )
}
