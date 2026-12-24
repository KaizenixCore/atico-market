/**
 * G61-S4c-B2e-9b-fix — PURE per-column visibility for the bulk table «ستونها»
 * popover. Persisted at localStorage `bulk-visible-columns`.
 * Zero imports → unit-testable with plain tsc.
 */
export const BULK_VISIBLE_COLUMNS_KEY = 'bulk-visible-columns:v2';

/** Parse the persisted key list; corrupt/unknown entries fall back safely.
 *  v2: sanitize against the CURRENT column ids — unknown ids dropped; a corrupt
 *  value, a non-array, or an EMPTY result after sanitizing → «show all». */
export function loadVisibleColumns(raw: string | null, fallback: readonly string[]): string[] {
  if (!raw) return [...fallback];
  try {
    const arr: unknown = JSON.parse(raw);
    if (Array.isArray(arr)) {
      const valid = arr.filter((x): x is string => typeof x === 'string' && fallback.includes(x));
      return valid.length > 0 ? valid : [...fallback];
    }
  } catch {
    /* corrupted storage — fall back to the default set */
  }
  return [...fallback];
}

/** Toggle one column: visible → hidden, hidden → visible. */
export function toggleColumnKey(visible: readonly string[], key: string): string[] {
  return visible.includes(key) ? visible.filter((k) => k !== key) : [...visible, key];
}

/** «نمایش همه» — every toggleable column becomes visible. */
export function selectAllColumns(allKeys: readonly string[]): string[] {
  return [...allKeys];
}

/** Number of currently-visible toggleable columns (the «X» in «X/Y»). */
export function visibleColumnsCount(visible: readonly string[], allKeys: readonly string[]): number {
  return allKeys.filter((k) => visible.includes(k)).length;
}

/** «X/Y» counter for the trigger button. */
export function columnCounter(visible: number, total: number): string {
  return `${visible}/${total}`;
}

// ── G61-S4c-B2e-9c-fix2 — smart popover placement (pure) ────────────────────
export interface PopoverButtonRect {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface PopoverPanel {
  width: number;
  height: number;
}

export interface PopoverViewport {
  width: number;
  height: number;
}

export interface PopoverPosition {
  /** opening downward → top is set; opening upward → bottom is set. */
  top: number | null;
  bottom: number | null;
  /** distance from the viewport RIGHT edge (RTL — aligned to the button). */
  right: number;
  /** available vertical space on the chosen side — drives the body max-height. */
  maxHeight: number;
}

const POPOVER_MARGIN = 8;
const POPOVER_GAP = 6;

const clamp = (v: number, lo: number, hi: number): number => {
  if (lo > hi) return lo;
  return v < lo ? lo : v > hi ? hi : v;
};

/** Smart placement of the columns popover:
 *  • opens DOWN when the panel fits below (top = rect.bottom + 6);
 *  • otherwise FLIPS UP when above has more room (bottom = innerHeight - rect.top + 6);
 *  • maxHeight = the chosen side's space (no fixed 60vh);
 *  • horizontal: right-aligned to the button (RTL), clamped to [margin,
 *    innerWidth - width - margin]. */
export function computePopoverPosition(
  rect: PopoverButtonRect,
  panel: PopoverPanel,
  viewport: PopoverViewport
): PopoverPosition {
  const margin = POPOVER_MARGIN;
  const spaceBelow = viewport.height - rect.bottom - margin;
  const spaceAbove = rect.top - margin;
  const openDown = panel.height <= spaceBelow || spaceBelow >= spaceAbove;
  const maxHeight = Math.max(openDown ? spaceBelow : spaceAbove, 0);
  const right = clamp(viewport.width - rect.right, margin, viewport.width - panel.width - margin);
  return {
    top: openDown ? rect.bottom + POPOVER_GAP : null,
    bottom: openDown ? null : viewport.height - rect.top + POPOVER_GAP,
    right,
    maxHeight,
  };
}