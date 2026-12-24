/**
 * G29 §5 — tiny hand-rolled concurrency pool for bulk product operations.
 *
 * No new npm dependency: the admin panel already fires N single-product
 * requests (`POST /admin/products/:id`, `DELETE /admin/products/:id`), so we
 * just bound how many are in flight at once (4) and collect per-item results
 * with `Promise.allSettled`-style semantics — partial failures are NEVER
 * swallowed, they are reported item by item.
 */

export interface BulkItem {
  id: string
  /** Human readable label used in the failure list. */
  name: string
}

export interface BulkFailure {
  id: string
  name: string
  error: string
}

export interface BulkOutcome {
  /** ids that succeeded, in the original input order */
  succeeded: string[]
  /** per-item failures, in the original input order */
  failed: BulkFailure[]
}

export const DEFAULT_BULK_CONCURRENCY = 4

/**
 * Runs `worker` for every item with at most `concurrency` requests in flight.
 * Never rejects: every item ends up either in `succeeded` or in `failed`.
 * `onProgress(done, total)` fires after each finished item.
 */
export async function runBulkWithConcurrency(
  items: BulkItem[],
  worker: (item: BulkItem) => Promise<void>,
  concurrency: number = DEFAULT_BULK_CONCURRENCY,
  onProgress?: (done: number, total: number) => void
): Promise<BulkOutcome> {
  const total = items.length
  const succeededIds: string[] = []
  const failed: BulkFailure[] = []
  if (total === 0) {
    onProgress?.(0, 0)
    return { succeeded: [], failed: [] }
  }

  const slots = Math.max(1, Math.min(Math.floor(concurrency) || 1, total))
  let cursor = 0
  let done = 0

  const runner = async () => {
    for (;;) {
      const i = cursor++
      if (i >= total) return
      const item = items[i]
      try {
        await worker(item)
        succeededIds.push(item.id)
      } catch (err) {
        failed.push({
          id: item.id,
          name: item.name,
          error: err instanceof Error ? err.message : 'خطای نامشخص',
        })
      }
      done++
      try {
        onProgress?.(done, total)
      } catch {
        /* progress reporting must never break the batch */
      }
    }
  }

  await Promise.all(Array.from({ length: slots }, () => runner()))

  // deterministic output order regardless of which request finished first
  const order = new Map(items.map((item, i) => [item.id, i]))
  succeededIds.sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0))
  failed.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
  return { succeeded: succeededIds, failed }
}

/** «۶ مورد انجام شد، ۲ مورد ناموفق» — shared by toasts and notices. */
export function describeBulkOutcome(outcome: BulkOutcome): string {
  return `${outcome.succeeded.length} مورد انجام شد، ${outcome.failed.length} مورد ناموفق`
}

/**
 * G29 §3 — an aborted request (page navigation, cleared search box) is not a
 * user-facing error: callers must skip the red toast for it.
 */
export function isAbortError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const name = (err as { name?: string }).name
  return name === 'AbortError' || name === 'CanceledError'
}

/**
 * G29 §5-2 — the failure list shown after a partial batch: id, product name
 * and the backend reason, so "۲ مورد ناموفق" is never a dead end.
 */
export function formatBulkFailure(failure: BulkFailure): string {
  const reason = failure.error && failure.error.trim() ? failure.error.trim() : 'خطای نامشخص'
  return `${failure.name}: ${reason}`
}
