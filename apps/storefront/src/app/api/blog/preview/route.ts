import { NextRequest, NextResponse } from "next/server"
import { getPublicStorefrontUrl } from "@lib/public-urls"
import { previewCountryCode, previewExpiry, signPreviewToken } from "@lib/blog-preview"

/**
 * GET /api/blog/preview?id=<postId>&slug=<slug>
 *
 * Mints a 5-minute signed preview link and redirects to it. Used by the admin
 * panel's «پیشنمایش» button so a DRAFT can be reviewed on the real storefront
 * without ever exposing drafts on the public store API. The token is HMAC-signed
 * with CONTENT_REVALIDATE_SECRET and validated by the article page; the page is
 * always noindex. Missing secret → preview is simply unavailable (404).
 *
 * G48-4 FIX — the redirect target is built from `getPublicStorefrontUrl()`
 * (NEXT_PUBLIC_BASE_URL → https://aticomarket.com), NOT from `req.nextUrl.origin`.
 * Behind nginx the request origin is the internal upstream (http://localhost:8000),
 * which produced an http://localhost redirect and an ERR_SSL failure in the panel.
 * This absolute-public-origin URL is now identical to the base used by
 * getBlogPostUrl / the editor's Google preview.
 */
export async function GET(req: NextRequest) {
  const id = (req.nextUrl.searchParams.get("id") || "").trim()
  const slug = (req.nextUrl.searchParams.get("slug") || "").trim()

  const exp = previewExpiry()
  const sig = id ? signPreviewToken(id, exp) : ""
  if (!id || !slug || !sig) {
    return NextResponse.json({ message: "preview unavailable" }, { status: 404 })
  }

  const country = previewCountryCode()
  const target = new URL(`/${country}/blog/${encodeURIComponent(slug)}`, getPublicStorefrontUrl())
  target.searchParams.set("preview", "1")
  target.searchParams.set("id", id)
  target.searchParams.set("exp", String(exp))
  target.searchParams.set("sig", sig)

  return NextResponse.redirect(target, 302)
}