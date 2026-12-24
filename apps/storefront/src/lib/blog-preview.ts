import { createHmac, timingSafeEqual } from "crypto"

/**
 * G48 — short-lived signed preview tokens.
 *
 * The panel's «پیشنمایش» button opens /api/blog/preview?id=<postId>&slug=<slug>,
 * which mints an HMAC-SHA256 token (signed with the SAME
 * CONTENT_REVALIDATE_SECRET the backend already shares with the storefront) and
 * 302s to /ir/blog/<slug>?preview=1&id=..&exp=..&sig=...
 *
 * The preview page accepts that token for 5 minutes, renders the CURRENT draft
 * (fetched server-side through the admin API proxy) and is ALWAYS noindex. The
 * public store API keeps 404-ing drafts — preview is the only draft surface.
 */
export const PREVIEW_TTL_SECONDS = 300

const getSecret = (): string => process.env.CONTENT_REVALIDATE_SECRET || ""

/** Token payload: `<postId>|<exp>`; exp is a unix timestamp (seconds). */
export function signPreviewToken(postId: string, exp: number): string {
  const secret = getSecret()
  if (!secret) return ""
  return createHmac("sha256", secret).update(`${postId}|${exp}`).digest("hex")
}

export function previewExpiry(now = Date.now()): number {
  return Math.floor(now / 1000) + PREVIEW_TTL_SECONDS
}

/** Constant-time verification with a hard expiry window (no replay forever). */
export function verifyPreviewToken(postId: string, expRaw: string, sig: string): boolean {
  const secret = getSecret()
  if (!secret || !postId || !sig) return false

  const exp = Number(expRaw)
  if (!Number.isFinite(exp)) return false

  const now = Math.floor(Date.now() / 1000)
  if (exp < now || exp > now + PREVIEW_TTL_SECONDS + 60) return false

  const expected = signPreviewToken(postId, exp)
  if (!expected || expected.length !== sig.length) return false

  try {
    // Newer @types/node narrows timingSafeEqual to ArrayBufferView; Buffer to a
    // Uint8Array view keeps every installed TS build happy.
    return timingSafeEqual(
      new Uint8Array(Buffer.from(expected, "utf8")),
      new Uint8Array(Buffer.from(sig, "utf8"))
    )
  } catch {
    return false
  }
}

/** Preview links always target the default storefront country prefix. */
export const previewCountryCode = (): string =>
  (process.env.NEXT_PUBLIC_DEFAULT_REGION || "ir").toLowerCase()