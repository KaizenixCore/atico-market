import { revalidateTag, revalidatePath } from "next/cache"
import { NextRequest, NextResponse } from "next/server"
import { CONTENT_HOME_TAG } from "@lib/data/content"

/**
 * POST /api/revalidate-content — on-demand ISR revalidation for the homepage.
 *
 * E4: The backend admin publish calls this (via STOREFRONT_REVALIDATE_URL) to make
 * the live storefront reflect the new content immediately. Guarded by a secret so
 * the route cannot be abused. If the secret env is not configured, the route stays
 * disabled and the storefront relies on the 60s ISR revalidation (TTL fallback).
 *
 * PROD-HOTFIX-1 (P3): the same route revalidates the shared categories tag (used
 * by the header mega menu, mobile menu, store rail, category pages) and the
 * sitemap category tag — so category create/update/deactivate/delete events
 * propagate to every navigation surface immediately via the backend subscriber.
 */
const EXTRA_TAGS = ["categories", "sitemap-categories"]

export async function POST(req: NextRequest) {
  const secret = process.env.CONTENT_REVALIDATE_SECRET
  if (!secret) {
    return NextResponse.json({ ok: false, reason: "not_configured" }, { status: 503 })
  }
  const token =
    req.headers.get("x-revalidate-token") || req.nextUrl.searchParams.get("token")
  if (token !== secret) {
    return NextResponse.json({ ok: false, reason: "unauthorized" }, { status: 401 })
  }

  revalidateTag(CONTENT_HOME_TAG)
  let requestedTags: string[] = []
  try {
    const body = await req.json().catch(() => null)
    if (body && Array.isArray(body.tags)) {
      requestedTags = body.tags.filter((t: unknown): t is string => typeof t === "string")
    }
  } catch {
    // no body — default behavior (content-home only + legacy extra tags)
  }

  const tags = requestedTags.length > 0 ? requestedTags : EXTRA_TAGS
  for (const tag of tags) {
    revalidateTag(tag)
  }

  // PROD-HOTFIX-1 (P3) — whole-page revalidation for the navigation surfaces
  // that carry the category tree in their HTML. The patterns must match the
  // PAGE FILES of the routes — including the (main) route group — per Next's
  // revalidatePath contract. Tag revalidation alone does NOT re-render a
  // prerendered page, and a pattern without the route group does not match.
  revalidatePath("/[countryCode]/(main)/categories/[...category]", "page")
  revalidatePath("/[countryCode]/(main)/store", "page")
  // G18 — the homepage itself renders `CategoriesSection` in its HTML, so a
  // category change must re-render it too. Same contract as the two patterns
  // above: the string is the PAGE FILE path, including the (main) route group.
  revalidatePath("/[countryCode]/(main)", "page")

  // G48 — Blog. Tag revalidation above (blog:list / blog:categories /
  // blog:post:<slug> / content-home) refreshes the FETCHED DATA; these path
  // patterns re-render the prerendered HTML of the three blog surfaces (and the
  // homepage, whose magazine section lives in its HTML). Same contract as the
  // lines above: the string is the PAGE FILE path with the route group.
  revalidatePath("/[countryCode]/(main)/blog", "page")
  revalidatePath("/[countryCode]/(main)/blog/[slug]", "page")
  revalidatePath("/[countryCode]/(main)/blog/category/[slug]", "page")

  return NextResponse.json({ ok: true, revalidated: [CONTENT_HOME_TAG, ...tags] })
}