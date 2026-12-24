import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp, Code2, CheckCircle2, Loader2, Sparkles, Zap } from 'lucide-react';
import { EditorView, keymap, lineNumbers, drawSelection, dropCursor, highlightActiveLine, highlightActiveLineGutter } from '@codemirror/view';
import { EditorState, Compartment } from '@codemirror/state';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { syntaxHighlighting, defaultHighlightStyle, bracketMatching, indentOnInput } from '@codemirror/language';
import { javascript } from '@codemirror/lang-javascript';
import { parseBlocksText, stringifyBlocks } from './blocks-utils';
import { TSX_TEMPLATE } from './tsx-template';
import { validateReactComponentSource } from '@/lib/medusa-client';
import { toPersianDigits } from '@/lib/format';
import type { AdminPageBlock } from '@/types/pages';
import { cn } from '@/lib/utils';

/**
 * Gate 3A / G4 — TSX authoring mode for the `react_component` block.
 *
 * Shown in the «کد» tab INSTEAD of the custom_html HTML editor whenever the
 * page body contains a react_component block (see PageBlocksEditor). The
 * custom_html CodeFirstEditor is never touched — pages without a
 * react_component keep their EXACT current behaviour.
 *
 * Contract (same as every block editor here): `blocksText` (the pretty JSON)
 * stays the single source of truth. This component reads/upserts the `source`
 * of the FIRST react_component block through the same `onChange(blocksText)`
 * path, so save/autosave/publish/backend validation are untouched.
 *
 * There is NO live preview (per Gate 3A): the only server feedback shown is the
 * compile status — success, or the exact { message, line, column } the backend
 * returns with its 400, rendered BELOW the editor (never in a toast).
 */

export type TsxCompileStatus =
  | { state: 'idle' }
  | { state: 'ok' }
  | { state: 'error'; message: string; line: number | null; column: number | null };

/** Result of the «کامپایل و بررسی» button (POST /admin/content/pages/validate). */
type TsxCheckState =
  | { state: 'idle' }
  | { state: 'checking' }
  | { state: 'ok'; message: string }
  | { state: 'error'; message: string; line: number | null; column: number | null };

interface ReactTsxEditorProps {
  blocksText: string;
  onChange: (next: string) => void;
  loading?: boolean;
  /** Last compile outcome reported by the backend save (400 → error with line/col). */
  compileStatus?: TsxCompileStatus;
  /**
   * G36-D — the noun used in the page-flavoured helper texts ("صفحه" by
   * default, "محصول" for the product content fields). Purely cosmetic: the
   * component's behaviour is IDENTICAL whatever is passed here, so every CMS
   * page keeps today's exact wording.
   */
  contextLabel?: string;
  /**
   * G36-E — hide the raw-JSON escape hatch. The product fields feed this editor
   * a SYNTHETIC single-block JSON (a write-through adapter for one TSX source),
   * so hand-editing that JSON would only corrupt the adapter. Defaults to false
   * → the CMS page editor keeps the hatch (and its broken-JSON recovery).
   */
  hideJsonHatch?: boolean;
  /**
   * G36-E — product starter templates. When provided (non-empty) it REPLACES
   * the single «درج قالب پایه» button with one button per starter, each still
   * enabled only while the editor is empty. CMS pages keep today's exact
   * single-button behaviour (TSX_TEMPLATE).
   */
  seedTemplates?: Array<{ label: string; hint?: string; source: string }>;
}

const EDITOR_HEIGHT_PX = 460;

/**
 * Monospace stack for the editor (same rationale as CodeFirstEditor): the
 * admin's global reset applies `font-family` DIRECTLY on every element, so each
 * CodeMirror node needs its own declaration or it renders in the Persian font.
 */
const MONO_FONT =
  "'JetBrains Mono', 'Fira Code', ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace";

const editorTheme = EditorView.theme(
  {
    '&': {
      direction: 'ltr',
      textAlign: 'left',
      fontSize: '13px',
      fontFamily: MONO_FONT,
      backgroundColor: '#fbfbfd',
      color: '#1e293b',
      height: `${EDITOR_HEIGHT_PX}px`,
    },
    '.cm-scroller': { fontFamily: MONO_FONT, lineHeight: '1.7' },
    '.cm-content': { fontFamily: MONO_FONT, caretColor: '#4f46e5' },
    '.cm-content *': { fontFamily: MONO_FONT },
    '.cm-line': { fontFamily: MONO_FONT, padding: '0 12px' },
    '.cm-gutters': {
      fontFamily: MONO_FONT,
      backgroundColor: '#f1f5f9',
      color: '#94a3b8',
      borderRight: '1px solid #e2e8f0',
    },
    '.cm-activeLineGutter': { backgroundColor: '#e2e8f0', color: '#334155' },
    '.cm-activeLine': { backgroundColor: 'rgba(99, 102, 241, 0.06)' },
    '&.cm-focused': { outline: 'none' },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground': {
      backgroundColor: '#c7d2fe',
    },
    '.cm-cursor': { borderLeftColor: '#4f46e5', borderLeftWidth: '2px' },
    '.cm-matchingBracket': { backgroundColor: '#c7d2fe', outline: '1px solid #6366f1' },
  },
  { dark: false }
);

const readOnlyCompartment = new Compartment();

/** Find the FIRST react_component block's source ('' when absent). */
function findSource(blocks: AdminPageBlock[]): { source: string; count: number } {
  const count = blocks.filter((b) => b.type === 'react_component').length;
  const first = blocks.find((b) => b.type === 'react_component');
  const source =
    first && first.data && typeof first.data.source === 'string' ? first.data.source : '';
  return { source, count };
}

/** Insert/update the FIRST react_component block's source (creates it if absent). */
function upsertSource(blocks: AdminPageBlock[], nextSource: string): AdminPageBlock[] {
  const idx = blocks.findIndex((b) => b.type === 'react_component');
  if (idx === -1) {
    return [
      ...blocks,
      {
        id: `b${Date.now()}`,
        type: 'react_component',
        data: { source: nextSource },
      } as unknown as AdminPageBlock,
    ];
  }
  return blocks.map((b, i) =>
    i === idx
      ? ({ ...b, data: { ...(b.data ?? {}), source: nextSource } } as AdminPageBlock)
      : b
  );
}
export function ReactTsxEditor({
  blocksText,
  onChange,
  loading,
  compileStatus,
  contextLabel = 'صفحه',
  hideJsonHatch = false,
  seedTemplates,
}: ReactTsxEditorProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  const commitRef = useRef<(text: string) => void>(() => {});
  const lastSourceRef = useRef<string | null>(null);
  // Synchronous mirror of the blocks JSON — two keystrokes fired before a
  // re-render must never see a stale body (same pattern as CodeFirstEditor).
  const jsonMirrorRef = useRef<string>(blocksText);
  const [jsonOpen, setJsonOpen] = useState(false);
  const [check, setCheck] = useState<TsxCheckState>({ state: 'idle' });

  jsonMirrorRef.current = blocksText;
  useEffect(() => { onChangeRef.current = onChange; });

  const parsed = useMemo(() => {
    try {
      return { ok: true as const, blocks: parseBlocksText(blocksText) };
    } catch {
      return { ok: false as const, blocks: [] as AdminPageBlock[] };
    }
  }, [blocksText]);

  const { source, count } = parsed.ok
    ? findSource(parsed.blocks)
    : { source: '', count: 0 };

  /** Commit a new source string into the blocks JSON (same path as every editor). */
  const commitSource = (text: string) => {
    let blocks: AdminPageBlock[] | null = null;
    try {
      blocks = parseBlocksText(jsonMirrorRef.current);
    } catch {
      return;
    }
    const next = stringifyBlocks(upsertSource(blocks, text));
    jsonMirrorRef.current = next;
    onChangeRef.current(next);
  };
  commitRef.current = commitSource;

  // Mount CodeMirror once (first-render `source` = the page's current TSX).
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    lastSourceRef.current = source;
    const view = new EditorView({
      parent: container,
      state: EditorState.create({
        doc: source,
        extensions: [
          lineNumbers(),
          history(),
          drawSelection(),
          dropCursor(),
          indentOnInput(),
          bracketMatching(),
          highlightActiveLine(),
          highlightActiveLineGutter(),
          javascript({ typescript: true, jsx: true }),
          keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
          syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
          editorTheme,
          readOnlyCompartment.of(EditorState.readOnly.of(!parsed.ok)),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) commitRef.current(update.state.doc.toString());
          }),
        ],
      }),
    });
    editorRef.current = view;
    return () => {
      editorRef.current = null;
      view.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the editor in lockstep with external changes (page load, autosave,
  // JSON hatch) and toggle read-only when the blocks JSON is broken.
  useEffect(() => {
    const view = editorRef.current;
    if (!view) return;
    const targetReadOnly = !parsed.ok;
    if (view.state.facet(EditorState.readOnly) !== targetReadOnly) {
      view.dispatch({
        effects: readOnlyCompartment.reconfigure(EditorState.readOnly.of(targetReadOnly)),
      });
    }
    if (targetReadOnly) return;
    const expected = source;
    if (expected !== lastSourceRef.current) {
      lastSourceRef.current = expected;
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: expected } });
      // A result from a previous body must never look like it describes this one.
      setCheck({ state: 'idle' });
    }
  }, [source, parsed.ok]);

  if (loading) {
    return (
      <div className="space-y-3" data-testid="tsx-tab-skeleton">
        <div className="h-9 w-48 rounded-xl bg-slate-100 animate-pulse" />
        <div
          className="rounded-xl border border-slate-200 bg-slate-50 animate-pulse"
          style={{ height: EDITOR_HEIGHT_PX }}
        />
      </div>
    );
  }

  /**
   * «کامپایل و بررسی» (A3) — runs the SAME server compile the save path runs,
   * with no write. The server's Persian message and line/column are shown BELOW
   * the editor, exactly like the save-path 400.
   */
  const runCheck = async () => {
    setCheck({ state: 'checking' });
    try {
      const res = await validateReactComponentSource(source);
      if (res.empty) {
        setCheck({ state: 'ok', message: 'کد خالی است — بلاک بیاثر ذخیره میشود (اما کامپوننتی رندر نمیکند).' });
        return;
      }
      const js = res.bytes?.js ?? 0;
      const css = res.bytes?.css ?? 0;
      const ifr = res.iframes ?? 0;
      setCheck({
        state: 'ok',
        message:
          `کامپایل موفق بود — ${toPersianDigits(js)} کاراکتر JS، ${toPersianDigits(css)} کاراکتر CSS` +
          (ifr > 0 ? `، ${toPersianDigits(ifr)} iframe مجاز` : '') +
          (res.compilerVersion ? ` (${res.compilerVersion})` : ''),
      });
    } catch (err) {
      const ce = (err as any)?.compileError;
      setCheck({
        state: 'error',
        message: err instanceof Error ? err.message : 'بررسی کد ناموفق بود',
        line: ce && typeof ce.line === 'number' ? ce.line : null,
        column: ce && typeof ce.column === 'number' ? ce.column : null,
      });
    }
  };

  const canSeed = source.trim() === '';

  return (
    <div className="space-y-3" data-testid="react-tsx-editor">
      {/* ─── toolbar ─────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-2 flex-wrap rounded-xl border border-slate-200 bg-white px-3 py-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Zap className="w-4 h-4 text-indigo-500 shrink-0" />
          <span className="text-xs font-medium text-slate-700 truncate">
            ⚛ کامپوننت React (react_component) — کد TSX با export default
            {count > 1 && (
              <span className="text-amber-600 font-normal">
                {' '}— {count} بلاک؛ ویرایش روی اولین اعمال می‌شود
              </span>
            )}
          </span>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11px] text-slate-400 shrink-0">
            کامپایل فقط در سرور، در لحظهٔ ذخیره — پیش‌نمایش زنده ندارد
          </span>
          <button
            type="button"
            data-testid="tsx-check-compile"
            onClick={runCheck}
            disabled={check.state === 'checking'}
            title="همان کامپایل سمت سرور، بدون ذخیره‌کردن"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition-colors disabled:opacity-60"
          >
            {check.state === 'checking'
              ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
              : <Zap className="w-3.5 h-3.5" />}
            کامپایل و بررسی
          </button>
          {!hideJsonHatch && (
          <button
            type="button"
            data-testid="tsx-json-toggle"
            onClick={() => setJsonOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 transition-colors"
          >
            <Code2 className="w-3.5 h-3.5 text-slate-400" />
            JSON {contextLabel}
            {jsonOpen
              ? <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              : <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
          </button>
          )}
        </div>
      </div>

      {/* ─── the editor (LTR + mono inside the RTL admin) ─────────────────── */}
      {!parsed.ok ? (
        <div
          data-testid="tsx-invalid-json"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
        >
          <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          <span>
            JSON محتوای این بخش نامعتبر است و ویرایش TSX موقتاً غیرفعال شد
            {hideJsonHatch ? '.' : `؛ از «JSON ${contextLabel}» برای اصلاح استفاده کنید.`}
          </span>
        </div>
      ) : null}
      <div ref={containerRef} />

      {/* ─── server compile status — BELOW the editor, with line/column (#4) ─ */}
      {compileStatus && compileStatus.state === 'error' && (
        <div
          data-testid="tsx-compile-error"
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2.5 text-xs text-rose-800"
        >
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <div className="min-w-0">
            <p className="font-bold">خطای کامپایل — ذخیره رد شد</p>
            {(compileStatus.line !== null || compileStatus.column !== null) && (
              <p className="font-mono mt-0.5 text-rose-700" dir="ltr">
                خط {compileStatus.line ?? '—'}، ستون {compileStatus.column ?? '—'}
              </p>
            )}
            <p className="mt-0.5 break-words">{compileStatus.message}</p>
          </div>
        </div>
      )}
      {compileStatus && compileStatus.state === 'ok' && (
        <p data-testid="tsx-compile-ok" className="flex items-center gap-1.5 text-xs text-emerald-700">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          کامپایل سمت سرور موفق بود — آخرین ذخیره به دست آمد.
        </p>
      )}

      {/* ─── «کامپایل و بررسی» result — also BELOW the editor (A3) ─────────── */}
      {check.state === 'ok' && (
        <p
          data-testid="tsx-check-ok"
          className="flex items-start gap-1.5 text-xs text-emerald-700"
        >
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{check.message}</span>
        </p>
      )}
      {check.state === 'error' && (
        <div
          data-testid="tsx-check-error"
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2.5 text-xs text-rose-800"
        >
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <div className="min-w-0">
            <p className="font-bold">خطای کامپایل — بررسی سرور (ذخیرهای انجام نشد)</p>
            {(check.line !== null || check.column !== null) && (
              <p className="font-mono mt-0.5 text-rose-700" dir="ltr">
                خط {check.line ?? '—'}، ستون {check.column ?? '—'}
              </p>
            )}
            <p className="mt-0.5 break-words">{check.message}</p>
          </div>
        </div>
      )}
      {/* ─── starter (ENABLED ONLY while the editor is empty — #3) ───────── */}
      {seedTemplates && seedTemplates.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {seedTemplates.map((t, i) => (
            <button
              key={i}
              type="button"
              disabled={!canSeed}
              title={canSeed ? t.hint || t.label : 'قالب فقط در ادیتور خالی درج می‌شود'}
              onClick={() => commitSource(t.source)}
              className={cn(
                'inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border transition-colors',
                canSeed
                  ? t.label.includes('گارانتی')
                    ? 'text-orange-600 hover:bg-orange-50 border-orange-200 bg-white'
                    : 'text-indigo-600 hover:bg-indigo-50 border-indigo-200 bg-white'
                  : 'text-slate-300 border-slate-200 bg-white cursor-not-allowed'
              )}
            >
              <Sparkles className="w-3.5 h-3.5" />
              {t.label}
            </button>
          ))}
        </div>
      ) : (
        <button
          type="button"
          data-testid="tsx-insert-template"
          disabled={!canSeed}
          title={canSeed ? 'درج قالب پایه (AboutSection با useState و آیکون lucide)' : 'قالب فقط در ادیتور خالی درج می‌شود'}
          onClick={() => commitSource(TSX_TEMPLATE)}
          className={cn(
            'inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border transition-colors',
            canSeed
              ? 'text-indigo-600 hover:bg-indigo-50 border-indigo-200 bg-white'
              : 'text-slate-300 border-slate-200 bg-white cursor-not-allowed'
          )}
        >
          <Sparkles className="w-3.5 h-3.5" />
          درج قالب پایه (بخش نمونه با useState و آیکون)
        </button>
      )}
      {!canSeed && (
        <p className="text-[11px] text-slate-400 mt-1">
          برای درج قالب پایه، کد فعلی را خالی کنید
          {hideJsonHatch ? '.' : ` یا بلاک را از «JSON ${contextLabel}» پاک کنید.`}
        </p>
      )}

      {/* ─── JSON escape hatch (broken-JSON recovery + advanced fixes) ───── */}
      {!hideJsonHatch && (
      <div className="rounded-xl border border-slate-200 bg-white" data-testid="tsx-json">
        <button
          type="button"
          data-testid="tsx-json-body-toggle"
          onClick={() => setJsonOpen((v) => !v)}
          className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-right"
        >
          <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
            <Code2 className="w-3.5 h-3.5 text-slate-400" />
            JSON صفحه
            <span className="text-[11px] font-normal text-slate-400">— نگاشت داده و رفع اشکال</span>
          </span>
          {jsonOpen
            ? <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            : <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
        </button>
        {jsonOpen && (
          <div className="px-3 pb-3">
            <textarea
              data-testid="tsx-json-textarea"
              value={blocksText}
              onChange={(e) => onChange(e.target.value)}
              dir="ltr"
              spellCheck={false}
              rows={10}
              className="w-full px-3.5 py-3 text-xs font-mono leading-relaxed border rounded-xl bg-slate-50 text-slate-800 focus:outline-none focus:ring-2 transition-all border-slate-200 focus:border-indigo-400 focus:ring-indigo-500/20"
            />
            <p className="text-[11px] text-slate-400 mt-1.5">
              برای ساختن اولین بلاک react_component در برگه‌ای که این بلاک را ندارد،
              از JSON یک عضو به این شکل اضافه کنید:
              {'{"id":"r1","type":"react_component","data":{"source":""}}'} — پس از ذخیره،
              ادیتور TSX این‌جا ظاهر می‌شود.
            </p>
          </div>
        )}
      </div>
      )}

      {/* ─── scope hint — aligned with the compiler's REAL messages (A5) ──── */}
      <p className="text-[11px] text-slate-400 leading-relaxed">
        Scope تزریق‌شده: React، useState، useEffect، useMemo، useRef، useCallback،
        Link (next/link)، Image (next/image)، clsx.
        import فقط از react / next/link / next/image / clsx / lucide-react — بقیهٔ
        پکیج‌ها رد می‌شوند. import نسبی (مثل ../translations) پشتیبانی نمی‌شود؛
        مقادیر مشترک را داخل خود بلاک تعریف کنید.
        iframe فقط از aparat.com / youtube.com (و www) مجاز است؛ sandbox،
        referrerpolicy و loading هنگام کامپایل اجباراً تزریق می‌شوند.
        کلاس‌های داینامیک را با «// tw-safelist: ...» در کامنت ثبت کنید.
      </p>
    </div>
  );
}
