/**
 * CM3-4g — shared product-card container className for the homepage sliders.
 *
 * WHY THIS EXISTS (border-rendering fix):
 * The card sits inside a Swiper slide whose width is FRACTIONAL at most breakpoints
 * (e.g. 153.5px at 375px, 186.667px at 640px). A 1px CSS `border` on a
 * fractionally-positioned element is subpixel-rounded away by the browser on some
 * cards/edges → "faint, partial, or missing" border at rest.
 *
 * Fix: `ring-1 ring-inset` draws the border as an INSET box-shadow (always renders
 * a crisp 1px regardless of subpixel layout position) and sits INSIDE the element's
 * box so it is never clipped by the Swiper's `!overflow-hidden`. Resting color is
   * ring-gray-100 (resting border — matches AO). Hover intensifies to
   * orange + shadow + lift (matches AO exactly: hover:-translate-y-1).
 *
 * Imported by BOTH sliders so the two sections can never drift apart.
 */
export const HOME_SLIDER_CARD =
  "group relative flex h-full w-full flex-col p-3 bg-white rounded-2xl ring-1 ring-inset ring-gray-100 transition-all duration-300 hover:shadow-xl hover:ring-[#f47b20]/30 hover:-translate-y-1"