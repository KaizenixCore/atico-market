/**
 * Category forest builder (C5 — multi-level category picker fix).
 *
 * The Admin product-category API (`GET /admin/product-categories` with
 * `include_descendants_tree: true`) returns an entry for EVERY category, each
 * carrying its own nested `category_children` subtree. Rendering that array
 * directly duplicates every non-root category (once as its own row, once under
 * each ancestor). This module builds ONE canonical forest:
 *
 *   - identity is strictly the category ID (handles/names are display data,
 *     never unique keys);
 *   - children are reconstructed from `parent_category_id`, ignoring nested
 *     `category_children`;
 *   - unsorted input is supported;
 *   - duplicate IDs are collapsed;
 *   - orphans, self-parents and general cycles degrade safely (such nodes are
 *     surfaced at root level / detached) instead of looping;
 *   - depth is unlimited in practice (iterative traversal below).
 */
export interface RawCategory {
  id: string
  name?: string
  handle?: string
  parent_category_id?: string | null
  [key: string]: unknown
}

export interface CategoryNode {
  id: string
  name: string
  handle: string
  parent_category_id: string | null
  children: CategoryNode[]
}

export interface CategoryForest {
  roots: CategoryNode[]
  byId: Map<string, CategoryNode>
}

export function buildCategoryForest(
  categories: RawCategory[] | null | undefined
): CategoryForest {
  const byId = new Map<string, CategoryNode>()
  const seen = new Set<string>()

  // Pass 1 — canonical unique nodes keyed by ID.
  for (const c of categories || []) {
    if (!c || !c.id || seen.has(c.id)) continue
    seen.add(c.id)
    byId.set(c.id, {
      id: c.id,
      name: typeof c.name === "string" ? c.name : "",
      handle: typeof c.handle === "string" ? c.handle : "",
      parent_category_id:
        typeof c.parent_category_id === "string" ? c.parent_category_id : null,
      children: [],
    })
  }

  // Pass 2 — attach children via parent_category_id; orphans and self-parents
  // become roots.
  const roots: CategoryNode[] = []
  for (const node of byId.values()) {
    const parentId = node.parent_category_id
    if (parentId && parentId !== node.id && byId.has(parentId)) {
      byId.get(parentId)!.children.push(node)
    } else {
      roots.push(node)
    }
  }

  // Pass 3 — general-cycle guard: any child whose subtree would revisit an
  // ancestor is detached so recursion/traversal always terminates.
  const visiting = new Set<string>()
  const detachCycles = (node: CategoryNode): void => {
    if (visiting.has(node.id)) {
      node.children = []
      return
    }
    visiting.add(node.id)
    node.children = node.children.filter((child) => child.id !== node.id)
    for (const child of node.children) detachCycles(child)
    visiting.delete(node.id)
  }
  for (const root of roots) detachCycles(root)

  // Pass 4 — nodes left inside a cycle that are not reachable from any root
  // must still be renderable: surface them as roots, then re-run the cycle
  // guard so their children lists cannot loop during traversal.
  const reachable = new Set<string>()
  const markReachable = (node: CategoryNode): void => {
    if (reachable.has(node.id)) return
    reachable.add(node.id)
    for (const child of node.children) markReachable(child)
  }
  for (const root of roots) markReachable(root)
  let surfaced = 0
  for (const node of byId.values()) {
    if (!reachable.has(node.id)) {
      roots.push(node)
      surfaced++
    }
  }
  if (surfaced > 0) {
    for (const root of roots) detachCycles(root)
  }

  return { roots, byId }
}

/** Iterative flatten — one node per category (dedup guaranteed by forest). */
export function flattenCategoryForest(
  forest: CategoryForest | null | undefined
): CategoryNode[] {
  const out: CategoryNode[] = []
  if (!forest) return out
  const stack = [...(forest.roots || [])]
  while (stack.length > 0) {
    const node = stack.pop()!
    out.push(node)
    for (const child of node.children) stack.push(child)
  }
  return out
}

/** Root→leaf path for a category id (empty when unknown). */
export function categoryPath(
  byId: Map<string, CategoryNode>,
  id: string | null | undefined
): CategoryNode[] {
  const path: CategoryNode[] = []
  if (!id) return path
  let current = byId.get(id)
  if (!current) return path
  // Prepend ancestors iteratively; guard against cycles.
  const guard = new Set<string>()
  const chain: CategoryNode[] = []
  while (current && !guard.has(current.id)) {
    guard.add(current.id)
    chain.unshift(current)
    current = current.parent_category_id ? byId.get(current.parent_category_id) : undefined
  }
  return chain
}

/** Human-readable RTL path, e.g. «لوازم خانگی بزرگ ← لوازم شستشو ← ماشین لباسشویی». */
export function formatCategoryPath(nodes: CategoryNode[]): string {
  return nodes.map((n) => n.name).filter(Boolean).join(" ← ")
}
