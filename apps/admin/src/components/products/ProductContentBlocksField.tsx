import React, { useMemo, useState } from 'react';
import { Plus, Trash2, ChevronUp, ChevronDown, Code2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { toPersianDigits } from '@/lib/format';
import { parseBlocksText, stringifyBlocks } from '@/components/content/pages/blocks-utils';
import {
  blockLabel, blockSummary, PALETTE_BY_TYPE, OPTION_DEFAULTS,
  PRODUCT_DESCRIPTION_PALETTE, PRODUCT_WARRANTY_PALETTE,
} from '@/components/content/pages/block-palette';
import { BlockContentFields } from '@/components/content/pages/BlockFields';
import { ReactTsxEditor, type TsxCompileStatus } from '@/components/content/pages/ReactTsxEditor';
import { PRODUCT_TSX_TEMPLATES } from '@/components/content/pages/tsx-template';
import type { AdminPageBlock } from '@/types/pages';
import {
  PRODUCT_WARRANTY_MAX_BYTES,
  PRODUCT_DESCRIPTION_REACT_MAX_SOURCE,
  PRODUCT_WARRANTY_REACT_MAX_SOURCE,
  PRODUCT_REACT_MODE_CONFLICT_MESSAGE,
} from '@atico/content-core';

/**
 * G36 (B + C) — the reusable structured-blocks field for PRODUCT fields.
 *
 * One component, two field instances:
 *   - «توضیحات کامل» (variant="description", PRODUCT_DESCRIPTION_ALLOWLIST)
 *   - «متن گارانتی»   (variant="compact",   PRODUCT_WARRANTY_ALLOWLIST)
 *
 * A Segmented switch «ساده / بلوکی» keeps the legacy textarea as-is (mode
 * simple = exactly today's field; NOTHING is taken away from an admin). Blocky
 * mode is a small closed-enum editor: palette (derived from the CMS
 * block-palette via the shared allowlist — never a hand-copied subset),
 * per-block content fields (BlockContentFields), reorder/delete, a raw-JSON
 * escape hatch, and LIVE Persian counters for every hard cap (warranty ≤ 6
 * blocks / ≤ 300 chars per text block / ≤ 4 items per feature_list / ≤ 4 KB).
 *
 * SECURITY (absolute red line, G36): the palette is allowlist-derived and the
 * backend middleware enforces the SAME allowlist at the write boundary —
 * `custom_html` / `react_component` cannot reach a product field through any
 * path.
 */

export type ProductFieldVariant = 'description' | 'compact';

interface ProductContentBlocksFieldProps {
  /** The blocks JSON string (single source of truth for blocky mode). */
  value: string;
  /** Propagate the new blocks JSON upward (marks the form dirty). */
  onChange: (next: string) => void;
  /** Current legacy plain-text value (used in simple mode). */
  simpleValue: string;
  /** Propagate the legacy plain-text value upward. */
  onSimpleChange: (next: string) => void;
  /** Closed allowlist of block types for this field (from @atico/content-core). */
  allow: readonly string[];
  /** Storefront render variant — picks the palette + cap behaviour. */
  variant: ProductFieldVariant;
  /** Hard cap on the number of blocks. */
  maxBlocks: number;
  /** Hard cap on serialized bytes. */
  maxBytes: number;
  /** Persian label for the simple textarea. */
  label: string;
  /** Optional Persian hint under the switch. */
  hint?: string;
  /**
   * G36-D — the admin-authored TSX source of this field («کد»). When this and
   * `onCodeChange` are provided the Segmented switch gains its third mode
   * («کد (React TSX)») and renders the SHARED, unmodified `ReactTsxEditor`.
   * Omit them and the field behaves exactly as before (simple / blocky only).
   */
  codeValue?: string;
  /** G36-D — propagate the TSX source upward (marks the form dirty). */
  onCodeChange?: (next: string) => void;
  /** G36-D — last COMPILE outcome of the save path (400 → inline line/column). */
  codeCompileStatus?: TsxCompileStatus;
  /**
   * G36-E — «فقط محتوا» (slot, default) vs «کل سکشن» (section). Only enabled
   * while this field is in code mode. Legacy products (no saved scope) fall
   * back to "slot" — 100% backwards compatible.
   */
  codeScope?: 'slot' | 'section';
  /** G36-E — propagate the scope toggle upward (marks the form dirty). */
  onCodeScopeChange?: (next: 'slot' | 'section') => void;
}

/** G36-E/G36-F — the warning shown while «کل سکشن» is selected. It must match
 *  the field: the warranty card loses its title + badge row, while the
 *  description tab loses the SIDE SPECS GRID (and must rebuild it from the
 *  `product` prop). Showing the warranty text on the description field was a
 *  G36-E UI bug. */
export const PRODUCT_SCOPE_WARNING: Record<ProductFieldVariant, string> = {
  compact:
    '⚠️ در این حالت تیتر و بج‌های پیش‌فرض (ضمانت اصالت / گارانتی معتبر / ارسال سریع) رندر نمی‌شوند و باید در کد خودتان آن‌ها را بسازید.',
  description:
    '⚠️ در این حالت گرید مشخصات فنی کنارِ متن رندر نمی‌شود و باید در کد خودتان با prop محصول آن را بسازید.',
}

/** Exact UTF-8 byte length of a string (serialized JSONB size). */
function utf8Bytes(s: string): number {
  try {
    return new TextEncoder().encode(s).length;
  } catch {
    return s.length;
  }
}

/** Serialized size label for the live counter. */
function bytesLabel(maxBytes: number): string {
  return maxBytes === PRODUCT_WARRANTY_MAX_BYTES
    ? '۴ کیلوبایت'
    : `${toPersianDigits(Math.round(maxBytes / 1024))} کیلوبایت`;
}

/**
 * Per-field hard-cap violations as PERSIAN messages (inline, live).
 * Exportable so the submit path enforces the same rules (defence in depth).
 */
export function productFieldViolations(
  blocks: ReadonlyArray<{ type?: unknown; data?: unknown }>,
  variant: ProductFieldVariant,
  maxBlocks: number,
  maxBytes: number,
  rawJson: string
): string[] {
  const out: string[] = [];
  if (blocks.length > maxBlocks) {
    out.push(`حداکثر ${toPersianDigits(maxBlocks)} بلوک در این فیلد مجاز است (الان ${toPersianDigits(blocks.length)}).`);
  }
  const bytes = utf8Bytes(rawJson);
  if (bytes > maxBytes) {
    out.push(`حجم کل محتوا از ${bytesLabel(maxBytes)} بیشتر است (${toPersianDigits(bytes)} بایت).`);
  }
  if (variant === 'compact') {
    blocks.forEach((b, i) => {
      const type = String(b.type || '');
      const d = (b.data || {}) as Record<string, unknown>;
      const num = (n: number) => toPersianDigits(n);
      if (type === 'feature_list') {
        const items = Array.isArray(d.items) ? d.items : [];
        if (items.length > 4) {
          out.push(`بلوک ${num(i + 1)} (${blockLabel(type)}): حداکثر ۴ آیتم مجاز است (الان ${num(items.length)}).`);
        }
        let textLen = 0;
        for (const it of items) {
          if (!it || typeof it !== 'object') continue;
          const o = it as Record<string, unknown>;
          textLen += String(o.label || '').length + String(o.text || '').length;
        }
        if (textLen > 300) out.push(`بلوک ${num(i + 1)} (${blockLabel(type)}): متن از حداکثر ۳۰۰ کاراکتر بیشتر است (${num(textLen)}).`);
      } else {
        let textLen = 0;
        if (type === 'heading' || type === 'rich_text') textLen = String(d.text || '').length;
        if (type === 'callout') textLen = String(d.title || '').length + String(d.text || '').length;
        if (textLen > 300) out.push(`بلوک ${num(i + 1)} (${blockLabel(type)}): متن از حداکثر ۳۰۰ کاراکتر بیشتر است (${num(textLen)}).`);
      }
    });
  }
  return out;
}

export function ProductContentBlocksField({
  value, onChange, simpleValue, onSimpleChange,
  allow, variant, maxBlocks, maxBytes, label, hint,
  codeValue, onCodeChange, codeCompileStatus,
  codeScope = 'slot', onCodeScopeChange,
}: ProductContentBlocksFieldProps) {
  // Mode is derived from what is actually STORED (one mode at a time, G36-D):
  // a non-empty TSX source → code, else non-empty blocks → blocky, else simple
  // (legacy behaviour — nothing is forced on the admin).
  const codeEnabled = typeof onCodeChange === 'function';
  const [mode, setMode] = useState<'simple' | 'blocky' | 'code'>(() => {
    if (codeEnabled && (codeValue || '').trim()) return 'code';
    try {
      return parseBlocksText(value).length > 0 ? 'blocky' : 'simple';
    } catch {
      return 'simple';
    }
  });

  let parsed: AdminPageBlock[] = [];
  let parseError = '';
  try {
    parsed = parseBlocksText(value);
  } catch (err) {
    parseError = err instanceof Error ? err.message : 'محتوای بلوکی نامعتبر است.';
  }

  const blocks = parsed;
  const bytes = utf8Bytes(value);
  const violations = productFieldViolations(blocks, variant, maxBlocks, maxBytes, value);
  const atBlockCap = blocks.length >= maxBlocks;

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const commit = (next: AdminPageBlock[]) => onChange(stringifyBlocks(next));

  const paletteEntries = (variant === 'compact'
    ? PRODUCT_WARRANTY_PALETTE
    : PRODUCT_DESCRIPTION_PALETTE
  ).filter((e) => allow.includes(e.type));

  const addBlock = (type: string) => {
    if (atBlockCap) return;
    const entry = PALETTE_BY_TYPE[type];
    if (!entry) return;
    let data = entry.make();
    // Warranty field: the compact card is single-column — force perRow=1.
    if (variant === 'compact' && type === 'feature_list') {
      data = { ...data, perRow: 1 };
    }
    const block = {
      id: `b${Date.now()}`,
      type,
      ...OPTION_DEFAULTS,
      data,
    } as unknown as AdminPageBlock;
    const next = [...blocks, block];
    commit(next);
    setCollapsed((prev) => {
      const s = new Set(prev);
      s.delete(block.id);
      return s;
    });
  };

  const removeBlock = (id: string) => commit(blocks.filter((b) => b.id !== id));

  const moveBlock = (id: string, dir: -1 | 1) => {
    const i = blocks.findIndex((b) => b.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= blocks.length) return;
    const next = blocks.slice();
    [next[i], next[j]] = [next[j], next[i]];
    commit(next);
  };

  const updateBlockData = (id: string, patch: Record<string, unknown>) => {
    const next = blocks.map((b) =>
      b.id === id ? ({ ...b, data: { ...(b.data || {}), ...patch } } as AdminPageBlock) : b
    );
    commit(next);
  };

  const toggleCollapsed = (id: string) => {
    setCollapsed((prev) => {
      const s = new Set(prev);
      if (s.has(id)) s.delete(id); else s.add(id);
      return s;
    });
  };

  // G36-D — the Segmented switch is destructive across modes (one body at a
  // time), so every switch that would DISCARD authored content asks first.
  const switchMode = (next: 'simple' | 'blocky' | 'code') => {
    if (next === mode) return;
    const dropsBlocks = blocks.length > 0 && next === 'simple';
    const dropsCode = codeEnabled && (codeValue || '').trim() !== '' && next !== 'code';
    const dropsFromBlocks = next === 'code' && blocks.length > 0;
    if (dropsBlocks || dropsCode || dropsFromBlocks) {
      const what = dropsCode
        ? 'کد فعلی این بخش'
        : dropsBlocks
          ? 'بلوک‌های فعلی این بخش'
          : 'بلوک‌های ساختاریافتهٔ این بخش';
      const ok = window.confirm(
        `با تغییر حالت، ${what} حذف می‌شود و بازگردانی آن ممکن نیست. ادامه می‌دهید؟`
      );
      if (!ok) return;
    }
    if (dropsBlocks || dropsFromBlocks) onChange('');
    if (dropsCode) onCodeChange?.('');
    setMode(next);
  };

  const violationList = violations.map((v, i) => (
    <li key={i} className="text-[11px] leading-relaxed text-rose-600">{v}</li>
  ));

  const modeSwitch = (
    <div className="flex items-center gap-2 flex-wrap">
      <span className="text-[11px] text-slate-500 shrink-0">حالت ورود:</span>
      <div className="flex gap-1">
        <button
          type="button"
          data-testid="pcb-mode-simple"
          onClick={() => { if (mode !== 'simple') switchMode('simple'); }}
          className={cn(
            'px-2.5 py-1 text-[11px] rounded-lg border transition-colors whitespace-nowrap',
            mode === 'simple'
              ? 'border-indigo-300 bg-indigo-50 text-indigo-700 font-medium'
              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          )}
        >
          ساده (متن)
        </button>
        <button
          type="button"
          data-testid="pcb-mode-blocky"
          onClick={() => switchMode('blocky')}
          className={cn(
            'px-2.5 py-1 text-[11px] rounded-lg border transition-colors whitespace-nowrap',
            mode === 'blocky'
              ? 'border-indigo-300 bg-indigo-50 text-indigo-700 font-medium'
              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          )}
        >
          بلوکی (ساختاریافته)
        </button>
        {codeEnabled && (
          <button
            type="button"
            data-testid="pcb-mode-code"
            onClick={() => switchMode('code')}
            className={cn(
              'px-2.5 py-1 text-[11px] rounded-lg border transition-colors whitespace-nowrap inline-flex items-center gap-1',
              mode === 'code'
                ? 'border-indigo-300 bg-indigo-50 text-indigo-700 font-medium'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            )}
          >
            <Code2 className="w-3 h-3" />
            کد (React TSX)
          </button>
        )}
      </div>
      {hint ? <span className="text-[10px] text-slate-400">{hint}</span> : null}
    </div>
  );

  const simpleEditor = (
    <textarea
      data-testid="pcb-simple-textarea"
      rows={variant === 'compact' ? 3 : 6}
      value={simpleValue}
      onChange={(e) => onSimpleChange(e.target.value)}
      placeholder={label}
      className={cn(
        'w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/20 transition-all resize-none leading-7'
      )}
    />
  );

  // G36-D — «کد (React TSX)»: the SHARED, unmodified CMS page editor, driven
  // through a synthetic single-`react_component` JSON (a write-through adapter
  // for the one TSX source this field owns). Its raw-JSON hatch is hidden so the
  // adapter can never be corrupted by hand.
  const codeMaxSource =
    variant === 'compact' ? PRODUCT_WARRANTY_REACT_MAX_SOURCE : PRODUCT_DESCRIPTION_REACT_MAX_SOURCE;
  const codeSource = codeValue || '';
  const codeAdapterJson = useMemo(
    () =>
      JSON.stringify(
        [{ id: 'react1', type: 'react_component', data: { source: codeSource } }],
        null,
        2
      ),
    [codeSource]
  );
  const codeOverCap = codeSource.length > codeMaxSource;

  const handleCodeJsonChange = (next: string) => {
    try {
      const nextBlocks = parseBlocksText(next);
      const first = nextBlocks.find((b) => b.type === 'react_component');
      const d = (first?.data || {}) as Record<string, unknown>;
      onCodeChange?.(typeof d.source === 'string' ? d.source : '');
    } catch {
      // The hatch is hidden for product fields, so a malformed payload can only
      // arrive programmatically — keep the last good source instead of clearing.
    }
  };

  const codeEditor = (
    <div data-testid="pcb-code-editor" className="space-y-3">
      {/* G36-E — دامنهٔ کد: «فقط محتوا» (slot) | «کل سکشن» (section) */}
      {typeof onCodeScopeChange === 'function' && (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] text-slate-500 shrink-0">دامنهٔ کد:</span>
            <div className="flex gap-1" data-testid="pcb-code-scope">
              <button
                type="button"
                data-testid="pcb-code-scope-slot"
                onClick={() => onCodeScopeChange('slot')}
                className={cn(
                  'px-2.5 py-1 text-[11px] rounded-lg border transition-colors whitespace-nowrap',
                  codeScope === 'slot'
                    ? 'border-indigo-300 bg-indigo-50 text-indigo-700 font-medium'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                )}
              >
                فقط محتوا
              </button>
              <button
                type="button"
                data-testid="pcb-code-scope-section"
                onClick={() => onCodeScopeChange('section')}
                className={cn(
                  'px-2.5 py-1 text-[11px] rounded-lg border transition-colors whitespace-nowrap',
                  codeScope === 'section'
                    ? 'border-orange-300 bg-orange-50 text-orange-700 font-medium'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                )}
              >
                کل سکشن
              </button>
            </div>
          </div>
          {codeScope === 'section' && (
            <p
              data-testid="pcb-code-scope-warning"
              className="text-[11px] leading-relaxed text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5"
            >
              {PRODUCT_SCOPE_WARNING[variant]}
            </p>
          )}
          {/* G36-G/I — warranty-only height guide under the «کل سکشن» switch. */}
          {codeScope === 'section' && variant === 'compact' && (
            <p
              data-testid="pcb-code-scope-height-hint"
              className="text-[11px] leading-relaxed text-slate-500 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5"
            >
              ارتفاع پیشنهادی: حداکثر ۳ آیتم / حدود ۴۰۰ پیکسل — اگر بلندتر شود، کارت از ستون خرید بلندتر می‌نشیند (بدون اسکرول، بدون برش).
            </p>
          )}
        </div>
      )}
      <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-2.5 py-1.5 space-y-1">
        <div className="flex flex-wrap gap-2">
          <span className={cn('text-[11px] font-medium', codeOverCap ? 'text-rose-600' : 'text-slate-600')}>
            کد: {toPersianDigits(codeSource.length)} / {toPersianDigits(codeMaxSource)} کاراکتر
          </span>
          {blocks.length > 0 ? (
            <span className="text-[11px] font-medium text-rose-600">
              {PRODUCT_REACT_MODE_CONFLICT_MESSAGE}
            </span>
          ) : null}
        </div>
        <p className="text-[11px] leading-relaxed text-slate-500">
          کامپایل فقط در سرور و در لحظهٔ ذخیره انجام می‌شود؛ قبل از ذخیره «کامپایل و بررسی» را بزنید.
          کد تولیدشده باید همیشه پیش از ذخیره توسط ادمین خوانده و تأیید شود (این بخش برای ادمین
          مورد اعتماد است، نه ورودی کاربر نهایی سایت).
        </p>
      </div>
      <ReactTsxEditor
        blocksText={codeAdapterJson}
        onChange={handleCodeJsonChange}
        compileStatus={codeCompileStatus}
        contextLabel="محصول"
        hideJsonHatch
        seedTemplates={[
          variant === 'compact' ? PRODUCT_TSX_TEMPLATES.warranty : PRODUCT_TSX_TEMPLATES.description,
        ]}
      />
    </div>
  );

  const blockyEditor = (
    <div data-testid="pcb-blocky-editor" className="space-y-3">
      {/* Live counters */}
      <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-2.5 py-1.5">
        <div className="flex flex-wrap gap-2">
          <span className={cn('text-[11px] font-medium', blocks.length > maxBlocks ? 'text-rose-600' : 'text-slate-600')}>
            بلوک‌ها: {toPersianDigits(blocks.length)} / {toPersianDigits(maxBlocks)}
          </span>
          <span className={cn('text-[11px] font-medium', bytes > maxBytes ? 'text-rose-600' : 'text-slate-600')}>
            حجم: {toPersianDigits(bytes)} بایت / {bytesLabel(maxBytes)}
          </span>
        </div>
        {violationList.length > 0 && (
          <ul className="mt-1.5 space-y-0.5">{violationList}</ul>
        )}
        {parseError ? (
          <p className="mt-1.5 text-[11px] leading-relaxed text-rose-600" data-testid="pcb-parse-error">
            {parseError}
          </p>
        ) : null}
      </div>

      {/* Add-block palette (allowlist-derived) */}
      <div className="rounded-lg border border-slate-100 bg-white">
        <button
          type="button"
          data-testid="pcb-palette-toggle"
          disabled={atBlockCap}
          onClick={() => setPaletteOpen(!paletteOpen)}
          className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-lg transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          {atBlockCap
            ? `سقف بلوک‌ها رسیده است (${toPersianDigits(maxBlocks)})`
            : paletteOpen ? 'بستن منوی بلوک‌ها' : 'افزودن بلوک'}
        </button>
        {paletteOpen && !atBlockCap && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {paletteEntries.map((entry) => (
              <button
                key={entry.type}
                type="button"
                data-testid={`pcb-add-${entry.type}`}
                onClick={() => addBlock(entry.type)}
                title={entry.hint}
                className="px-2.5 py-1.5 text-[11px] rounded-lg border border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/40 transition-colors text-right"
              >
                <span className="block font-medium text-slate-800">{entry.label}</span>
                <span className="block text-[10px] text-slate-400">{entry.hint}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Block list */}
      {blocks.length === 0 ? (
        <p className="text-xs text-slate-400">
          هنوز بلوکی اضافه نشده. دکمهٔ «افزودن بلوک» را بزنید.
        </p>
      ) : (
        <div className="space-y-2">
          {blocks.map((block, idx) => {
            const isCollapsed = collapsed.has(block.id);
            const d = (block.data || {}) as Record<string, unknown>;
            // Per-field quick required-field feedback (mirrors blockProblems).
            const problems: string[] = [];
            if (block.type === 'image' && !String(d.alt || '').trim()) {
              problems.push('متن جایگزین (alt) الزامی است');
            }
            if (block.type === 'image_text') {
              const img = d.image && typeof d.image === 'object' ? (d.image as Record<string, unknown>) : null;
              if (!img || !String(img.url || '').trim()) problems.push('تصویر انتخاب نشده است');
            }
            return (
              <div key={block.id} className="rounded-xl border border-slate-100 bg-white" data-testid={`pcb-block-${block.type}`}>
                <div className="flex items-center justify-between gap-2 px-2.5 py-2">
                  <button
                    type="button"
                    onClick={() => toggleCollapsed(block.id)}
                    className="min-w-0 flex-1 text-right text-xs font-semibold text-slate-700"
                  >
                    <span className="block truncate">{toPersianDigits(idx + 1)}. {blockLabel(block.type)}</span>
                    <span className="block text-[10px] text-slate-400 truncate">{blockSummary(block)}</span>
                  </button>
                  <div className="flex items-center gap-0.5">
                    <button type="button" aria-label="انتقال به بالا" disabled={idx === 0} onClick={() => moveBlock(block.id, -1)} className={cn('p-1 rounded-lg transition-colors', idx === 0 ? 'text-slate-200 cursor-not-allowed' : 'text-slate-400 hover:bg-slate-100')}>
                      <ChevronUp className="w-3 h-3" />
                    </button>
                    <button type="button" aria-label="انتقال به پایین" disabled={idx === blocks.length - 1} onClick={() => moveBlock(block.id, 1)} className={cn('p-1 rounded-lg transition-colors', idx === blocks.length - 1 ? 'text-slate-200 cursor-not-allowed' : 'text-slate-400 hover:bg-slate-100')}>
                      <ChevronDown className="w-3 h-3" />
                    </button>
                    <button type="button" aria-label="حذف بلوک" onClick={() => removeBlock(block.id)} className="p-1 rounded-lg text-rose-500 hover:bg-rose-50 transition-colors">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                {problems.length > 0 && (
                  <p className="px-2.5 py-1 text-[10px] text-amber-700 leading-relaxed">
                    {problems.join(' · ')}
                  </p>
                )}
                {!isCollapsed && (
                  <div className="px-2.5 py-2 border-t border-slate-100">
                    <BlockContentFields
                      block={block}
                      onChange={(patch) => updateBlockData(block.id, patch)}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Raw JSON escape hatch */}
      <div className="rounded-lg border border-slate-100 bg-slate-50/40">
        <button
          type="button"
          data-testid="pcb-advanced-toggle"
          onClick={() => setAdvancedOpen(!advancedOpen)}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-700 hover:bg-slate-100 px-2.5 py-1.5 rounded-lg transition-colors"
        >
          <Code2 className="w-3 h-3" />
          {advancedOpen ? 'بستن ویرایش پیشرفته (JSON)' : 'ویرایش پیشرفته (JSON)'}
        </button>
        {advancedOpen && (
          <textarea
            data-testid="pcb-json-area"
            dir="ltr"
            spellCheck={false}
            rows={8}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="mt-1.5 w-full font-mono text-xs leading-[1.4rem] text-slate-700 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none resize-y"
          />
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-3" data-testid="product-content-blocks-field">
      {modeSwitch}
      {mode === 'simple' ? simpleEditor : mode === 'code' ? codeEditor : blockyEditor}
    </div>
  );
}
