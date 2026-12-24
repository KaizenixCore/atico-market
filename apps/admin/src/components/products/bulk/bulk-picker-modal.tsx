/**
 * G61-S4c-B2B — centered MODAL pickers (list / brand grid / category tree / image).
 * Data comes from lists the page already loads (+ getProductById for images); the
 * tree uses the B2A-tested core index/tri-state/search.
 */
import React, { useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronLeft, Folder, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { BulkModal } from './bulk-modal';
import {
  categoryPathLabel,
  computeTreeStates,
  filterOptions,
  nextOptionIndex,
  shortId,
  treeSearch,
  type CatNode,
  type CategoryIndex,
  type LabeledOption,
} from './bulk-picker-core';

export interface PickerOption extends LabeledOption {
  sub?: string;
  logoUrl?: string | null;
}

/** Brand / supplier / status picker: 44px rows (or a brand card grid). */
export function BulkPickerModal(props: {
  title: string;
  options: PickerOption[];
  selected: unknown[];
  multi?: boolean;
  variant?: 'list' | 'grid';
  searchPlaceholder?: string;
  footerLeft?: React.ReactNode;
  onToggle: (value: unknown) => void;
  onCommit: () => void;
  onClose: () => void;
}) {
  const { title, options, selected, multi, variant = 'list', searchPlaceholder, footerLeft, onToggle, onCommit, onClose } = props;
  const [query, setQuery] = useState('');
  const [hi, setHi] = useState(0);
  const filtered = filterOptions(options, query);
  const active = Math.min(hi, Math.max(filtered.length - 1, 0));
  const isSel = (v: unknown) => selected.some((s) => String(s) === String(v));

  const keydown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHi(nextOptionIndex(active, 1, filtered.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHi(nextOptionIndex(active, -1, filtered.length));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const opt = filtered[active];
      if (!opt) return;
      onToggle(opt.value);
      if (!multi) onCommit();
    }
  };

  return (
    <BulkModal
      title={title}
      onClose={onClose}
      footer={
        <div className="flex items-center gap-2">
          {footerLeft}
          <div className="ms-auto flex items-center gap-2">
            <button type="button" onClick={onClose} className="rounded-xl bg-white px-3 py-2 text-[12px] font-bold text-slate-500 ring-1 ring-slate-200">
              انصراف
            </button>
            <button type="button" onClick={onCommit} className="rounded-xl bg-indigo-600 px-4 py-2 text-[12px] font-bold text-white hover:bg-indigo-700">
              تایید
            </button>
          </div>
        </div>
      }
    >
      <div className="relative">
        <Search className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
        <input
          autoFocus
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setHi(0);
          }}
          onKeyDown={keydown}
          placeholder={searchPlaceholder ?? 'جستجو…'}
          className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-8 pl-3 text-[13px] outline-none focus:ring-2 focus:ring-indigo-300"
        />
      </div>
      {filtered.length === 0 && <p className="px-1 py-3 text-[12px] text-slate-400">چیزی یافت نشد</p>}
      {variant === 'grid' ? (
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {filtered.map((o, i) => (
            <button
              key={`${o.label}-${i}`}
              type="button"
              onMouseEnter={() => setHi(i)}
              onClick={() => {
                onToggle(o.value);
                onCommit();
              }}
              className={cn(
                'flex h-16 items-center gap-2 rounded-xl border px-3 text-right transition-colors',
                i === active ? 'border-indigo-300 bg-indigo-50' : 'border-slate-200 hover:bg-slate-50',
                isSel(o.value) && 'ring-2 ring-indigo-400'
              )}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-100">
                {o.logoUrl ? (
                  <img src={o.logoUrl} alt="" className="h-full w-full object-contain" loading="lazy" />
                ) : (
                  <span className="text-[10px] text-slate-400">—</span>
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-bold text-slate-700">{o.label}</span>
                {o.sub && <span className="block truncate text-[10px] text-slate-400">{o.sub}</span>}
              </span>
              {isSel(o.value) && <Check className="h-4 w-4 shrink-0 text-indigo-600" />}
            </button>
          ))}
        </div>
      ) : (
        <div className="mt-2">
          {filtered.map((o, i) => (
            <button
              key={`${o.label}-${i}`}
              type="button"
              onMouseEnter={() => setHi(i)}
              onClick={() => {
                onToggle(o.value);
                if (!multi) onCommit();
              }}
              className={cn(
                'flex h-11 w-full items-center gap-2 rounded-lg px-3 text-right text-[13px] transition-colors',
                i === active ? 'bg-indigo-50 text-indigo-800' : 'text-slate-600 hover:bg-slate-50',
                isSel(o.value) && 'font-bold'
              )}
            >
              <span className="min-w-0 flex-1 truncate">{o.label}</span>
              {o.sub && <span className="shrink-0 text-[10px] text-slate-400">{o.sub}</span>}
              {isSel(o.value) && <Check className="h-4 w-4 shrink-0 text-indigo-600" />}
            </button>
          ))}
        </div>
      )}
    </BulkModal>
  );
}

/** Category picker: real tree (indent 20px/level, chevrons, guide lines, tri-state). */
export function CategoryTreePickerModal(props: {
  index: CategoryIndex;
  selected: string[];
  onToggle: (id: string) => void;
  onCommit: () => void;
  onClose: () => void;
}) {
  const { index, selected, onToggle, onCommit, onClose } = props;
  const [open, setOpen] = useState<Set<string>>(() => new Set(index.roots.map((r) => r.id)));
  const [query, setQuery] = useState('');
  const states = useMemo(() => computeTreeStates(selected, index.byId), [selected, index]);
  const search = useMemo(() => treeSearch(query, index), [query, index]);
  const searching = query.trim() !== '';

  const toggleOpen = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const renderNode = (node: CatNode, depth: number): React.ReactNode => {
    const kids = node.children;
    const st = states[node.id] ?? (selected.includes(node.id) ? 'on' : 'off');
    const isOpen = searching
      ? search.openIds.indexOf(node.id) !== -1 || search.hits.indexOf(node.id) !== -1
      : open.has(node.id);
    if (searching && search.hits.indexOf(node.id) === -1) return null;
    return (
      <div key={node.id} style={{ paddingInlineStart: depth * 20 }}>
        <div
          className={cn(
            'flex min-h-9 w-full items-center gap-2 rounded-md py-1 text-right transition-colors hover:bg-slate-50',
            depth === 0 ? 'text-[14px] font-bold' : depth === 1 ? 'text-[13px] font-medium' : 'text-[13px] text-slate-600'
          )}
        >
          {kids.length > 0 ? (
            <button
              type="button"
              aria-label={isOpen ? 'بستن' : 'باز کردن'}
              onClick={() => toggleOpen(node.id)}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-100"
            >
              {isOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
            </button>
          ) : (
            <span className="inline-block w-5 shrink-0" />
          )}
          <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={st === 'on'}
              ref={(el) => {
                if (el) el.indeterminate = st === 'indeterminate';
              }}
              onChange={() => onToggle(node.id)}
              className="h-3.5 w-3.5 shrink-0 rounded border-slate-300 text-indigo-600"
            />
            <Folder className={cn('h-3.5 w-3.5 shrink-0', depth === 0 ? 'text-indigo-500' : 'text-slate-300')} />
            <span className="truncate" title={categoryPathLabel(index.paths, node.id)}>
              {node.name}
            </span>
            {node.ambiguous && <span className="shrink-0 text-[10px] text-slate-300">#{shortId(node.id)}</span>}
          </label>
          {kids.length > 0 && (
            <span className="b-chip shrink-0 rounded-full bg-slate-100 px-1.5 py-0.5 text-slate-500">{kids.length}</span>
          )}
        </div>
        {isOpen && kids.map((k) => renderNode(k, depth + 1))}
      </div>
    );
  };

  return (
    <BulkModal
      title="دسته‌بندی"
      subtitle="چندانتخابی — والد به‌صورت خودکار انتخاب نمی‌شود"
      onClose={onClose}
      footer={
        <div className="flex items-center gap-2">
          <div className="flex min-w-0 flex-1 flex-wrap gap-1">
            {selected.length === 0 && <span className="text-[11px] text-slate-400">چیزی انتخاب نشده</span>}
            {selected.slice(0, 6).map((id) => (
              <span key={id} className="b-chip flex max-w-40 items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-indigo-700">
                <span className="truncate" title={categoryPathLabel(index.paths, id)}>
                  {categoryPathLabel(index.paths, id) || id}
                </span>
                <button type="button" onClick={() => onToggle(id)} aria-label="حذف" className="text-indigo-400 hover:text-rose-600">
                  ×
                </button>
              </span>
            ))}
            {selected.length > 6 && <span className="b-chip text-slate-400">+{selected.length - 6}</span>}
          </div>
          <button type="button" onClick={onClose} className="shrink-0 rounded-xl bg-white px-3 py-2 text-[12px] font-bold text-slate-500 ring-1 ring-slate-200">
            انصراف
          </button>
          <button type="button" onClick={onCommit} className="shrink-0 rounded-xl bg-indigo-600 px-4 py-2 text-[12px] font-bold text-white hover:bg-indigo-700">
            تایید ({selected.length})
          </button>
        </div>
      }
    >
      <div className="relative">
        <Search className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="جستجو در نام یا مسیر…"
          className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-8 pl-3 text-[13px] outline-none focus:ring-2 focus:ring-indigo-300"
        />
      </div>
      <div className="mt-2 border-s-2 border-slate-100 ps-1">
        {index.roots.map((r) => renderNode(r, 0))}
      </div>
    </BulkModal>
  );
}

/** Thumbnail picker: image grid from the product's own images (existing GET). */
export function ImagePickerModal(props: {
  images: { value: string; label: string }[];
  selected: string | null;
  onPick: (url: string) => void;
  onClose: () => void;
  onReload?: () => void;
}) {
  const { images, selected, onPick, onClose, onReload } = props;
  return (
    <BulkModal
      title="تصویر شاخص"
      subtitle="آپلود در مرحلهٔ بعد"
      onClose={onClose}
      footer={
        <div className="flex items-center gap-2">
          {onReload && (
            <button type="button" onClick={onReload} className="text-[11px] font-bold text-slate-500 hover:text-indigo-600">
              بارگذاری مجدد
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="ms-auto rounded-xl bg-white px-3 py-2 text-[12px] font-bold text-slate-500 ring-1 ring-slate-200"
          >
            بستن
          </button>
        </div>
      }
    >
      {images.length === 0 ? (
        <p className="px-1 py-4 text-[12px] text-slate-400">تصویری برای این محصول یافت نشد</p>
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {images.map((img) => (
            <button
              key={img.value}
              type="button"
              onClick={() => onPick(img.value)}
              title={img.label}
              className={cn(
                'overflow-hidden rounded-xl border transition-colors',
                selected === img.value ? 'border-indigo-500 ring-2 ring-indigo-300' : 'border-slate-200 hover:border-indigo-300'
              )}
            >
              <img src={img.value} alt="" className="h-20 w-full object-cover" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </BulkModal>
  );
}