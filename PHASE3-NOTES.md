# Phase 3 — Storefront rendering notes (do NOT implement yet)

Captured 2026-09-15 during Phase 2 work so nothing is lost between sessions.
These are decisions/dangers for the Phase 3 catch-all + Page rendering step.

## 1. ROUTE COLLISION WARNING (critical)

`apps/storefront/src/app/[countryCode]/(main)/faq/page.tsx` and
`apps/storefront/src/app/[countryCode]/(main)/rules/page.tsx` are static
Next.js routes and take precedence over any `[...slug]` catch-all.

When the Phase 3 catch-all lands, **these two files MUST be deleted in the
SAME change that introduces the catch-all** — otherwise published Pages with
slug `faq` / `rules` would be silently shadowed by the old placeholder
routes.

Do NOT delete them before Phase 3: they are live routes today and removing
them early turns `/faq` + `/rules` into 404s.

## 2. Target slug list for Phase 3 (from the STEP-0 inventory)

    faq, rules, about, contact, terms, privacy, shipping-policy,
    return-policy, payment-methods, careers, blog, magazine

NOTE: `orders` is intentionally NOT in the list — it is a broken footer link
(`footer-data.ts` "پیگیری سفارش" → `/orders`) that should be repointed to
`/account/orders`, not turned into a CMS page. Flag it, don't fix it yet.

## 3. Sitemap must become dynamic

`apps/storefront/src/app/sitemap.ts` hardcodes

    const STATIC_ROUTES = ["", "/store", "/rules", "/faq"]

In Phase 3 this must fetch published page slugs from the store API
(`GET /store/content/pages`) and merge them instead. Note it, don't touch
it now.
