import type { MetadataRoute } from "next"

const SITE_URL = process.env.NEXT_PUBLIC_BASE_URL || "https://aticomarket.com"

/**
 * robots.txt - storefront only (aticomarket.com)
 *
 * Security notes (do not change):
 *  - The admin panel lives on its own subdomain (panel.aticomarket.com) and is
 *    intentionally NOT mentioned here - exposing its hidden path in robots.txt
 *    would defeat security-through-obscurity. Same for the API subdomain.
 *  - Disallow patterns are prefixed with a leading path wildcard so they match
 *    every locale prefix (e.g. /ir/account, /dk/cart) without leaking anything.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/*/account",
          "/*/checkout",
          "/*/cart",
          "/*/api",
          "/*?*sort=",
          "/*?*page=",
        ],
      },
    ],
    sitemap: SITE_URL + "/sitemap.xml",
  }
}