/**
 * G29 §5 — unit tests for the hand-rolled bulk concurrency pool.
 *
 *   cd apps/admin && npx tsc \
 *     src/lib/bulk-ops.ts src/lib/__tests__/bulk-ops.unit.test.ts \
 *     --outDir /tmp/g29-bulk --module commonjs --target ES2020 \
 *     --moduleResolution node --esModuleInterop --skipLibCheck
 *   node /tmp/g29-bulk/__tests__/bulk-ops.unit.test.js
 */
import { strict as assert } from 'node:assert'
import { runBulkWithConcurrency, describeBulkOutcome, type BulkItem } from '../bulk-ops'

let passed = 0
let failed = 0
let asserts = 0

async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn()
    passed++
    console.log(`  ✓ ${name}`)
  } catch (err) {
    failed++
    console.error(`  ✕ ${name}`)
    console.error(err)
  }
}
function eq<T>(a: T, b: T, msg: string) {
  asserts++
  assert.strictEqual(a, b, `${msg} (actual=${String(a)}, expected=${String(b)})`)
}

const items = (n: number): BulkItem[] =>
  Array.from({ length: n }, (_, i) => ({ id: `id-${i}`, name: `محصول ${i}` }))

async function main() {

  await test('partial failure: successes and failures are both reported, nothing swallowed', async () => {
  const list = items(8)
  const outcome = await runBulkWithConcurrency(
    list,
    async (item) => {
      if (item.id === 'id-2' || item.id === 'id-5') throw new Error('محصول یافت نشد')
    },
    4
  )
  eq(outcome.succeeded.length, 6, '6 succeeded')
  eq(outcome.failed.length, 2, '2 failed')
  eq(outcome.failed[0].id, 'id-2', 'first failure id preserved')
  eq(outcome.failed[1].id, 'id-5', 'second failure id preserved')
  eq(outcome.failed[0].error, 'محصول یافت نشد', 'error message preserved')
  eq(outcome.failed[0].name, 'محصول 2', 'failure name preserved for the UI list')
  eq(describeBulkOutcome(outcome), '6 مورد انجام شد، 2 مورد ناموفق', 'summary text')
})

  await test('never exceeds the concurrency limit (max 4 in flight)', async () => {
  let inFlight = 0
  let maxInFlight = 0
  const outcome = await runBulkWithConcurrency(
    items(30),
    async () => {
      inFlight++
      maxInFlight = Math.max(maxInFlight, inFlight)
      await new Promise((r) => setTimeout(r, 5))
      inFlight--
    },
    4
  )
  asserts++
  assert.ok(maxInFlight <= 4, `max in flight was ${maxInFlight}`)
  eq(outcome.succeeded.length, 30, 'all 30 done')
  eq(outcome.failed.length, 0, 'no failures')
})

  await test('progress callback fires once per item and ends at total', async () => {
  const seen: number[] = []
  await runBulkWithConcurrency(
    items(10),
    async () => { await new Promise((r) => setTimeout(r, 1)) },
    3,
    (done, total) => { eq(total, 10, 'total reported'); seen.push(done) }
  )
  eq(seen.length, 10, 'one progress tick per item')
  eq(seen[seen.length - 1], 10, 'last tick = total')
  eq(new Set(seen).size, 10, 'no duplicated tick values')
})

  await test('zero items → empty, resolved pooled and no crash', async () => {
  const outcome = await runBulkWithConcurrency([], async () => { throw new Error('never called') }, 4)
  eq(outcome.succeeded.length, 0, 'nothing succeeded')
  eq(outcome.failed.length, 0, 'nothing failed')
})

  await test('concurrency larger than the list still runs every item once', async () => {
  let calls = 0
  const outcome = await runBulkWithConcurrency(items(3), async () => { calls++ }, 99)
  eq(calls, 3, 'worker called once per item')
  eq(outcome.succeeded.length, 3, 'all succeeded')
})

  await test('bad concurrency values fall back to 1 slot (no hang, no crash)', async () => {
  const outcome = await runBulkWithConcurrency(items(4), async () => {}, 0)
  eq(outcome.succeeded.length, 4, 'all succeeded with concurrency 0')
  const outcome2 = await runBulkWithConcurrency(items(4), async () => {}, Number.NaN)
  eq(outcome2.succeeded.length, 4, 'all succeeded with NaN concurrency')
})

  await test('output order is deterministic (input order, not completion order)', async () => {
  const outcome = await runBulkWithConcurrency(
    items(6),
    async (item) => {
      // later items finish first
      const i = Number(item.id.split('-')[1])
      await new Promise((r) => setTimeout(r, (6 - i) * 2))
    },
    3
  )
  eq(JSON.stringify(outcome.succeeded), JSON.stringify(items(6).map((i) => i.id)), 'succeeded in input order')
})

  console.log(`\nG29 bulk-ops unit — ${passed} passed, ${failed} failed, ${asserts} assertions`)
  process.exit(failed > 0 ? 1 : 0)
}

main()
