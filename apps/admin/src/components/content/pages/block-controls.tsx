import React, { useRef } from 'react';
import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';
import { toPersianDigits } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { OptionChoice } from './block-palette';

/**
 * Shared editor controls for the page-block fields.
 *
 * SECURITY: `Segmented` is the ONLY way a block's design option is chosen — it
 * renders a closed enum from block-palette (which mirrors @atico/content-core).
 * There is no free-form class/CSS input anywhere in this module.
 */

/** Labelled control wrapper. */
export function BF({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-[11px] font-medium text-slate-500 mb-1">{label}</label>
      {children}
    </div>
  );
}

export const inputCls =
  'w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/20 transition-all';

/** Closed-enum picker: Persian labels shown, logical values stored. */
export function Segmented({
  options, value, onPick, testidPrefix, wrap = true,
}: {
  options: OptionChoice[];
  value: string;
  onPick: (v: string) => void;
  testidPrefix: string;
  wrap?: boolean;
}) {
  return (
    <div className={cn('flex gap-1', wrap ? 'flex-wrap' : 'flex-nowrap overflow-x-auto')}>
      {options.map((o) => {
        const active = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            data-testid={`${testidPrefix}-${o.value}`}
            onClick={() => onPick(o.value)}
            className={cn(
              'px-2 py-1 text-[11px] rounded-lg border transition-colors whitespace-nowrap',
              active
                ? 'border-indigo-300 bg-indigo-50 text-indigo-700 font-medium'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Generic repeatable-item editor: add / remove / reorder with Persian numbering.
 * Used by gallery, accordion, cards, stats, steps and columns so each of those
 * blocks only has to describe its own item fields.
 */
export function RepeatableList<T>({
  items, onChange, makeItem, renderItem, label, addLabel, testid,
}: {
  items: T[];
  onChange: (next: T[]) => void;
  makeItem: () => T;
  renderItem: (item: T, index: number, update: (patch: Partial<T>) => void) => React.ReactNode;
  label: string;
  addLabel?: string;
  testid: string;
}) {
  const update = (i: number, patch: Partial<T>) => {
    const next = items.slice();
    next[i] = { ...next[i], ...patch };
    onChange(next);
  };

  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= items.length) return;
    const next = items.slice();
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };

  return (
    <div className="space-y-2" data-testid={testid}>
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-slate-500">
          {label} ({toPersianDigits(items.length)})
        </span>
        <button
          type="button"
          data-testid={`${testid}-add`}
          onClick={() => onChange([...items, makeItem()])}
          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
        >
          <Plus className="w-3 h-3" />
          {addLabel || 'افزودن'}
        </button>
      </div>

      {items.length === 0 && (
        <p className="text-[11px] text-slate-400 px-1">
          هنوز موردی اضافه نشده است.
        </p>
      )}

      {items.map((item, i) => (
        <div
          key={i}
          data-testid={`${testid}-item`}
          className="rounded-xl border border-slate-200 bg-slate-50/60 p-2.5 space-y-2"
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] text-slate-400">
              {toPersianDigits(i + 1)}
            </span>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                data-testid={`${testid}-item-up`}
                aria-label="انتقال به بالا"
                disabled={i === 0}
                onClick={() => move(i, -1)}
                className={cn(
                  'p-1 rounded-lg transition-colors',
                  i === 0 ? 'text-slate-200 cursor-not-allowed' : 'text-slate-400 hover:bg-slate-100'
                )}
              >
                <ChevronUp className="w-3 h-3" />
              </button>
              <button
                type="button"
                data-testid={`${testid}-item-down`}
                aria-label="انتقال به پایین"
                disabled={i === items.length - 1}
                onClick={() => move(i, 1)}
                className={cn(
                  'p-1 rounded-lg transition-colors',
                  i === items.length - 1 ? 'text-slate-200 cursor-not-allowed' : 'text-slate-400 hover:bg-slate-100'
                )}
              >
                <ChevronDown className="w-3 h-3" />
              </button>
              <button
                type="button"
                data-testid={`${testid}-item-delete`}
                aria-label="حذف مورد"
                onClick={() => onChange(items.filter((_, k) => k !== i))}
                className="p-1 rounded-lg text-rose-500 hover:bg-rose-50 transition-colors"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          </div>
          {renderItem(item, i, (patch) => update(i, patch))}
        </div>
      ))}
    </div>
  );
}

/**
 * Minimal code editor for raw text (custom_html): a monospace textarea with a
 * line-number gutter whose scroll stays in sync. Acceptable lightweight
 * fallback — no CodeMirror/Monaco is present in node_modules to reuse, and we
 * deliberately avoid adding a heavy dependency for this. Content stays plain
 * TEXT in the editor (never executed/rendered), matching the storefront's
 * sandboxed-iframe rendering boundary.
 */
export function CodeEditorArea({
  value, onChange, rows = 14, placeholder, testid,
}: {
  value: string;
  onChange: (next: string) => void;
  rows?: number;
  placeholder?: string;
  testid: string;
}) {
  const taRef = useRef<HTMLTextAreaElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const lineCount = value.split('\n').length;

  const syncScroll = () => {
    const ta = taRef.current;
    const g = gutterRef.current;
    if (ta && g) g.scrollTop = ta.scrollTop;
  };

  return (
    <div dir="ltr" className="flex max-h-[480px] overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
      <div
        ref={gutterRef}
        aria-hidden="true"
        className="select-none border-r border-slate-200 bg-slate-100 px-2 py-2.5 text-right font-mono text-[11px] leading-[1.6rem] text-slate-400"
      >
        {Array.from({ length: lineCount }, (_, i) => i + 1).join('\n')}
      </div>
      <textarea
        ref={taRef}
        data-testid={testid}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onScroll={syncScroll}
        rows={rows}
        spellCheck={false}
        placeholder={placeholder}
        className="min-w-0 flex-1 resize-y bg-slate-50 px-3 py-2.5 font-mono text-xs leading-[1.6rem] text-slate-800 placeholder:text-slate-400 focus:outline-none"
      />
    </div>
  );
}