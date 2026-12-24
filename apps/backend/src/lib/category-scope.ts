import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"

/**
 * Resolve the full descendant category-id set (self + every descendant, any
 * depth) for a category, given its `id` OR its `handle`.
 *
 * - Single Query call at the start of the request (no N+1).
 * - Cycle-safe: a category pointing at itself/an ancestor is silently skipped
 *   (a visited-set guard), never an infinite loop.
 * - Returns `null` when a category was requested but does not exist
 *   (caller must then return an empty scope — NOT the whole catalog, NOT 500).
 * - Returns an empty set when no category was requested (whole catalog scope).
 *
 * Shared by /store/filtered-products and /store/facets so the grid and the
 * sidebar always count over the exact same scope.
 */
export async function resolveCategoryScope(
  container: MedusaContainer,
  opts: { id?: string; handle?: string }
): Promise<Set<string> | null> {
  const byId = opts.id
  const byHandle = opts.handle
  if (!byId && !byHandle) {
    return new Set<string>() // no category scope → whole catalog
  }

  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const catsRes = await query.graph({
    entity: "product_category",
    fields: ["id", "handle", "parent_category_id"],
    pagination: { take: 10000 },
  })
  const all = (catsRes.data || []) as any[]

  // Locate the requested category node.
  let root: any | undefined
  if (byId) {
    root = all.find((c) => c.id === byId)
  } else {
    root = all.find((c) => c.handle === byHandle)
  }
  if (!root) return null // category not found

  // Build child adjacency once.
  const childrenOf = new Map<string, string[]>()
  for (const c of all) {
    if (!c.parent_category_id) continue
    const arr = childrenOf.get(c.parent_category_id) || []
    arr.push(c.id)
    childrenOf.set(c.parent_category_id, arr)
  }

  // BFS from the root, visited-set guard (self + descendants, any depth).
  const scope = new Set<string>([root.id])
  const queue = [root.id]
  while (queue.length > 0) {
    const cur = queue.shift()!
    for (const child of childrenOf.get(cur) || []) {
      if (!scope.has(child)) {
        scope.add(child)
        queue.push(child)
      }
    }
  }

  return scope
}