/**
 * PROD-HOTFIX-1 (P2) — single source of truth for the storefront's public
 * origins.
 *
 *   getPublicStorefrontUrl()  → NEXT_PUBLIC_BASE_URL           (storefront origin)
 *   getPublicBackendUrl()     → NEXT_PUBLIC_MEDUSA_BACKEND_URL (API/media origin)
 *
 * Rules:
 *  - The env value ALWAYS wins (it is inlined by Next for NEXT_PUBLIC_* at
 *    build time — production .env.local sets both to the real domains).
 *  - The fallback can NEVER emit localhost in a production build: when
 *    NODE_ENV=production and the env var is missing we return the canonical
 *    production origin (single definition here — never scattered per file).
 *  - In development the localhost fallbacks remain (legit dev defaults,
 *    overridable by the same env vars).
 *
 * This file is deliberately free of any "server-only" import so it can be
 * safely used by client components too (only NEXT_PUBLIC_* constants).
 */

const DEV_STOREFRONT = "http://localhost:8100"
const DEV_BACKEND = "http://localhost:9100"

const PROD_STOREFRONT = "https://aticomarket.com"
const PROD_BACKEND = "https://api.aticomarket.com"

export const getPublicStorefrontUrl = (): string => {
  const v = process.env.NEXT_PUBLIC_BASE_URL
  if (v) return v.replace(/\/+$/, "")
  return process.env.NODE_ENV === "production" ? PROD_STOREFRONT : DEV_STOREFRONT
}

export const getPublicBackendUrl = (): string => {
  const v = process.env.NEXT_PUBLIC_MEDUSA_BACKEND_URL
  if (v) return v.replace(/\/+$/, "")
  return process.env.NODE_ENV === "production" ? PROD_BACKEND : DEV_BACKEND
}

/**
 * G62-DEV-MEDIA — اتصال مسیر رسانهٔ نسبی (/static/...) به origin بک‌اند.
 *
 * برخی endpointها (مانند site-settings) آدرس لوگو/تصاویر را به‌صورت نسبی
 * برمی‌گردانند. اگر همین مقدار در src قرار گیرد، مرورگر آن را از origin
 * صفحه (storefront) درخواست می‌کند و چون storefront /static را پروکسی
 * نمی‌کند، 404 می‌شود. این تابع مسیر نسبی را به origin بک‌اند متصل می‌کند.
 *
 * تغییرناپذیرها (دست نمی‌خورند):
 *  - URL مطلق معتبر (http/https) → همان برمی‌گردد.
 *  - data:/blob: و هم‌origin صفحه → همان برمی‌گردند.
 *  - null/empty → "".
 */
/**
 * Uploaded media (/static/...) MUST load from the same origin as the site.
 *
 * Before: stored URLs such as https://api.aticomarket.com/static/x.png were
 * returned untouched. That host has no DNS/TLS certificate on single-domain
 * installs, so every product image failed to load (broken image).
 *
 * Now: any /static/ URL that points at the site origin or at the legacy
 * api.aticomarket.com host becomes a relative /static/... path. Nginx (prod)
 * and the Next rewrite (dev) both forward /static to the backend, so the image
 * always loads from the domain the visitor is already on.
 */
export const resolveMediaUrl = (raw: string | null | undefined): string => {
  if (!raw || typeof raw !== "string") return ""
  const v = raw.trim()
  if (!v) return ""
  if (/^(data:|blob:)/i.test(v)) return v
  if (/^https?:\/\//i.test(v)) {
    try {
      const u = new URL(v)
      if (!u.pathname.startsWith("/static/")) return v
      if (u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.hostname === "::1") return v
      const siteHost = new URL(getPublicStorefrontUrl()).host
      const backendHost = new URL(getPublicBackendUrl()).host
      if (u.host === siteHost || u.host === backendHost || u.hostname === "api.aticomarket.com") {
        return `${u.pathname}${u.search}`
      }
      return v
    } catch {
      return v
    }
  }

  // Public assets such as /trust-badges/ are served by Next itself.
  if (!v.startsWith("/static/")) return v
  return `${getPublicBackendUrl()}${v}`
}