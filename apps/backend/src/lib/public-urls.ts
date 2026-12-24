/**
 * PROD-HOTFIX-1 (P1/P2) — single source of truth for public origin URLs.
 *
 * Every absolute URL the backend emits (payment callbacks, verify redirects,
 * media/base URL for normalization) MUST come from these helpers — never from
 * a hardcoded domain and never from a request host that could be localhost or
 * a wrong domain.
 *
 * Rules:
 *  - production (NODE_ENV=production): the env vars are REQUIRED — if missing
 *    we throw loudly at module load instead of silently emitting localhost.
 *  - development: localhost defaults are fine (legit local dev defaults) and
 *    remain overridable by the same env vars.
 */

export function getStorefrontUrl(): string {
  const v = process.env.STOREFRONT_URL
  if (v) return v.replace(/\/+$/, "")
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "[public-urls] STOREFRONT_URL is not configured — refusing to emit a localhost/derived origin in production."
    )
  }
  return "http://localhost:8000"
}

export function getBackendUrl(): string {
  const v = process.env.MEDUSA_BACKEND_URL
  if (v) return v.replace(/\/+$/, "")
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "[public-urls] MEDUSA_BACKEND_URL is not configured — refusing to emit a request-host-derived origin in production."
    )
  }
  return "http://localhost:9000"
}

export function getMediaPublicBase(): string {
  const v = process.env.MEDIA_PUBLIC_BASE
  if (v) return v.replace(/\/+$/, "")
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "[public-urls] MEDIA_PUBLIC_BASE is not configured — refusing to emit a localhost media origin in production."
    )
  }
  return "http://localhost:9000"
}