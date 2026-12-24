/**
 * G29 §1-5 — exhaustive unit tests for the pager window builder.
 *
 * Regression guard for the live bug: `۶ ۶ ۶ ۶ ۵ ۴` on page 6 of 6
 * (duplicate page numbers → duplicate React keys → broken pager).
 *
 * The admin app has no jest runner, so this file runs through the repository's
 * existing tsc+node toolchain:
 *
 *   cd apps/admin && npx tsc \
 *     src/lib/pagination.ts src/lib/__tests__/pagination.unit.test.ts \
 *     --outDir /tmp/g29-pagination --module commonjs --target ES2020 \
 *     --moduleResolution node --esModuleInterop --skipLibCheck
 *   node /tmp/g29-pagination/__tests__/pagination.unit.test.js
 */
import { strict as assert } from 'node:assert'
import {
  buildPageItems,
  clampPageIndex,
  getPageWindow,
  getTotalPages,
} from '../pagination'

let passed = 0
let failed = 0
let asserts = 0

function test(name: string, fn: () => void) {
  try {
    fn()
    passed++
    console.log(`  ✓ ${name}`)
  } catch (err) {
    failed++
    console.error(`  ✕ ${name}`)
    console.error(err)
  }
}

function check(cond: boolean, message: string) {
  asserts++
  assert.ok(cond, message)
}

function eq<T>(actual: T, expected: T, message: string) {
  asserts++
  assert.strictEqual(actual, expected, `${message} (actual=${String(actual)}, expected=${String(expected)})`)
}

// ───────────────────────────────────────────────────────────────────────────
// 1) getPageWindow — the six mandated rules, over every combination
//    pageCount ∈ [0..25] × every valid pageIndex × several maxButtons.
// ───────────────────────────────────────────────────────────────────────────
const MAX_BUTTON_CHOICES = [1, 2, 3, 5, 7]
let windowCases = 0

test('getPageWindow: 6 rules hold for pageCount 0..25, all indexes, all maxButtons', () => {
  for (const maxButtons of MAX_BUTTON_CHOICES) {
    for (let pageCount = 0; pageCount <= 25; pageCount++) {
      const indexes = pageCount === 0 ? [0] : Array.from({ length: pageCount }, (_, i) => i)
      for (const pageIndex of indexes) {
        windowCases++
        const w = getPageWindow(pageIndex, pageCount, maxButtons)

        if (pageCount <= 0) {
          eq(w.length, 0, `pageCount=${pageCount} must render nothing`)
          continue
        }

        // rule 1: no duplicates
        eq(new Set(w).size, w.length, `duplicates in window pageCount=${pageCount} idx=${pageIndex} max=${maxButtons}`)
        // rule 2: exact length
        eq(
          w.length,
          Math.min(maxButtons, pageCount),
          `length mismatch pageCount=${pageCount} idx=${pageIndex} max=${maxButtons}`
        )
        // rule 3: ascending + contiguous
        for (let i = 1; i < w.length; i++) {
          eq(w[i] - w[i - 1], 1, `not contiguous pageCount=${pageCount} idx=${pageIndex} max=${maxButtons} → ${w.join(',')}`)
        }
        // rule 4: contains the current page
        check(w.includes(pageIndex), `window must include current page pageCount=${pageCount} idx=${pageIndex} max=${maxButtons}`)
        // rule 5: inside [0, pageCount-1]
        check(
          w.every((n) => Number.isInteger(n) && n >= 0 && n <= pageCount - 1),
          `out of range pageCount=${pageCount} idx=${pageIndex} max=${maxButtons} → ${w.join(',')}`
        )
        // rule 6 (implicit): nothing falsy/NaN
        check(w.every((n) => Number.isFinite(n)), 'all finite numbers')
      }
    }
  }
})

// ───────────────────────────────────────────────────────────────────────────
// 2) The owner's exact scenario: 41 products, page size 8 → 6 pages.
// ───────────────────────────────────────────────────────────────────────────
test('41 products / page size 8 → 6 pages, page 6 renders ۲ ۳ ۴ ۵ ۶ (no ۶ ۶ ۶)', () => {
  eq(getTotalPages(41, 8), 6, 'total pages')

  const rendered: number[][] = []
  for (let pageIndex = 0; pageIndex < 6; pageIndex++) {
    rendered.push(
      buildPageItems(pageIndex, 6, 5)
        .filter((i): i is { type: 'page'; page: number } => i.type === 'page')
        .map((i) => i.page)
    )
  }

  eq(JSON.stringify(rendered[0]), JSON.stringify([1, 2, 3, 4, 5]), 'page 1')
  eq(JSON.stringify(rendered[1]), JSON.stringify([1, 2, 3, 4, 5]), 'page 2')
  eq(JSON.stringify(rendered[2]), JSON.stringify([1, 2, 3, 4, 5]), 'page 3')
  eq(JSON.stringify(rendered[3]), JSON.stringify([2, 3, 4, 5, 6]), 'page 4')
  eq(JSON.stringify(rendered[4]), JSON.stringify([2, 3, 4, 5, 6]), 'page 5')
  eq(JSON.stringify(rendered[5]), JSON.stringify([2, 3, 4, 5, 6]), 'page 6 (must NOT be ۶ ۶ ۶ ۶ ۵ ۴)')

  // no duplicates, strictly ascending, never above 6 — on every page
  for (const nums of rendered) {
    eq(new Set(nums).size, nums.length, 'no duplicate numbers')
    check(nums.every((n, i) => i === 0 || n > nums[i - 1]), `ascending → ${nums.join(',')}`)
    check(nums.every((n) => n <= 6), `never exceeds pageCount → ${nums.join(',')}`)
    check(nums.every((n) => n >= 1), `never below 1 → ${nums.join(',')}`)
  }
})
// ───────────────────────────────────────────────────────────────────────────
// 3) buildPageItems — keys are unique and gaps carry the stable keys
// ───────────────────────────────────────────────────────────────────────────
test('buildPageItems: unique keys (page-N / gap-start / gap-end) for all combos', () => {
  for (const maxButtons of MAX_BUTTON_CHOICES) {
    for (let pageCount = 0; pageCount <= 25; pageCount++) {
      const indexes = pageCount === 0 ? [0] : Array.from({ length: pageCount }, (_, i) => i)
      for (const pageIndex of indexes) {
        const items = buildPageItems(pageIndex, pageCount, maxButtons)
        const keys = items.map((it) => (it.type === 'page' ? `page-${it.page}` : it.key))
        eq(new Set(keys).size, keys.length, `duplicate keys pageCount=${pageCount} idx=${pageIndex} → ${keys.join(',')}`)
        // no gap at the edges / adjacent
        const pages = items.filter((it): it is { type: 'page'; page: number } => it.type === 'page').map((it) => it.page)
        eq(new Set(pages).size, pages.length, 'duplicate page numbers in items')
        check(pages.every((p, i) => i === 0 || p > pages[i - 1]), 'pages ascending')
        check(pages.every((p) => p >= 1 && p <= pageCount), 'pages within range')
        if (pageCount > 0) {
          check(pages.includes(pageIndex + 1), `items must include current page (pageCount=${pageCount}, idx=${pageIndex})`)
        }
        for (let i = 0; i < items.length; i++) {
          const it = items[i]
          if (it.type === 'gap') {
            check(i > 0 && i < items.length - 1, 'gap never at the edges')
            const prev = items[i - 1]
            const next = items[i + 1]
            check(
              prev.type === 'page' && next.type === 'page' && next.page - prev.page > 1,
              `gap only where pages are really skipped (pageCount=${pageCount}, idx=${pageIndex})`
            )
          }
        }
      }
    }
  }
})

test('buildPageItems: 100 pages keeps first + last anchors with a single gap each', () => {
  const first = buildPageItems(0, 100, 5)
  eq(
    JSON.stringify(first.map((i) => (i.type === 'page' ? i.page : '…'))),
    JSON.stringify([1, 2, 3, 4, 5, '…', 100]),
    'page 1 of 100'
  )
  const middle = buildPageItems(49, 100, 5)
  eq(
    JSON.stringify(middle.map((i) => (i.type === 'page' ? i.page : '…'))),
    JSON.stringify([1, '…', 48, 49, 50, 51, 52, '…', 100]),
    'page 50 of 100'
  )
  const last = buildPageItems(99, 100, 5)
  eq(
    JSON.stringify(last.map((i) => (i.type === 'page' ? i.page : '…'))),
    JSON.stringify([1, '…', 96, 97, 98, 99, 100]),
    'page 100 of 100'
  )
})

test('buildPageItems: pageCount 1 and 2 render every page without gaps', () => {
  eq(JSON.stringify(buildPageItems(0, 1, 5)), JSON.stringify([{ type: 'page', page: 1 }]), 'single page')
  eq(
    JSON.stringify(buildPageItems(1, 2, 5)),
    JSON.stringify([{ type: 'page', page: 1 }, { type: 'page', page: 2 }]),
    'two pages, current = last'
  )
})

// ───────────────────────────────────────────────────────────────────────────
// 4) count = 0 / count < limit / clamp
// ───────────────────────────────────────────────────────────────────────────
test('getTotalPages: 0 → 0 (no pager), count < limit → 1, boundary → exact', () => {
  eq(getTotalPages(0, 8), 0, 'count=0')
  eq(getTotalPages(-5, 8), 0, 'negative count')
  eq(getTotalPages(3, 8), 1, 'count < limit')
  eq(getTotalPages(8, 8), 1, 'count == limit')
  eq(getTotalPages(9, 8), 2, 'count = limit+1')
  eq(getTotalPages(41, 8), 6, '41/8')
  eq(getTotalPages(41, 8) !== 7, true, 'no phantom extra page (off-by-one guard)')
  eq(getTotalPages(1000, 1), 1000, 'big')
})

test('clampPageIndex: negative / NaN / float / past-the-end are safe', () => {
  eq(clampPageIndex(-3, 6), 0, 'negative')
  eq(clampPageIndex(Number.NaN, 6), 0, 'NaN')
  eq(clampPageIndex(99, 6), 5, 'past the end')
  eq(clampPageIndex(2.7, 6), 2, 'float')
  eq(clampPageIndex(3, 6), 3, 'valid')
  eq(clampPageIndex(0, 0), 0, 'no pages')
})

test('empty dataset renders no pager at all', () => {
  eq(buildPageItems(0, getTotalPages(0, 8)).length, 0, 'count=0 → no items')
  eq(buildPageItems(3, 0).length, 0, 'pageCount=0 → no items')
})

console.log(`\nG29 pagination unit — ${passed} passed, ${failed} failed, ${asserts} assertions`)
console.log(`window combinations tested: ${windowCases} (pageCount 0..25 × pageIndex × maxButtons ${MAX_BUTTON_CHOICES.join('/')})`)
process.exit(failed > 0 ? 1 : 0)

