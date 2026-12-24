/**
 * G61-S4c-B1 — pure picker helpers (Persian search normalization, filtering,
 * id→label resolution, keyboard navigation, category breadcrumbs).
 * No React, no IO — unit-tested with the repo's tsc+node toolchain.
 */

export interface LabeledOption {
  value: unknown;
  label: string;
}

/**
 * Normalize Persian text so search is insensitive to spelling variants:
 * ی/ي/ى → ي · ک/ك → ك · أ/ا → ا · Arabic-Indic & Persian digits → Latin.
 */
export function persianNormalize(s: string): string {
  return (s || '')
    .toLowerCase()
    .replace(/[\u06CC\u064A\u0649]/g, 'ي')
    .replace(/[\u06A9\u0643]/g, 'ك')
    .replace(/[\u0623\u0627]/g, 'ا')
    .replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (d) =>
      String(d.charCodeAt(0) - (d.charCodeAt(0) >= 0x06f0 ? 0x06f0 : 0x0660))
    );
}

export function matchesQuery(option: LabeledOption, query: string): boolean {
  const q = persianNormalize(query).trim();
  return q === '' || persianNormalize(option.label).includes(q);
}

export function filterOptions<T extends LabeledOption>(options: T[], query: string): T[] {
  return options.filter((o) => matchesQuery(o, query));
}

/** id → label; shows the gray «نامشخص» fallback and NEVER the raw id. */
export function resolveLabelById(
  source: Array<{ id: string; name: string }>,
  id: string | null | undefined,
  fallback = 'نامشخص'
): string {
  if (id === undefined || id === null) return fallback;
  const found = source.find((x) => x.id === id);
  return found ? found.name : fallback;
}

/** Keyboard navigation inside the filtered list — wraps, never out of range. */
export function nextOptionIndex(cur: number, delta: -1 | 1, length: number): number {
  if (length <= 0) return 0;
  return (cur + delta + length) % length;
}

export interface CategoryTreeNode {
  id: string;
  name: string;
  category_children?: CategoryTreeNode[];
}

/** Build id → breadcrumb path (root first) from the category TREE — once. */
export function buildCategoryPaths(
  tree: CategoryTreeNode[] | undefined,
  parents: string[] = []
): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  const walk = (nodes: CategoryTreeNode[] | undefined, trail: string[]) => {
    for (const n of nodes ?? []) {
      if (!n?.id) continue;
      const path = [...trail, n.name];
      out[n.id] = path;
      walk(n.category_children, path);
    }
  };
  walk(tree ?? [], parents);
  return out;
}

export function categoryPathLabel(paths: Record<string, string[]>, id: string): string {
  const p = paths[id];
  return p ? p.join(' › ') : '';
}

/** Short path for a chip: «آرایش › صورت», collapsing long chains to 2 segments. */
export function shortPath(path: string[], maxSegs = 2): string {
  if (path.length <= maxSegs) return path.join(' › ');
  return `${path[0]} › ${path[path.length - 1]}`;
}

/** Last 5 chars — shown next to DUPLICATE names so they stay distinguishable. */
export function shortId(id: string): string {
  return id.length > 5 ? id.slice(-5) : id;
}

// ─── category tree index (built from the SAME flat list the single form uses) ──

export interface CatItem {
  id: string;
  name: string;
  parent_category_id?: string | null;
  category_children?: CatItem[];
}

export interface CatNode extends CatItem {
  parentId: string | null;
  depth: number;
  path: string[];
  children: CatNode[];
  /** true when another node shares name AND parent-path (needs short id in UI). */
  ambiguous: boolean;
}

export interface CategoryIndex {
  roots: CatNode[];
  byId: Map<string, CatNode>;
  paths: Record<string, string[]>;
  duplicates: string[];
  /** ids whose parent_category_id was NOT in the loaded list (reported, never faked). */
  orphans: string[];
}

/**
 * Build the tree from the loaded flat category list using parent_category_id
 * (primary). If a parent id is missing, category_children are used as a
 * fallback. The returned `paths`/`byId` drive breadcrumbs, chips and the tree UI.
 */
export function buildCategoryIndex(items: CatItem[]): CategoryIndex {
  const byId = new Map<string, CatNode>();
  for (const it of items ?? []) {
    if (!it?.id) continue;
    byId.set(it.id, {
      id: it.id,
      name: it.name,
      parent_category_id: it.parent_category_id,
      category_children: it.category_children,
      parentId: null,
      depth: 0,
      path: [],
      children: [],
      ambiguous: false,
    });
  }
  const orphans: string[] = [];
  const roots: CatNode[] = [];
  for (const n of byId.values()) {
    let parent: CatNode | null = null;
    if (n.parent_category_id && byId.has(n.parent_category_id)) parent = byId.get(n.parent_category_id)!;
    if (parent) {
      parent.children.push(n);
      n.parentId = parent.id;
    } else {
      if (n.parent_category_id) orphans.push(n.id);
      roots.push(n);
    }
  }
  // fallback: input might be a TREE (no parent ids) — adopt children by id.
  for (const n of byId.values()) {
    if (n.category_children) {
      for (const c of n.category_children) {
        const child = byId.get(c.id);
        if (child && child.parentId === null && !child.category_children) {
          child.parentId = n.id;
          child.parent_category_id = n.id;
          n.children.push(child);
        }
      }
    }
  }
  const seenChild = new Set<string>();
  for (const n of byId.values()) if (n.parentId) seenChild.add(n.id);
  const effectiveRoots = roots.length > 0 ? roots : Array.from(byId.values()).filter((n) => !seenChild.has(n.id));
  const paths: Record<string, string[]> = {};
  const walk = (node: CatNode, trail: string[], depth: number) => {
    node.depth = depth;
    node.path = trail;
    paths[node.id] = trail;
    for (const c of node.children) walk(c, [...trail, c.name], depth + 1);
  };
  for (const r of effectiveRoots) walk(r, [r.name], 0);

  // duplicate detection: same name AND same parent path
  const buckets = new Map<string, string[]>();
  for (const n of byId.values()) {
    const key = `${persianNormalize(n.name)}|${n.parentId ? persianNormalize(categoryPathLabel(paths, n.parentId)) : 'root'}`;
    buckets.set(key, [...(buckets.get(key) ?? []), n.id]);
  }
  const duplicates: string[] = [];
  for (const ids of buckets.values()) {
    if (ids.length > 1) {
      for (const id of ids) {
        const n = byId.get(id);
        if (n) n.ambiguous = true;
      }
      duplicates.push(...ids);
    }
  }
  return { roots: effectiveRoots, byId, paths, duplicates, orphans };
}

// ─── paste → id mapping (status / brand / category), ambiguity-aware ─────────

export type PasteResolve =
  | { ok: 'ok'; value: unknown }
  | { ok: 'miss'; text: string }
  | { ok: 'amb'; text: string };

export interface BrandLike {
  id: string;
  name: string;
}

export function resolveStatusPaste(text: string): PasteResolve {
  const q = persianNormalize(text.trim());
  if (!q) return { ok: 'miss', text };
  const STATUS_LABELS: Array<[string, string]> = [
    ['منتشرشده', 'published'],
    ['پیش‌نویس', 'draft'],
  ];
  const hit = STATUS_LABELS.find(([label]) => persianNormalize(label) === q);
  return hit ? { ok: 'ok', value: hit[1] } : { ok: 'miss', text };
}

export function resolveBrandPaste(text: string, brands: BrandLike[]): PasteResolve {
  const q = persianNormalize(text.trim());
  if (!q) return { ok: 'miss', text };
  const matches = brands.filter((b) => persianNormalize(b.name) === q);
  if (matches.length === 1) return { ok: 'ok', value: matches[0].id };
  if (matches.length === 0) return { ok: 'miss', text };
  return { ok: 'amb', text };
}

export function resolveCategoryPaste(text: string, index: CategoryIndex): PasteResolve {
  const raw = text.trim();
  const q = persianNormalize(raw);
  if (!q) return { ok: 'miss', text: raw };
  if (raw.includes('›')) {
    for (const n of index.byId.values()) {
      if (persianNormalize(categoryPathLabel(index.paths, n.id)) === q) return { ok: 'ok', value: n.id };
    }
    return { ok: 'miss', text: raw };
  }
  const matches = [...index.byId.values()].filter((n) => persianNormalize(n.name) === q);
  if (matches.length === 1) return { ok: 'ok', value: matches[0].id };
  if (matches.length === 0) return { ok: 'miss', text: raw };
  return { ok: 'amb', text: raw };
}

// ─── tree UI state (tri-state checkbox + search) — pure, unit-tested ─────────

export type TriState = 'on' | 'off' | 'indeterminate';

/**
 * Display-only tri-state per node, derived from CHILDREN only (a parent is NOT
 * auto-selected — per spec, only its checkbox visually reflects the children).
 */
export function computeTreeStates(selected: string[], byId: Map<string, CatNode>): Record<string, TriState> {
  const out: Record<string, TriState> = {};
  const visit = (n: CatNode): TriState => {
    if (n.children.length === 0) {
      const s = selected.includes(n.id) ? 'on' : 'off';
      out[n.id] = s;
      return s;
    }
    const kids = n.children.map(visit);
    if (kids.every((k) => k === 'on')) {
      out[n.id] = 'on';
      return 'on';
    }
    if (kids.some((k) => k !== 'off')) {
      out[n.id] = 'indeterminate';
      return 'indeterminate';
    }
    out[n.id] = 'off';
    return 'off';
  };
  for (const root of Array.from(byId.values()).filter((n) => n.parentId === null || !byId.has(n.parentId!))) {
    visit(root);
  }
  for (const n of byId.values()) if (!(n.id in out)) visit(n); // orphans / fallbacks
  return out;
}

export interface TreeSearchResult {
  /** matched node ids. */
  hits: string[];
  /** every ancestor of a hit, so the UI can auto-open them. */
  openIds: string[];
}

/** Normalized search across the tree: matches name OR full path; parents auto-open. */
export function treeSearch(query: string, index: CategoryIndex): TreeSearchResult {
  const q = persianNormalize(query).trim();
  const hits: string[] = [];
  const openIds: string[] = [];
  if (!q) return { hits: [], openIds: [] };
  const opened = new Set<string>();
  for (const n of index.byId.values()) {
    const path = categoryPathLabel(index.paths, n.id);
    if (persianNormalize(n.name).includes(q) || persianNormalize(path).includes(q)) {
      hits.push(n.id);
      let p: CatNode | undefined;
      if (n.parentId) p = index.byId.get(n.parentId);
      while (p && !opened.has(p.id)) {
        opened.add(p.id);
        openIds.push(p.id);
        p = p.parentId ? index.byId.get(p.parentId) : undefined;
      }
    }
  }
  return { hits, openIds };
}