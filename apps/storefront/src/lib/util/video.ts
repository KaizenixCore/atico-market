/**
 * ════════════════════════════════════════════════════════════════════
 *  Video URL parser — YouTube, Aparat, uploaded files & iframe snippets
 * ════════════════════════════════════════════════════════════════════
 *
 * Detects platform, extracts video ID, builds embed URL.
 * Supports plain URLs, <iframe> embed snippets, and full HTML snippets
 * (including Aparat's <style>+<div>+<iframe> wrapper).
 *
 * RULES:
 *  - Full HTML/iframe snippets are detected FIRST, before URL regexes.
 *  - Query strings and hashes are preserved intact in embedUrl.
 *  - HTML entities (& → &) are decoded.
 *  - <style> blocks are discarded entirely — never injected into the page.
 *  - aspectRatio is extracted from padding-top: NN% in the snippet,
 *    clamped to 40–75%, default 56.25% if absent.
 *  - For plain URLs, aspectRatio defaults to 56.25%.
 */

export type VideoPlatform = "youtube" | "aparat" | "upload" | "iframe"

export type VideoParseResult = {
  platform: VideoPlatform
  videoId: string
  embedUrl: string
  aspectRatio: number
  displayTitle: string
} | null

/* ── HTML entity decoder ──────────────────────────────────────── */

function decodeHtmlEntities(str: string): string {
  // Must decode & BEFORE & to avoid double-decoding
  return str
    .replace(/&amp;/g, "&")
    .replace(/</g, "<")
    .replace(/>/g, ">")
    .replace(/"/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&#39;/g, "'")
}

/* ── Extract aspect ratio from padding-top: NN% ──────────────── */

function extractAspectRatio(input: string): number {
  const match = input.match(/padding-top\s*:\s*(\d+(?:\.\d+)?)\s*%/i)
  if (match) {
    const ratio = parseFloat(match[1])
    if (ratio >= 40 && ratio <= 75) return ratio
  }
  return 56.25 // default 16:9
}

/* ── YouTube URL patterns ─────────────────────────────────────── */

const YOUTUBE_PATTERNS = [
  /(?:https?:\/\/)?(?:www\.)?youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})/,
  /(?:https?:\/\/)?youtu\.be\/([a-zA-Z0-9_-]{11})/,
  /(?:https?:\/\/)?(?:www\.)?youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/,
  /(?:https?:\/\/)?(?:www\.)?youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
  /(?:https?:\/\/)?(?:www\.)?youtube-nocookie\.com\/embed\/([a-zA-Z0-9_-]{11})/,
]

/* ── Aparat URL patterns ──────────────────────────────────────── */

const APARAT_PATTERNS = [
  /(?:https?:\/\/)?(?:www\.)?aparat\.com\/v\/([a-zA-Z0-9_-]+)/,
  /(?:https?:\/\/)?aparat\.com\/v\/([a-zA-Z0-9_-]+)/,
  /(?:https?:\/\/)?(?:www\.)?aparat\.com\/video\/video\/embed\/videohash\/([a-zA-Z0-9_-]+)/,
  /(?:https?:\/\/)?(?:www\.)?aparat\.com\/playlist\/[^/]+\/([a-zA-Z0-9_-]+)/,
]

/* ── Generic iframe src extraction ────────────────────────────── */

const GENERIC_IFRAME_PATTERN = /<iframe[^>]+src=["']([^"']+)["'][^>]*>/i

/**
 * Parse a video URL or embed snippet.
 *
 * Detection order:
 *  1. If the input contains an <iframe> tag → extract src, treat as "iframe"
 *  2. If the input matches a YouTube URL pattern → "youtube"
 *  3. If the input matches an Aparat URL pattern → "aparat"
 *  4. Otherwise → null
 *
 * For iframe snippets:
 *  - The raw src attribute value (with query string preserved) is used as embedUrl
 *  - aspectRatio is extracted from padding-top: NN% in the snippet
 *  - <style> blocks are discarded
 *  - HTML entities are decoded
 */
export function parseVideoUrl(input: string): VideoParseResult {
  if (!input || typeof input !== "string") return null

  const trimmed = input.trim()
  if (!trimmed) return null

  // ── Step 1: Detect iframe snippet (must be checked BEFORE URL patterns) ──
  const iframeMatch = trimmed.match(GENERIC_IFRAME_PATTERN)
  if (iframeMatch?.[1]) {
    const rawSrc = iframeMatch[1]
    const decodedSrc = decodeHtmlEntities(rawSrc)
    const aspectRatio = extractAspectRatio(trimmed)

    // Determine if the src is a known platform
    const isYoutube = /youtube/.test(decodedSrc)
    const isAparat = /aparat/.test(decodedSrc)

    let platform: VideoPlatform = "iframe"
    let videoId = decodedSrc

    if (isYoutube) {
      // Try to extract YouTube video ID from the iframe src
      for (const p of YOUTUBE_PATTERNS) {
        const m = decodedSrc.match(p)
        if (m?.[1]) {
          platform = "youtube"
          videoId = m[1]
          break
        }
      }
    } else if (isAparat) {
      // Try to extract Aparat video hash from the iframe src
      for (const p of APARAT_PATTERNS) {
        const m = decodedSrc.match(p)
        if (m?.[1]) {
          platform = "aparat"
          videoId = m[1]
          break
        }
      }
    }

    const embedUrl = decodedSrc // Preserve original src with query string

    const displayTitle =
      platform === "youtube"
        ? `YouTube \u2022 ${videoId}`
        : platform === "aparat"
          ? `\u0622\u067E\u0627\u0631\u0627\u062A \u2022 ${videoId}`
          : `iframe \u2022 ${decodedSrc.substring(0, 30)}`

    return { platform, videoId, embedUrl, aspectRatio, displayTitle }
  }

  // ── Step 2: Try plain YouTube URL patterns ──
  for (const pattern of YOUTUBE_PATTERNS) {
    const match = trimmed.match(pattern)
    if (match?.[1]) {
      const videoId = match[1]
      return {
        platform: "youtube",
        videoId,
        embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}`,
        aspectRatio: 56.25,
        displayTitle: `YouTube \u2022 ${videoId}`,
      }
    }
  }

  // ── Step 3: Try plain Aparat URL patterns ──
  for (const pattern of APARAT_PATTERNS) {
    const match = trimmed.match(pattern)
    if (match?.[1]) {
      const videoId = match[1]
      return {
        platform: "aparat",
        videoId,
        embedUrl: `https://www.aparat.com/video/video/embed/videohash/${videoId}/vt/frame`,
        aspectRatio: 56.25,
        displayTitle: `\u0622\u067E\u0627\u0631\u0627\u062A \u2022 ${videoId}`,
      }
    }
  }

  // ── No match ──
  return null
}