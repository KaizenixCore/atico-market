import React, { useMemo, useState } from 'react';
import {
  ChevronDown, ChevronUp, Copy, Plus, Trash2, AlertCircle, LayoutGrid, CheckCircle2, Code2, X,
} from 'lucide-react';
import { Skeleton } from '@/components/shared/LoadingState';
import { BlockContentFields } from './BlockFields';
import { CodeFirstEditor } from './CodeFirstEditor';
import { ReactTsxEditor } from './ReactTsxEditor';
import type { TsxCompileStatus } from './ReactTsxEditor';
import { parseBlocksText, stringifyBlocks } from './blocks-utils';
import {
  BLOCK_PALETTE, BLOCK_GROUP_LABELS, blockLabel, blockSummary,
  collectBlockProblems, OPTION_GROUPS, OPTION_DEFAULTS, PALETTE_BY_TYPE,
} from './block-palette';
import type { BlockGroup } from './block-palette';
import { toPersianDigits } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { AdminPageBlock } from '@/types/pages';

interface PageBlocksEditorProps {
  /** The blocks JSON text (single source of truth for the page body). */
  blocksText: string;
  /** Propagate the new blocks JSON upward (marks the form dirty). */
  onChange: (next: string) => void;
  /** True while the page is still loading (skeleton instead of an empty state). */
  loading?: boolean;
  /** Last server-side compile outcome for react_component saves (400 → error). */
  compileStatus?: TsxCompileStatus;
}

const GROUP_ORDER: BlockGroup[] = ['basic', 'media', 'section', 'advanced'];

/**
 * Gate 2C-1 — code-first authoring is the PRIMARY page editor now.
 * The graphical builder below stays fully COMPILED and INTACT, but its tab is
 * hidden behind this flag. Flip to `true` to restore the «بلوک‌های گرافیکی» tab.
 */
const SHOW_GRAPHICAL_BUILDER = false;

type EditorTab = 'code' | 'graphical';

/**
 * Visual block editor — Phase 3 / Gate 2B-3a (half A).
 *
 * Scope of THIS half: the block LIST (add anywhere / duplicate / reorder /
 * collapse / delete), the add-block PALETTE, the shared presentation OPTIONS
 * with Persian labels, and the raw-JSON escape hatch (collapsed).
 * Per-type content fields (hero title, accordion items, …) arrive in half B —
 * until then those remain editable through the JSON escape hatch, so no
 * capability is lost.
 *
 * The JSON text stays the single source of truth that save() already sends, so
 * Phase B's save/autosave logic and the backend contract are untouched.
 */
export function PageBlocksEditor({ blocksText, onChange, loading, compileStatus }: PageBlocksEditorProps) {
  /** Gate 2C-1 — «کد» is the DEFAULT active tab. */
  const [tab, setTab] = useState<EditorTab>('code');

  const parsed = useMemo(() => {
    try {
      return { ok: true as const, blocks: parseBlocksText(blocksText) };
    } catch {
      return { ok: false as const, blocks: [] as AdminPageBlock[] };
    }
  }, [blocksText]);

  const blocks = parsed.blocks;

  // Gate 3A / G4 — the «کد» tab shows the TSX editor ONLY when the page body
  // actually contains a react_component block; otherwise the custom_html HTML
  // editor keeps its exact current behaviour (pages like faq are untouched).
  const hasReactBlocks = useMemo(
    () => parsed.ok && blocks.some((b) => b.type === 'react_component'),
    [parsed.ok, blocks]
  );

  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [paletteAt, setPaletteAt] = useState<number | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const problems = useMemo(() => collectBlockProblems(blocks), [blocks]);
  const problemCount = Object.keys(problems).length;

  const commit = (next: AdminPageBlock[]) => onChange(stringifyBlocks(next));

  const addBlock = (type: string, at: number) => {
    const entry = PALETTE_BY_TYPE[type];
    if (!entry) return;
    const block = {
      id: `b${Date.now()}`,
      type,
      ...OPTION_DEFAULTS,
      data: entry.make(),
    } as unknown as AdminPageBlock;
    commit([...blocks.slice(0, at), block, ...blocks.slice(at)]);
    setPaletteAt(null);
    setCollapsed((prev) => {
      const s = new Set(prev);
      s.delete(block.id);
      return s;
    });
  };

  const handleAddReactBlock = () => {
    // Gate 3A / G6 (A1/A2) — create the block (only when the page has none; we
    // never wipe an existing TSX body) and switch the «کد» tab, which mounts
    // ReactTsxEditor because `hasReactBlocks` is now true.
    const exists = parsed.ok && blocks.some((b) => b.type === 'react_component');
    // Never touch the document while its JSON is broken — `blocks` would be
    // empty and committing would silently destroy the user's body. Switching the
    // tab still shows the read-only "JSON نامعتبر" warning, as before.
    if (parsed.ok && !exists) {
      const entry = PALETTE_BY_TYPE['react_component'];
      if (entry) {
        const block = {
          id: `b${Date.now()}`,
          type: 'react_component',
          ...OPTION_DEFAULTS,
          data: entry.make(),
        } as unknown as AdminPageBlock;
        commit([...blocks, block]);
        setCollapsed((prev) => {
          const s = new Set(prev);
          s.delete(block.id);
          return s;
        });
      }
    }
    setTab('code');
  };

  const removeBlock = (id: string) => {
    commit(blocks.filter((b) => b.id !== id));
    setConfirmId(null);
  };

  const duplicateBlock = (id: string) => {
    const i = blocks.findIndex((b) => b.id === id);
    if (i < 0) return;
    const copy = {
      ...blocks[i],
      id: `b${Date.now()}`,
      data: JSON.parse(JSON.stringify(blocks[i].data ?? {})),
    } as unknown as AdminPageBlock;
    commit([...blocks.slice(0, i + 1), copy, ...blocks.slice(i + 1)]);
  };

  const moveBlock = (id: string, dir: -1 | 1) => {
    const i = blocks.findIndex((b) => b.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= blocks.length) return;
    const next = [...blocks];
    [next[i], next[j]] = [next[j], next[i]];
    commit(next);
  };

  const setOption = (id: string, key: string, value: string) => {
    commit(blocks.map((b) => (b.id === id ? { ...b, [key]: value } : b)) as AdminPageBlock[]);
  };

  const setData = (id: string, patch: Record<string, unknown>) => {
    // One atomic commit. Note: a block whose schema carries its OWN data.align
    // (heading) must keep the shared top-level align in step — doing that here,
    // rather than as a second call from the field, avoids two commits racing on
    // the same stale `blocks` snapshot (which silently dropped one of them).
    commit(blocks.map((b) => {
      if (b.id !== id) return b;
      const next = {
        ...b,
        data: { ...(b.data as Record<string, unknown>), ...patch },
      } as AdminPageBlock;
      if (typeof patch.align === 'string') next.align = patch.align as string;
      return next;
    }));
  };

  const toggleCollapsed = (id: string) => {
    setCollapsed((prev) => {
      const s = new Set(prev);
      if (s.has(id)) s.delete(id); else s.add(id);
      return s;
    });
  };

  if (loading) {
    return (
      <div className="space-y-3" data-testid="page-blocks-skeleton">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-20 w-full rounded-xl" />
        <Skeleton className="h-20 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-3" data-testid="page-blocks-editor">
      <div className="flex items-center gap-2 flex-wrap">
        <EditorTabs active={tab} onChange={setTab} />
        {/* Gate 3A / G6 (A1) — the second button in the SAME toolbar as «</> کد»:
            it creates a react_component block and opens the TSX editor. */}
        <button
          type="button"
          data-testid="add-react-block"
          onClick={handleAddReactBlock}
          title="ساخت بلاک react_component و باز کردن ادیتور TSX"
          className={cn(
            'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors',
            tab === 'code' && hasReactBlocks
              ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          )}
        >
          <span aria-hidden="true">⚛</span>
          کد React (TSX)
        </button>
      </div>

      {tab === 'code' ? (
        hasReactBlocks ? (
          <ReactTsxEditor
            blocksText={blocksText}
            onChange={onChange}
            compileStatus={compileStatus}
          />
        ) : (
          <CodeFirstEditor blocksText={blocksText} onChange={onChange} />
        )
      ) : !parsed.ok ? null : (
        <div className="space-y-3">
      {/* Broken JSON is reported by the escape hatch below; the visual list
          cannot safely operate on it, so it renders nothing rather than
          guessing at intent. */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <label className="text-sm font-medium text-slate-700 flex items-center gap-1.5">
          <LayoutGrid className="w-4 h-4 text-slate-400" />
          بلاک‌های محتوا
          <span className="text-xs font-normal text-slate-400">
            ({toPersianDigits(blocks.length)} بلاک)
          </span>
        </label>
        <button
          type="button"
          data-testid="open-palette-top"
          onClick={() => setPaletteAt(blocks.length)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          افزودن بلاک
        </button>
      </div>

      {problemCount > 0 && (
        <div
          data-testid="blocks-problem-banner"
          className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800"
        >
          <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          <span>
            {toPersianDigits(problemCount)} بلاک هنوز کامل نیست — تا تکمیل نشدن، ذخیره انجام نمی‌شود.
          </span>
        </div>
      )}

      {!blocks.length && (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-8 text-center">
          <p className="text-sm text-slate-500">هنوز بلاکی اضافه نشده است.</p>
          <button
            type="button"
            data-testid="empty-add-block"
            onClick={() => setPaletteAt(0)}
            className="mt-3 inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            افزودن نخستین بلاک
          </button>
        </div>
      )}

      {blocks.map((b, i) => {
        const isCollapsed = collapsed.has(b.id);
        const issues = problems[b.id] || [];
        return (
          <div key={b.id} data-testid="block-card" data-block-type={b.type}>
            {paletteAt === i && (
              <PaletteMenu onPick={(t) => addBlock(t, i)} onClose={() => setPaletteAt(null)} />
            )}
            <div
              className={cn(
                'rounded-xl border bg-white transition-colors',
                issues.length ? 'border-amber-300' : 'border-slate-200'
              )}
            >
              <div className="flex items-center gap-1 px-2.5 py-2 border-b border-slate-100">
                <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                  {toPersianDigits(i + 1)}
                </span>
                <button
                  type="button"
                  data-testid="block-toggle"
                  onClick={() => toggleCollapsed(b.id)}
                  className="flex-1 min-w-0 flex items-center gap-1.5 text-right px-1 py-0.5 rounded-lg hover:bg-slate-50 transition-colors"
                >
                  {isCollapsed
                    ? <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    : <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                  <span className="text-xs font-semibold text-slate-700 shrink-0">{blockLabel(b.type)}</span>
                  {isCollapsed && (
                    <span className="text-[11px] text-slate-400 truncate">{blockSummary(b)}</span>
                  )}
                  {issues.length > 0 && <AlertCircle className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
                </button>
                <IconBtn testid="block-up" label="انتقال به بالا" disabled={i === 0}
                  onClick={() => moveBlock(b.id, -1)}><ChevronUp className="w-3.5 h-3.5" /></IconBtn>
                <IconBtn testid="block-down" label="انتقال به پایین" disabled={i === blocks.length - 1}
                  onClick={() => moveBlock(b.id, 1)}><ChevronDown className="w-3.5 h-3.5" /></IconBtn>
                <IconBtn testid="block-duplicate" label="تکرار بلاک"
                  onClick={() => duplicateBlock(b.id)}><Copy className="w-3.5 h-3.5" /></IconBtn>
                <IconBtn testid="block-insert-after" label="افزودن بلاک بعد از این"
                  onClick={() => setPaletteAt(i + 1)}><Plus className="w-3.5 h-3.5" /></IconBtn>
                <IconBtn testid="block-delete" label="حذف بلاک" danger
                  onClick={() => setConfirmId(b.id)}><Trash2 className="w-3.5 h-3.5" /></IconBtn>
              </div>

              {!isCollapsed && (
                <div className="p-3 space-y-3">
                  {issues.length > 0 && (
                    <ul data-testid="block-issues" className="space-y-1">
                      {issues.map((msg) => (
                        <li key={msg} className="flex items-start gap-1.5 text-xs text-amber-700">
                          <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />{msg}
                        </li>
                      ))}
                    </ul>
                  )}

                  <BlockContentFields
                    block={b}
                    onChange={(patch) => setData(b.id, patch)}
                  />

                  <OptionsPanel
                    block={b}
                    onChange={(key, value) => setOption(b.id, key, value)}
                  />
                </div>
              )}
            </div>

            {confirmId === b.id && (
              <ConfirmDelete
                label={blockLabel(b.type)}
                onCancel={() => setConfirmId(null)}
                onConfirm={() => removeBlock(b.id)}
              />
            )}
          </div>
        );
      })}

      {/* Trailing palette: the "add at the end" case (and the empty page case).
          Without this, paletteAt === blocks.length matches no card index. */}
      {paletteAt === blocks.length && (
        <PaletteMenu
          onPick={(t) => addBlock(t, blocks.length)}
          onClose={() => setPaletteAt(null)}
        />
      )}

      <AdvancedJson
        open={advancedOpen}
        onToggle={() => setAdvancedOpen((v) => !v)}
        blocksText={blocksText}
        onChange={onChange}
      />
        </div>
      )}
    </div>
  );
}

/** Gate 2C-1 — tab bar: «کد» (default) + «بلوک‌های گرافیکی» (flag-hidden). */
function EditorTabs({ active, onChange }: { active: EditorTab; onChange: (t: EditorTab) => void }) {
  const base =
    'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors';
  return (
    <div
      role="tablist"
      aria-label="حالت ویرایش برگه"
      data-testid="blocks-tabs"
      className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 w-fit"
    >
      <button
        type="button"
        role="tab"
        aria-selected={active === 'code'}
        data-testid="tab-code"
        onClick={() => onChange('code')}
        className={cn(
          base,
          active === 'code'
            ? 'bg-indigo-600 text-white shadow-sm'
            : 'text-slate-600 hover:bg-slate-50'
        )}
      >
        <Code2 className="w-3.5 h-3.5" />
        کد
      </button>
      {SHOW_GRAPHICAL_BUILDER && (
        <button
          type="button"
          role="tab"
          aria-selected={active === 'graphical'}
          data-testid="tab-graphical"
          onClick={() => onChange('graphical')}
          className={cn(
            base,
            active === 'graphical'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-50'
          )}
        >
          <LayoutGrid className="w-3.5 h-3.5" />
          بلوک‌های گرافیکی
        </button>
      )}
    </div>
  );
}

/** Small icon-only action button with an accessible Persian label. */
function IconBtn({
  testid, label, onClick, disabled, danger, children,
}: {
  testid: string;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      data-testid={testid}
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'p-1.5 rounded-lg transition-colors shrink-0',
        disabled
          ? 'text-slate-200 cursor-not-allowed'
          : danger
            ? 'text-rose-500 hover:bg-rose-50'
            : 'text-slate-400 hover:bg-slate-100 hover:text-slate-600'
      )}
    >
      {children}
    </button>
  )
}

/**
 * The shared presentation options every block carries (align / background /
 * padding / width / motion). Values are closed enums; the UI shows Persian
 * words and never exposes the raw stored string to the user.
 */
function OptionsPanel({
  block, onChange,
}: {
  block: AdminPageBlock;
  onChange: (key: string, value: string) => void;
}) {
  const rec = block as unknown as Record<string, unknown>;
  return (
    <div className="space-y-2.5 rounded-xl bg-slate-50/70 border border-slate-100 p-3" data-testid="block-options">
      <p className="text-[11px] font-semibold text-slate-500">ظاهر بلاک</p>
      {OPTION_GROUPS.map((group) => {
        const current = String(rec[group.key] ?? OPTION_DEFAULTS[group.key] ?? '');
        return (
          <div key={group.key} className="flex items-start gap-2 flex-wrap">
            <span className="text-[11px] text-slate-500 w-24 shrink-0 pt-1">{group.title}</span>
            <div className="flex flex-wrap gap-1">
              {group.options.map((opt) => {
                const active = current === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    data-testid={`opt-${group.key}-${opt.value}`}
                    onClick={() => onChange(group.key, opt.value)}
                    className={cn(
                      'px-2 py-1 text-[11px] rounded-lg border transition-colors',
                      active
                        ? 'border-indigo-300 bg-indigo-50 text-indigo-700 font-medium'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Add-block palette, grouped by purpose. `code_block` has no entry in
 * BLOCK_PALETTE, so it cannot be added from here by construction.
 */
function PaletteMenu({
  onPick, onClose,
}: {
  onPick: (type: string) => void;
  onClose: () => void;
}) {
  return (
    <div
      className="mb-2 rounded-xl border border-indigo-200 bg-white shadow-sm p-3"
      data-testid="block-palette"
    >
      <div className="flex items-center justify-between mb-2">
        <p className="text-xs font-semibold text-slate-700">افزودن بلاک</p>
        <button
          type="button"
          data-testid="palette-close"
          aria-label="بستن فهرست بلاک‌ها"
          onClick={onClose}
          className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="space-y-3">
        {GROUP_ORDER.map((group) => {
          const entries = BLOCK_PALETTE.filter((e) => e.group === group);
          if (!entries.length) return null;
          return (
            <div key={group}>
              <p className="text-[11px] text-slate-400 mb-1">{BLOCK_GROUP_LABELS[group]}</p>
              <div className="flex flex-wrap gap-1.5">
                {entries.map((entry) => (
                  <button
                    key={entry.type}
                    type="button"
                    data-testid={`palette-${entry.type}`}
                    title={entry.hint}
                    onClick={() => onPick(entry.type)}
                    className="px-2.5 py-1.5 text-[11px] rounded-lg border border-slate-200 text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 transition-colors"
                  >
                    {entry.label}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Inline delete confirmation — destructive action never fires on one click. */
function ConfirmDelete({
  label, onCancel, onConfirm,
}: {
  label: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div
      data-testid="block-delete-confirm"
      className="mt-1 flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2"
    >
      <p className="text-xs text-rose-700">بلاک «{label}» حذف شود؟</p>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          data-testid="block-delete-cancel"
          onClick={onCancel}
          className="px-2.5 py-1 text-[11px] rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 transition-colors"
        >
          انصراف
        </button>
        <button
          type="button"
          data-testid="block-delete-confirm-yes"
          onClick={onConfirm}
          className="px-2.5 py-1 text-[11px] rounded-lg bg-rose-600 text-white hover:bg-rose-700 transition-colors"
        >
          حذف
        </button>
      </div>
    </div>
  );
}

/**
 * The raw-JSON escape hatch, COLLAPSED by default. This is the user's safety
 * net (and the only way to edit fields half B has not covered yet), so it is
 * never removed — it just stops dominating the editor.
 */
function AdvancedJson({
  open, onToggle, blocksText, onChange,
}: {
  open: boolean;
  onToggle: () => void;
  blocksText: string;
  onChange: (next: string) => void;
}) {
  let err: string | null = null;
  let count = 0;
  try {
    count = parseBlocksText(blocksText).length;
  } catch (e) {
    err = e instanceof Error ? e.message : 'JSON نامعتبر است.';
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white" data-testid="advanced-json">
      <button
        type="button"
        data-testid="advanced-json-toggle"
        onClick={onToggle}
        className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-right"
      >
        <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
          <Code2 className="w-3.5 h-3.5 text-slate-400" />
          ویرایش پیشرفته (JSON)
          <span className="text-[11px] font-normal text-slate-400">— راه فرار برای رفع اشکال</span>
        </span>
        {open
          ? <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          : <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
      </button>

      {open && (
        <div className="px-3 pb-3">
          <textarea
            data-testid="blocks-json-textarea"
            value={blocksText}
            onChange={(e) => onChange(e.target.value)}
            dir="ltr"
            spellCheck={false}
            rows={14}
            className={cn(
              'w-full px-3.5 py-3 text-xs font-mono leading-relaxed border rounded-xl bg-slate-50 text-slate-800 focus:outline-none focus:ring-2 transition-all',
              err
                ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-500/20'
                : 'border-slate-200 focus:border-indigo-400 focus:ring-indigo-500/20'
            )}
          />
          <div className="flex items-center gap-1.5 mt-2 text-xs">
            {err ? (
              <span className="flex items-center gap-1.5 text-rose-600">
                <AlertCircle className="w-3.5 h-3.5" />
                {err}
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-emerald-600 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                قالب بلاک‌ها معتبر است ({toPersianDigits(count)} بلاک)
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

