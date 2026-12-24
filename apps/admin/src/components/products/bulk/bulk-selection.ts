/**
 * G61-S4c-B2e-9b-fix — PURE row-checkbox selection toggle for the bulk table.
 * Mirrors the page's toggleRow exactly (single toggle + shift-range).
 * Zero imports → unit-testable with plain tsc (same toolchain as bulk-table-core).
 */
export interface RowSelectionResult {
  next: Set<string>;
  last: string | null;
}

/**
 * Toggle one row: first click adds it to the selection, second removes it.
 * shift=true extends the selection over the range between the last selected
 * row and this one (both inclusive).
 */
export function toggleRowSelection(
  prev: ReadonlySet<string>,
  productId: string,
  shift: boolean,
  visibleIds: readonly string[],
  lastId: string | null
): RowSelectionResult {
  const next = new Set(prev);
  if (shift && lastId) {
    const from = visibleIds.indexOf(lastId);
    const to = visibleIds.indexOf(productId);
    if (from !== -1 && to !== -1) {
      const [lo, hi] = from < to ? [from, to] : [to, from];
      for (let i = lo; i <= hi; i++) next.add(visibleIds[i]);
      return { next, last: productId };
    }
  }
  if (next.has(productId)) next.delete(productId);
  else next.add(productId);
  return { next, last: productId };
}