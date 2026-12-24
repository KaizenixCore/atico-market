import type { AdminPageBlock } from '@/types/pages';

/**
 * Client-side mirror of the backend `assertDraftBlocks` (identical shape
 * contract). Instant feedback in the editor — a bad payload is a red inline
 * message, NOT a 400 round-trip. Shared by the JSON textarea validation and
 * the structured block editors (e.g. image blocks).
 */
export function parseBlocksText(text: string): AdminPageBlock[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error('JSON نامعتبر است — ویرگول/آکولادها را بررسی کنید.');
  }
  if (!Array.isArray(parsed)) {
    throw new Error('محتوای برگه باید یک آرایه از بلاک‌ها باشد (مثل [ ... ]).');
  }
  return parsed.map((block, i) => {
    if (!block || typeof block !== 'object') {
      throw new Error(`بلاک ${i + 1} نامعتبر است.`);
    }
    const b = block as Record<string, unknown>;
    const type = b.type;
    if (typeof type !== 'string' || !/^[a-z_][a-z0-9_]*$/.test(type)) {
      throw new Error(`بلاک ${i + 1} باید type معتبر (حروف a-z و _) داشته باشد.`);
    }
    const id = typeof b.id === 'string' && b.id ? b.id : `b${i + 1}`;
    const data =
      b.data && typeof b.data === 'object' && !Array.isArray(b.data) ? b.data : {};
    // Preserve EVERY other top-level field, not just id/type/data — the shared
    // presentation options (align/background/padding/width/motion) live at the
    // block's top level and must survive this round-trip, or an option set in
    // the UI would be silently dropped on save.
    const rest: Record<string, unknown> = { ...b };
    delete rest.id;
    delete rest.type;
    delete rest.data;
    return { ...rest, id, type, data: data as Record<string, unknown> } as AdminPageBlock;
  });
}

/**
 * Serialize blocks back to the exact JSON shape `assertDraftBlocks` accepts
 * (pretty-printed for the raw-JSON textarea).
 */
export function stringifyBlocks(blocks: AdminPageBlock[]): string {
  return JSON.stringify(blocks, null, 2);
}