/**
 * G61-S4c-A — pure, RTL-aware grid-navigation core for the bulk table
 * (Excel / Google Sheets style). No React, no IO: this module is unit-tested
 * with the repo's tsc+node toolchain and consumed by BulkProductsPage/BulkRow.
 *
 * Indexing: `row` = index inside the FILTERED grid, `col` = index inside the
 * VISIBLE columns array. A cell can be non-editable (locked row / read-only
 * price column); navigation always SKIPS such cells.
 *
 * RTL semantics (per spec): ArrowLeft = NEXT column, ArrowRight = PREVIOUS
 * column. Horizontal movement wraps within the row; vertical movement clamps
 * to the grid edge and falls back to the row band's first editable cell.
 */

export interface NavCell {
  row: number;
  col: number;
}

export type EditableFn = (row: number, col: number) => boolean;

export interface NavGrid {
  rowCount: number;
  colCount: number;
  isEditable: EditableFn;
}

export const buildNavGrid = (
  rowCount: number,
  colCount: number,
  isEditable: EditableFn
): NavGrid => ({ rowCount, colCount, isEditable });

/**
 * RTL-aware arrow movement. `key` is the PHYSICAL key the user pressed;
 * mapping to logical direction happens here so callers stay RTL-agnostic.
 * Non-editable cells are skipped; L/R wrap inside the row, U/D clamp at edges.
 * Returns the input cell when no move is possible.
 */
export function moveArrow(g: NavGrid, cur: NavCell, key: 'up' | 'down' | 'left' | 'right'): NavCell {
  if (g.rowCount === 0 || g.colCount === 0) return cur;
  if (key === 'left' || key === 'right') {
    const step = key === 'left' ? 1 : -1; // RTL: ArrowLeft = next col
    for (let i = 1; i <= g.colCount; i++) {
      const col = (cur.col + step * i + g.colCount) % g.colCount;
      if (g.isEditable(cur.row, col)) return { row: cur.row, col };
    }
    return cur;
  }
  const dir = key === 'down' ? 1 : -1;
  // same column first (skip read-only cells above/below)
  for (let r = cur.row + dir; r >= 0 && r < g.rowCount; r += dir) {
    if (g.isEditable(r, cur.col)) return { row: r, col: cur.col };
  }
  // fall back: first editable cell of the next row band
  for (let r = cur.row + dir; r >= 0 && r < g.rowCount; r += dir) {
    for (let c = 0; c < g.colCount; c++) {
      if (g.isEditable(r, c)) return { row: r, col: c };
    }
  }
  return cur;
}

/**
 * Row-major Tab / Shift+Tab. Skips read-only cells; wraps at the grid edges.
 * Returns null only when the grid has no editable cell at all.
 */
export function stepTab(g: NavGrid, cur: NavCell, dir: 1 | -1): NavCell | null {
  const total = g.rowCount * g.colCount;
  if (total === 0) return null;
  const start = cur.row * g.colCount + cur.col;
  for (let i = 1; i <= total; i++) {
    const idx = (start + dir * i + total) % total;
    const cell: NavCell = { row: Math.floor(idx / g.colCount), col: idx % g.colCount };
    if (g.isEditable(cell.row, cell.col)) return cell;
  }
  return null;
}

/**
 * Enter / Shift+Enter *inside the editor*: keep the same column and move one
 * row; when that column holds no editable cell below/above, take the row
 * band's first editable cell. Stays put at the grid edge.
 */
export function stepRow(g: NavGrid, cur: NavCell, dir: 1 | -1): NavCell {
  const edge = (r: number) => r < 0 || r >= g.rowCount;
  if (edge(cur.row + dir)) return cur;
  for (let r = cur.row + dir; !edge(r); r += dir) {
    if (g.isEditable(r, cur.col)) return { row: r, col: cur.col };
  }
  for (let r = cur.row + dir; !edge(r); r += dir) {
    for (let c = 0; c < g.colCount; c++) {
      if (g.isEditable(r, c)) return { row: r, col: c };
    }
  }
  return cur;
}

/** First editable cell in row-major order (for focus entry). */
export function firstEditable(g: NavGrid): NavCell | null {
  for (let r = 0; r < g.rowCount; r++) {
    for (let c = 0; c < g.colCount; c++) {
      if (g.isEditable(r, c)) return { row: r, col: c };
    }
  }
  return null;
}