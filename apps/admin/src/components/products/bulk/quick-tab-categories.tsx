/**
 * G61-S4c-B2e-8d — quick Tab 3 «دسته‌بندی».
 * Same category API/logic as the edit page: the picker binds to the parent's
 * category_ids via the existing handlers (forest / toggle), search uses the
 * shared category-tree lib, «دستهٔ اصلی» = first selected id (the official order
 * already persisted in category_ids). No new endpoint or persist path.
 */
import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronLeft, FolderTree, Search, Star, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  flattenCategoryForest,
  categoryPath,
  formatCategoryPath,
  type CategoryNode,
} from '@/lib/category-tree';
import { QSection, qInput } from './quick-ui';

export interface CategoryForestLike {
  roots: CategoryNode[];
  byId: Map<string, CategoryNode>;
}

export function QuickTabCategories({
  forest,
  selectedIds,
  onToggle,
  onSetPrimary,
  loading = false,
}: {
  forest: CategoryForestLike;
  selectedIds: string[];
  onToggle: (id: string) => void;
  onSetPrimary: (id: string) => void;
  loading?: boolean;
}) {
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const unique = useMemo(() => Array.from(new Set(selectedIds)), [selectedIds]);
  const primary = unique[0] ?? null;
  const q = search.trim().toLowerCase();

  const matches = useMemo(
    () =>
      q
        ? flattenCategoryForest(forest).filter(
            (c) => c.name.toLowerCase().includes(q) || (c.handle || '').toLowerCase().includes(q)
          )
        : null,
    [q, forest]
  );

  const toggleOpen = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const expandAll = () => setExpanded(new Set(flattenCategoryForest(forest).map((c) => c.id)));
  const collapseAll = () => setExpanded(new Set());

  const row = (node: CategoryNode, level: number) => {
    const sel = unique.includes(node.id);
    const hasChildren = node.children.length > 0;
    const isOpen = expanded.has(node.id);
    return (
      <div key={node.id}>
        <div
          className={cn(
            'flex items-center gap-1.5 rounded-lg py-1 pl-1 pr-1.5 transition-colors hover:bg-slate-50',
            sel && 'bg-indigo-50/60'
          )}
          style={{ marginInlineStart: level * 14 }}
        >
          {hasChildren ? (
            <button type="button" onClick={() => toggleOpen(node.id)} className="flex h-5 w-5 shrink-0 items-center justify-center text-slate-400 hover:text-slate-600" aria-label={isOpen ? 'بستن' : 'باز کردن'}>
              {isOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
            </button>
          ) : (
            <span className="h-5 w-5 shrink-0" />
          )}
          <input type="checkbox" checked={sel} onChange={() => onToggle(node.id)} className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500/20" />
          {node.id === primary ? <Star className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-500" /> : <FolderTree className="h-3.5 w-3.5 shrink-0 text-slate-400" />}
          <span className="truncate text-[13px] text-slate-700">{node.name}</span>
          <span className="mr-auto truncate text-[10px] font-mono text-slate-400">{node.handle}</span>
        </div>
        {hasChildren && isOpen && <div>{node.children.map((c) => row(c, level + 1))}</div>}
      </div>
    );
  };

  return (
    <QSection title="دسته‌بندی" icon={<FolderTree size={14} />}>
      <div className="space-y-2">
        {unique.length > 0 && (
          <div className="flex flex-wrap gap-1.5 rounded-lg bg-indigo-50/60 p-2">
            {unique.map((id) => {
              const cat = forest.byId.get(id);
              if (!cat) return null;
              const path = formatCategoryPath(categoryPath(forest.byId, id));
              return (
                <span
                  key={id}
                  title={path}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] shadow-sm',
                    id === primary
                      ? 'border-amber-200 bg-white text-amber-700'
                      : 'border-indigo-200 bg-white text-indigo-700'
                  )}
                >
                  {id === primary ? <Star className="h-3 w-3 fill-amber-400 text-amber-500" /> : <FolderTree className="h-3 w-3" />}
                  <span className="max-w-[140px] truncate">{path}</span>
                  {id !== primary && (
                    <button type="button" onClick={() => onSetPrimary(id)} title="انتخاب به‌عنوان دستهٔ اصلی" className="text-indigo-300 hover:text-amber-500">
                      <Star className="h-3 w-3" />
                    </button>
                  )}
                  <button type="button" onClick={() => onToggle(id)} title="حذف" className="text-slate-300 hover:text-rose-500">
                    <X className="h-3 w-3" />
                  </button>
                </span>
              );
            })}
          </div>
        )}

        <div className="relative">
          <Search className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="جستجوی دسته‌بندی…"
            className={cn(qInput, 'pr-8')}
          />
          {search && (
            <button type="button" onClick={() => setSearch('')} className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {!q && forest.roots.length > 0 && (
          <div className="flex items-center gap-2 text-[11px]">
            <button type="button" onClick={expandAll} className="font-medium text-indigo-600 hover:text-indigo-700">باز کردن همه</button>
            <button type="button" onClick={collapseAll} className="font-medium text-slate-500 hover:text-slate-700">بستن همه</button>
          </div>
        )}

        <div className="max-h-56 space-y-0.5 overflow-y-auto rounded-lg border border-slate-100 p-1.5">
          {loading || forest.roots.length === 0 ? (
            <div className="flex flex-col items-center gap-1 py-5">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-indigo-200 border-t-indigo-600" />
              <p className="text-[12px] text-slate-400">در حال بارگذاری دسته‌بندی‌ها…</p>
            </div>
          ) : matches ? (
            matches.map((node) => {
              const path = formatCategoryPath(categoryPath(forest.byId, node.id));
              return (
                <div key={node.id}>
                  <label className={cn('flex items-center gap-2 rounded-lg px-2 py-1.5 transition-colors hover:bg-slate-50', unique.includes(node.id) && 'bg-indigo-50/50')}>
                    <input type="checkbox" checked={unique.includes(node.id)} onChange={() => onToggle(node.id)} className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500/20" />
                    <FolderTree className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <div className="min-w-0">
                      <span className="block truncate text-[13px] text-slate-700">{node.name}</span>
                      {path !== node.name && <span className="block truncate text-[10px] text-slate-400">{path}</span>}
                    </div>
                  </label>
                </div>
              );
            })
          ) : (
            forest.roots.map((node) => row(node, 0))
          )}
        </div>
      </div>
    </QSection>
  );
}