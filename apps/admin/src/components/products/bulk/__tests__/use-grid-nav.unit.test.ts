/**
 * G61-S4c-A — unit tests for the pure grid-navigation core (use-grid-nav.ts).
 * Runs through the repository's existing tsc+node toolchain like the other
 * bulk tests:
 *
 *   cd apps/admin && npx tsc \
 *     src/components/products/bulk/use-grid-nav.ts \
 *     src/components/products/bulk/__tests__/use-grid-nav.unit.test.ts \
 *     --outDir /tmp/g61-s4c-nav --module commonjs --target ES2020 \
 *     --moduleResolution node --esModuleInterop --skipLibCheck
 *   node /tmp/g61-s4c-nav/__tests__/use-grid-nav.unit.test.js
 */
import { strict as assert } from 'node:assert';
import {
  buildNavGrid,
  firstEditable,
  moveArrow,
  stepRow,
  stepTab,
  type NavGrid,
} from '../use-grid-nav';

let passed = 0;
const test = (name: string, fn: () => void) => {
  fn();
  passed++;
  console.log(`  ✓ ${name}`);
};

const allEditable = (g: NavGrid, except: Array<[number, number]> = []) =>
  buildNavGrid(g.rowCount, g.colCount, (r, c) => !except.some(([er, ec]) => er === r && ec === c));

test('RTL: ArrowLeft moves to the NEXT column', () => {
  const g = allEditable(buildNavGrid(1, 3, () => true));
  assert.deepEqual(moveArrow(g, { row: 0, col: 0 }, 'left'), { row: 0, col: 1 });
  assert.deepEqual(moveArrow(g, { row: 0, col: 1 }, 'left'), { row: 0, col: 2 });
});

test('RTL: ArrowLeft wraps within the row', () => {
  const g = allEditable(buildNavGrid(1, 3, () => true));
  assert.deepEqual(moveArrow(g, { row: 0, col: 2 }, 'left'), { row: 0, col: 0 });
});

test('RTL: ArrowRight moves to the PREVIOUS column', () => {
  const g = allEditable(buildNavGrid(1, 3, () => true));
  assert.deepEqual(moveArrow(g, { row: 0, col: 2 }, 'right'), { row: 0, col: 1 });
  assert.deepEqual(moveArrow(g, { row: 0, col: 0 }, 'right'), { row: 0, col: 2 });
});

test('arrows skip a read-only cell', () => {
  const g = allEditable(buildNavGrid(1, 3, () => true), [[0, 1]]);
  assert.deepEqual(moveArrow(g, { row: 0, col: 0 }, 'left'), { row: 0, col: 2 });
  assert.deepEqual(moveArrow(g, { row: 0, col: 2 }, 'right'), { row: 0, col: 0 });
});

test('arrow down keeps the same column', () => {
  const g = allEditable(buildNavGrid(2, 3, () => true));
  assert.deepEqual(moveArrow(g, { row: 0, col: 1 }, 'down'), { row: 1, col: 1 });
});

test('arrow down clamps at the bottom edge', () => {
  const g = allEditable(buildNavGrid(2, 3, () => true));
  assert.deepEqual(moveArrow(g, { row: 1, col: 1 }, 'down'), { row: 1, col: 1 });
});

test('Tab at the row end moves to the first editable cell of the next row', () => {
  const g = allEditable(buildNavGrid(2, 3, () => true));
  assert.deepEqual(stepTab(g, { row: 0, col: 2 }, 1), { row: 1, col: 0 });
});

test('Tab skips read-only cells', () => {
  const g = allEditable(buildNavGrid(2, 3, () => true), [[0, 1]]);
  assert.deepEqual(stepTab(g, { row: 0, col: 0 }, 1), { row: 0, col: 2 });
});

test('Shift+Tab goes to the previous row, skipping read-only cells', () => {
  const g = allEditable(buildNavGrid(2, 3, () => true), [[0, 1]]);
  assert.deepEqual(stepTab(g, { row: 1, col: 0 }, -1), { row: 0, col: 2 });
});

test('Tab wraps from the last cell to the first', () => {
  const g = allEditable(buildNavGrid(2, 3, () => true));
  assert.deepEqual(stepTab(g, { row: 1, col: 2 }, 1), { row: 0, col: 0 });
});

test('Enter-in-edit (stepRow) moves one row down in the same column', () => {
  const g = allEditable(buildNavGrid(2, 3, () => true));
  assert.deepEqual(stepRow(g, { row: 0, col: 1 }, 1), { row: 1, col: 1 });
});

test('Shift+Enter-in-edit moves one row up in the same column', () => {
  const g = allEditable(buildNavGrid(2, 3, () => true));
  assert.deepEqual(stepRow(g, { row: 1, col: 2 }, -1), { row: 0, col: 2 });
});

test('stepRow stays put on the grid edge', () => {
  const g = allEditable(buildNavGrid(2, 3, () => true));
  assert.deepEqual(stepRow(g, { row: 1, col: 0 }, 1), { row: 1, col: 0 });
});

test('stepRow falls back to the row band when its column is read-only', () => {
  const g = allEditable(buildNavGrid(2, 3, () => true), [[1, 2]]);
  assert.deepEqual(stepRow(g, { row: 0, col: 2 }, 1), { row: 1, col: 0 });
});

test('firstEditable finds the first cell in row-major order', () => {
  const g = allEditable(buildNavGrid(2, 3, () => true), [[0, 0], [0, 1]]);
  assert.deepEqual(firstEditable(g), { row: 0, col: 2 });
});

test('firstEditable returns null for an all-read-only grid', () => {
  const g = allEditable(buildNavGrid(2, 3, () => true), [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]]);
  assert.equal(firstEditable(g), null);
});

console.log(`\npassed: ${passed}, failed: 0`);