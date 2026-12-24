"use server"

import { listLocales } from "@lib/data/locales"
import { listRegions } from "@lib/data/regions"
import { getBaseURL } from "@lib/util/env"

/** Default country prefix used for the primary (sitemap/canonical) URL. */
const DEFAULT_COUNTRY = (
  process.env.NEXT_PUBLIC_DEFAULT_REGION || "ir"
).toLowerCase()

/**
 * Resolves a locale code (e.g. "fa", "fa-IR", "en") to an ISO-3166 alpha-2
 * region hint (uppercase). Mirrors the logic in the language selector so the
 * hreflang map stays consistent with how the storefront routes locale → country.
 */
const localeToCountry = (localeCode: string): string => {
  try {
    const locale = new Intl.Locale(localeCode)
    const region = locale.region || locale.maximize().region
    return (region || localeCode).toUpperCase()
  } catch {
    const parts = localeCode.split(/[-_]/)
    return (parts.length > 1 ? parts[1] : parts[0]).toUpperCase()
  }
}

// Server-scoped memo so sitemap/metadata don't hammer the regions endpoint.
let cachedCountryCodes: Set<string> | null = null

/**
 * Routable country prefixes (ISO-3166 alpha-2, lowercase) actually served by the
 * storefront: the countries configured in Medusa regions + the default country.
 */
export async function getRoutableCountryCodes(): Promise<Set<string>> {
  if (cachedCountryCodes) return cachedCountryCodes

  const codes = new Set<string>([DEFAULT_COUNTRY])
  try {
    const regions = await listRegions()
    if (Array.isArray(regions)) {
      for (const region of regions) {
        region.countries?.forEach((c) => {
          if (c?.iso_2) codes.add(c.iso_2.toLowerCase())
        })
      }
    }
  } catch {
    // degrade to default only — never crash metadata/sitemap
  }

  cachedCountryCodes = codes
  return codes
}

/** Test hook: clears the memo (not used in production paths). */
export async function resetRoutableCountriesCache(): Promise<void> {
  cachedCountryCodes = null
}

/**
 * Builds `canonical` + per-locale hreflang `languages` for a localized path.
 *
 * Only locales that resolve to a *routable* country prefix are emitted (e.g.
 * `en` → US would be dropped because there is no US region). `x-default` is
 * always pointed at the default country variant.
 */
export async function buildAlternates(
  countryCode: string,
  path: string
): Promise<{ canonical: string; languages: Record<string, string> }> {
  const base = getBaseURL()
  const normalized = path.startsWith("/") ? path : `/${path}`
  const canonical = `${base}/${countryCode}${normalized}`

  const languages: Record<string, string> = {}
  languages["x-default"] = `${base}/${DEFAULT_COUNTRY}${normalized}`

  const routable = await getRoutableCountryCodes()
  const list = await listLocales()
  if (list) {
    for (const loc of list) {
      if (!loc?.code) continue
      const country = localeToCountry(loc.code).toLowerCase()
      if (!routable.has(country)) continue // not a routable prefix (e.g. /us/)
      const url = `${base}/${country}${normalized}`
      if (url !== languages["x-default"]) {
        languages[loc.code.toLowerCase()] = url
      }
    }
  }

  return { canonical, languages }
}

/** Single canonical URL without hreflang (used where the page has no variants). */
export async function canonicalUrl(
  countryCode: string,
  path: string
): Promise<string> {
  const base = getBaseURL()
  const normalized = path.startsWith("/") ? path : `/${path}`
  return `${base}/${countryCode}${normalized}`
}