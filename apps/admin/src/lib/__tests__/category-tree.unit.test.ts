/**
 * Unit tests for the Admin category forest builder (C5 Phase 2).
 *
 * The Admin app has no jest runner, so this file is executed through the
 * repository's existing toolchain:
 *
 *   npx tsc src/lib/category-tree.ts src/lib/__tests__/category-tree.unit.test.ts \
 *     --outDir /tmp/cattree --module commonjs --target ES2020 \
 *     --moduleResolution node --esModuleInterop --skipLibCheck
 *   node /tmp/cattree/__tests__/category-tree.unit.test.js
 */
import { strict as assert } from "node:assert"
import {
  buildCategoryForest,
  flattenCategoryForest,
  categoryPath,
  formatCategoryPath,
  type RawCategory,
} from "../category-tree"

let passed = 0
let failed = 0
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

test("single root with 4+ nesting levels is built root-first", () => {
  const raw: RawCategory[] = [
    { id: "a1", name: "کالای دیجیتال", handle: "digital", parent_category_id: null },
    { id: "a2", name: "لپ‌تاپ", handle: "laptop", parent_category_id: "a1" },
    { id: "a3", name: "لپ‌تاپ گیمینگ", handle: "gaming-laptop", parent_category_id: "a2" },
    { id: "a4", name: "لپ‌تاپ گیمینگ بالا", handle: "gaming-laptop-pro", parent_category_id: "a3" },
  ]
  const { roots, byId } = buildCategoryForest(raw)
  assert.equal(roots.length, 1)
  assert.equal(roots[0].id, "a1")
  assert.equal(roots[0].children[0].id, "a2")
  assert.equal(roots[0].children[0].children[0].id, "a3")
  assert.equal(roots[0].children[0].children[0].children[0].id, "a4")
  assert.equal(byId.size, 4)
})

test("shuffled input still builds a correct tree", () => {
  const raw: RawCategory[] = [
    { id: "b3", name: "عمق ۳", handle: "d3", parent_category_id: "b2" },
    { id: "b1", name: "عمق ۱", handle: "d1", parent_category_id: null },
    { id: "b2", name: "عمق ۲", handle: "d2", parent_category_id: "b1" },
  ]
  const { roots } = buildCategoryForest(raw)
  assert.equal(roots.length, 1)
  assert.equal(roots[0].id, "b1")
  assert.equal(roots[0].children[0].id, "b2")
  assert.equal(roots[0].children[0].children[0].id, "b3")
})

test("duplicate IDs are collapsed to one node", () => {
  const raw: RawCategory[] = [
    { id: "c1", name: "تلویزیون", handle: "televisions", parent_category_id: null },
    { id: "c1", name: "تلویزیون (تکراری)", handle: "televisions", parent_category_id: null },
    { id: "c2", name: "OLED", handle: "oled-televisions", parent_category_id: "c1" },
  ]
  const { roots, byId } = buildCategoryForest(raw)
  assert.equal(byId.size, 2)
  assert.equal(roots.length, 1)
  const flat = flattenCategoryForest({ roots, byId })
  assert.equal(flat.length, 2)
})

test("orphan (parent missing) is surfaced as a root", () => {
  const raw: RawCategory[] = [
    { id: "d1", name: "یتیم", handle: "orphan", parent_category_id: "missing" },
    { id: "d2", name: "ریشه", handle: "root", parent_category_id: null },
  ]
  const { roots } = buildCategoryForest(raw)
  assert.deepEqual(roots.map((r) => r.id).sort(), ["d1", "d2"])
test("self-parent does not loop and is surfaced as root", () => {
  const raw: RawCategory[] = [
    { id: "e1", name: "خود-والد", handle: "self", parent_category_id: "e1" },
  ]
  const { roots } = buildCategoryForest(raw)
  assert.equal(roots.length, 1)
  assert.equal(roots[0].id, "e1")
  assert.equal(roots[0].children.length, 0)
})

test("general cycle (a->b->a) terminates and detaches the cycle", () => {
  const raw: RawCategory[] = [
    { id: "f1", name: "A", handle: "a", parent_category_id: "f2" },
    { id: "f2", name: "B", handle: "b", parent_category_id: "f1" },
  ]
  const { roots } = buildCategoryForest(raw)
  // Both are in the cycle → both must be reachable as roots, no infinite loop.
  assert.equal(roots.length, 2)
  const flat = flattenCategoryForest({ roots, byId: new Map() })
  assert.ok(flat.length >= 2)
})

test("categoryPath builds the root->leaf path and format joins with ←", () => {
  const raw: RawCategory[] = [
    { id: "g1", name: "لوازم خانگی بزرگ", handle: "big-appliances", parent_category_id: null },
    { id: "g2", name: "لوازم شستشو", handle: "washing", parent_category_id: "g1" },
    { id: "g3", name: "ماشین لباسشویی", handle: "washing-machine", parent_category_id: "g2" },
  ]
  const { byId } = buildCategoryForest(raw)
  const path = categoryPath(byId, "g3")
  assert.deepEqual(path.map((n) => n.id), ["g1", "g2", "g3"])
  assert.equal(formatCategoryPath(path), "لوازم خانگی بزرگ ← لوازم شستشو ← ماشین لباسشویی")
})

test("search keeps the full parent path and excludes unrelated branches", () => {
  const raw: RawCategory[] = [
    { id: "h1", name: "کالای دیجیتال", handle: "digital", parent_category_id: null },
    { id: "h2", name: "لپ‌تاپ", handle: "laptop", parent_category_id: "h1" },
    { id: "h3", name: "لوازم خانگی", handle: "appliances", parent_category_id: null },
    { id: "h4", name: "جاروبرقی", handle: "vacuum", parent_category_id: "h3" },
  ]
  const { roots, byId } = buildCategoryForest(raw)
  const flat = flattenCategoryForest({ roots, byId })
  const results = flat.filter(
    (n) => n.name.includes("لپ‌تاپ") || n.handle.includes("laptop")
  )
  assert.equal(results.length, 1)
  assert.equal(results[0].id, "h2")
  const path = categoryPath(byId, results[0].id)
  assert.deepEqual(path.map((n) => n.name), ["کالای دیجیتال", "لپ‌تاپ"])
})

test("nested category_children payload from the API duplicates nothing", () => {
  // Simulates the actual admin API shape: every category is present at the top
  // level AND nested under its parent (include_descendants_tree behavior).
  const child = { id: "i2", name: "OLED", handle: "oled-televisions", parent_category_id: "i1" }
  const parent = {
    id: "i1",
    name: "تلویزیون",
    handle: "televisions",
    parent_category_id: null,
    category_children: [child],
  }
  const { roots, byId } = buildCategoryForest([parent, child])
  assert.equal(byId.size, 2)
  const flat = flattenCategoryForest({ roots, byId })
  assert.equal(flat.length, 2)
  assert.equal(flat.filter((n) => n.id === "i2").length, 1)
})

test("selected descendant: every ancestor id is derivable for auto-expand", () => {
  const raw: RawCategory[] = [
    { id: "j1", name: "لوازم خانگی بزرگ", handle: "major", parent_category_id: null },
    { id: "j2", name: "لوازم شستشو و نظافت", handle: "cleaning-laundry", parent_category_id: "j1" },
    { id: "j3", name: "ماشین لباسشویی", handle: "washing-machine", parent_category_id: "j2" },
  ]
  const { byId } = buildCategoryForest(raw)
  // Auto-expand target set = all ancestors of the selected leaf.
  const ancestors = categoryPath(byId, "j3").filter((n) => n.id !== "j3")
  assert.deepEqual(ancestors.map((n) => n.id), ["j1", "j2"])
})

test("toggle collapse/expand keeps the selection intact", () => {
  const raw: RawCategory[] = [
    { id: "k1", name: "کالای دیجیتال", handle: "digital", parent_category_id: null },
    { id: "k2", name: "لپ‌تاپ", handle: "laptop", parent_category_id: "k1" },
  ]
  const { roots, byId } = buildCategoryForest(raw)
  const selected = new Set(["k2"])
  // Simulate the component: collapsing k1 doesn't alter selected ids.
  const collapsed = new Set(["k1"])
  const stillVisible = flattenCategoryForest({ roots, byId }).filter(
    (n) => collapsed.has(n.id) || selected.has(n.id)
  )
  // k2 stays in the forest regardless of expansion state.
  assert.ok(stillVisible.some((n) => n.id === "k2"))
})

test("search reveals a deep descendant and its full parent path", () => {
  const raw: RawCategory[] = [
    { id: "m1", name: "لوازم خانگی", handle: "appliances", parent_category_id: null },
    { id: "m2", name: "آشپزخانه", handle: "kitchen", parent_category_id: "m1" },
    { id: "m3", name: "قابلمه", handle: "saucepan", parent_category_id: "m2" },
  ]
  const { roots, byId } = buildCategoryForest(raw)
  const flat = flattenCategoryForest({ roots, byId })
  const match = flat.find((n) => n.name.includes("قابلمه"))
  assert.ok(match)
  const path = categoryPath(byId, match!.id).map((n) => n.name)
  assert.deepEqual(path, ["لوازم خانگی", "آشپزخانه", "قابلمه"])
  assert.equal(flat.length, 3) // no duplicates in search results
})

if (failed > 0) process.exit(1)
})