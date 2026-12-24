/**
 * G61-S4c-B2d-B2 — pure helpers for the Full-Product modal tab deep-link.
 *
 * The iframe approach was REMOVED (nginx basic-auth made the embedded URL
 * answer 401, which Chromium blocks): the form is now rendered directly inside
 * the modal (no iframe, no embed URL anywhere in the source).
 *
 * Read-only findings this module is based on (no guessing):
 *   • real form tab ids (ProductForm.tsx:496 + the `activeTab === …` branches):
 *     general | media | categories | pricing | variants | metadata | seo
 *   • the `&tab=` query key is read by ProductForm itself (UI-only, additive).
 */

/** External tab key (URL) → real ProductForm tab id. */
export const EMBED_TAB_MAP: Record<string, string> = {
  main: 'general',
  images: 'media',
  category: 'categories',
  extra: 'metadata',
  seo: 'seo',
  pricing: 'pricing',
  related: 'metadata', // «محصولات مرتبط» lives inside the metadata tab (no own tab)
};

export const EMBED_TABS: string[] = Object.keys(EMBED_TAB_MAP);

/** `&tab=<key>` → a REAL ProductForm tab id, else null (default behaviour). */
export function readEmbedTab(search: string): string | null {
  try {
    const raw = new URLSearchParams(search).get('tab');
    if (!raw) return null;
    if (EMBED_TAB_MAP[raw]) return EMBED_TAB_MAP[raw];
    // also accept an already-resolved real tab id
    return Object.values(EMBED_TAB_MAP).indexOf(raw) !== -1 ? raw : null;
  } catch {
    return null;
  }
}

/** Message guard: only accept same-origin posts (kept for future popup bridges). */
export function isTrustedOrigin(origin: string, selfOrigin: string): boolean {
  return origin === selfOrigin;
}