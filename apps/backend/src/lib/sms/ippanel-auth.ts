import crypto from "crypto";

// ─── IPPanel Authentication Helpers ──────────────────────────────────────────
// IPPanel Edge API expects the API Key as RAW token in Authorization header
// WITHOUT any prefix like "Bearer", "AccessKey", etc.
//
// Correct:  Authorization: YTIyMDEzMmMtYTUwZS00...
// Wrong:    Authorization: Bearer YTIyMDEzMmMtYTUwZS00...

/**
 * Normalize and sanitize IPPanel API key for use in Authorization header.
 * Removes quotes, whitespace, newlines, and trims the key.
 */
export function normalizeIppanelApiKey(value: string | undefined | null): string {
  if (!value) return "";
  return String(value)
    .trim()
    .replace(/^["']|["']$/g, "") // remove surrounding quotes
    .replace(/[\n\r]/g, "")       // remove newlines
    .trim();
}

/**
 * Build headers for IPPanel Edge API calls.
 * IMPORTANT: Authorization is RAW token, NOT "Bearer xxx"
 */
export function buildIppanelHeaders(apiKey: string): Record<string, string> {
  const cleanKey = normalizeIppanelApiKey(apiKey);
  return {
    Authorization: cleanKey,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
}

/**
 * Safe debug info for API key (no full key in logs)
 */
export function safeKeyDebug(key: string) {
  const clean = normalizeIppanelApiKey(key);
  return {
    exists: !!clean,
    length: clean.length,
    prefix: clean.slice(0, 6),
    suffix: clean.slice(-6),
    sha256: crypto.createHash("sha256").update(clean).digest("hex"),
    hasWhitespace: /\s/.test(clean),
    authMode: "RAW_TOKEN_NO_PREFIX",
  };
}