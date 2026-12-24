import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle, ChevronDown, ChevronUp, Code2, Eye, EyeOff, FileJson2, Sparkles,
} from 'lucide-react';
import { EditorView, keymap, lineNumbers, drawSelection, dropCursor, highlightActiveLine, highlightActiveLineGutter } from '@codemirror/view';
import { EditorState, Compartment } from '@codemirror/state';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { syntaxHighlighting, defaultHighlightStyle, bracketMatching, indentOnInput } from '@codemirror/language';
import { html as htmlLang } from '@codemirror/lang-html';
import { parseBlocksText, stringifyBlocks } from './blocks-utils';
import type { AdminPageBlock } from '@/types/pages';
import { toPersianDigits } from '@/lib/format';
import { cn } from '@/lib/utils';
import { getStorefrontUrl } from '@/lib/storefront';

/**
 * Gate 2C-1 — the «کد» tab: a real code editor (CodeMirror 6) for the page's
 * single `custom_html` block.
 *
 * Contract with the rest of the CMS (unchanged): `blocksText` (the pretty JSON
 * string) stays the single source of truth. This component reads the raw HTML
 * out of the first `custom_html` block and writes it back through the same
 * `onChange(blocksText)` path the graphical builder uses — so save / autosave /
 * publish / backend validation are untouched.
 *
 * Security of the authored HTML (non-negotiable):
 *   - it is NEVER inserted into the admin DOM (no dangerouslySetInnerHTML here);
 *   - the preview renders it ONLY inside an <iframe srcDoc> whose sandbox has
 *     NO allow-* tokens (`sandbox=""`): opaque origin → the content cannot read
 *     the admin's cookies, storage or Medusa session, cannot reach parent
 *     DOM/JS, and (with no allow-scripts) cannot even run scripts in preview;
 *   - referrerPolicy="no-referrer".
 *
 * Editor ergonomics: LTR text direction + monospace font inside the editor,
 * even though the admin shell is RTL (handled by the CodeMirror theme below).
 */

interface CodeFirstEditorProps {
  blocksText: string;
  /** Propagate the new blocks JSON upward (marks the form dirty). */
  onChange: (next: string) => void;
  /** True while the page is still loading (skeleton instead of an empty editor). */
  loading?: boolean;
}

const MIN_HEIGHT = 80;
const MAX_HEIGHT = 1200;
const EDITOR_HEIGHT_PX = 520;

/**
 * Monospace stack for the editor. Declared once and applied to EVERY element
 * inside the editor (see the theme below) — the admin's global reset in
 * index.css sets `*, *::before, *::after { font-family: Vazirmatn }`, and a
 * `*` rule sets the property DIRECTLY on each element, so inheritance from
 * `.cm-editor` is never enough: the content, lines, tokens and gutter numbers
 * each need their own declaration or they render in the Persian UI font.
 */
const MONO_FONT =
  "'JetBrains Mono', 'Fira Code', ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace";

/** Viewer chrome + LTR/mono theme for the editor (light, matches the admin). */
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
    // The direct-on-element declarations that beat the admin's `*` reset.
    '.cm-content': { fontFamily: MONO_FONT, caretColor: '#4f46e5', padding: '12px 0' },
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
    '.cm-searchMatch': { backgroundColor: '#fde68a' },
  },
  { dark: false }
);

const readOnlyCompartment = new Compartment();

/**
 * Full-document starter template. The storefront renders the authored string
 * via <iframe srcDoc>, which does NOT inherit the storefront's fonts — so the
 * template self-loads Vazirmatn from the storefront's public woff2 files using
 * an ABSOLUTE URL (relative URLs inside srcdoc resolve against the embedding
 * page's base URL, which would break the admin preview).
 */
function starterTemplate(fontBase: string): string {
  return [
    '<!DOCTYPE html>',
    '<html dir="rtl" lang="fa">',
    '<head>',
    '<meta charset="utf-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1" />',
    '<title>برگه سفارشی</title>',
    '<style>',
    '  @font-face {',
    `    font-family: "Vazirmatn";`,
    `    src: url("${fontBase}/fonts/vazirmatn/Vazirmatn-Regular.woff2") format("woff2");`,
    '    font-weight: 400;',
    '  }',
    '  @font-face {',
    `    font-family: "Vazirmatn";`,
    `    src: url("${fontBase}/fonts/vazirmatn/Vazirmatn-Bold.woff2") format("woff2");`,
    '    font-weight: 700;',
    '  }',
    '  @font-face {',
    `    font-family: "Vazirmatn";`,
    `    src: url("${fontBase}/fonts/vazirmatn/Vazirmatn-Black.woff2") format("woff2");`,
    '    font-weight: 900;',
    '  }',
    '',
    '  * { margin: 0; padding: 0; box-sizing: border-box; }',
    '  body {',
    '    font-family: "Vazirmatn", Tahoma, sans-serif;',
    '    background: #f8f5ef;',
    '    color: #1e293b;',
    '    line-height: 1.9;',
    '  }',
    '  .page { max-width: 960px; margin: 0 auto; padding: 24px 16px; }',
    '  .hero {',
    '    border-radius: 24px;',
    '    padding: 40px 32px;',
    '    text-align: center;',
    '    background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 55%, #db2777 100%);',
    '    color: #fff;',
    '    box-shadow: 0 20px 40px -20px rgba(79, 70, 229, 0.6);',
    '  }',
    '  .hero h1 { font-size: 34px; font-weight: 900; margin: 12px 0 8px; }',
    '  .hero p { font-size: 16px; color: rgba(255,255,255,0.9); }',
    '  .hero .badge {',
    '    display: inline-block;',
    '    background: rgba(255,255,255,0.18);',
    '    border: 1px solid rgba(255,255,255,0.35);',
    '    padding: 4px 14px;',
    '    border-radius: 999px;',
    '    font-size: 13px;',
    '  }',
    '  .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; margin-top: 28px; }',
    '  .card {',
    '    background: #fff;',
    '    border: 1px solid #e7e2d8;',
    '    border-radius: 18px;',
    '    padding: 22px 18px;',
    '    text-align: center;',
    '    transition: transform 0.2s ease, box-shadow 0.2s ease;',
    '  }',
    '  .card:hover { transform: translateY(-4px); box-shadow: 0 14px 30px -18px rgba(30, 41, 59, 0.35); }',
    '  .card .icon { font-size: 34px; }',
    '  .card h3 { font-size: 16px; font-weight: 700; margin: 8px 0 4px; }',
    '  .card p { font-size: 13px; color: #64748b; }',
    '</style>',
    '</head>',
    '<body>',
    '  <div class="page">',
    '    <section class="hero">',
    '      <span class="badge">✨ به آتیکو مارکت خوش آمدید</span>',
    '      <h1>عنوان برگه را اینجا بنویسید</h1>',
    '      <p>یک پاراگراف کوتاه درباره‌ی این بخش…</p>',
    '    </section>',
    '    <section class="cards">',
    '      <div class="card"><div class="icon">🚚</div><h3>ارسال سریع</h3><p>توضیح کوتاه</p></div>',
    '      <div class="card"><div class="icon">🛡️</div><h3>ضمانت اصالت</h3><p>توضیح کوتاه</p></div>',
    '      <div class="card"><div class="icon">💎</div><h3>کیفیت بالا</h3><p>توضیح کوتاه</p></div>',
    '    </section>',
    '  </div>',
    '</body>',
    '</html>',
  ].join('\n');
}

function clampHeight(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return 320;
  return Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, Math.round(n)));
}

/** True when the html looks like it carries <script> or inline event handlers. */
function scriptRisk(html: string): boolean {
  return /<script\b/i.test(html) || /\son[a-z]+\s*=/i.test(html);
}

/** Insert/update the first `custom_html` block with a new html string. */
function upsertHtml(blocks: AdminPageBlock[], nextHtml: string): AdminPageBlock[] {
  const idx = blocks.findIndex((b) => b.type === 'custom_html');
  if (idx === -1) {
    return [
      ...blocks,
      {
        id: `b${Date.now()}`,
        type: 'custom_html',
        data: { html: nextHtml, height: 320, title: '' },
      } as unknown as AdminPageBlock,
    ];
  }
  return blocks.map((b, i) =>
    i === idx
      ? ({ ...b, data: { ...(b.data ?? {}), html: nextHtml } } as AdminPageBlock)
      : b
  );
}

/** Insert/update the first `custom_html` block with a meta patch (creates it if missing). */
function upsertMeta(
  blocks: AdminPageBlock[],
  currentHtml: string,
  patch: Record<string, unknown>
): AdminPageBlock[] {
  const idx = blocks.findIndex((b) => b.type === 'custom_html');
  if (idx === -1) {
    return [
      ...blocks,
      {
        id: `b${Date.now()}`,
        type: 'custom_html',
        data: { html: currentHtml, height: 320, title: '', ...patch },
      } as unknown as AdminPageBlock,
    ];
  }
  return blocks.map((b, i) =>
    i === idx
      ? ({ ...b, data: { ...(b.data ?? {}), ...patch } } as AdminPageBlock)
      : b
  );
}

export function CodeFirstEditor({ blocksText, onChange, loading }: CodeFirstEditorProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  const commitRef = useRef<(text: string) => void>(() => {});
  const lastHtmlRef = useRef<string | null>(null);
  // Synchronous mirror of the blocks JSON. CodeMirror can emit several
  // transactions before React re-renders with the parent's new blocksText, so
  // commits apply to THIS mirror (updated on every commit) instead of the
  // possibly-stale `blocksText` prop — otherwise two keystrokes fired before a
  // re-render would each see "no custom_html yet" and create TWO blocks.
  const jsonMirrorRef = useRef<string>(blocksText);

  const [previewOn, setPreviewOn] = useState(false);
  const [jsonOpen, setJsonOpen] = useState(false);

  // Keep every code path reading the freshest props.
  jsonMirrorRef.current = blocksText;
  useEffect(() => { onChangeRef.current = onChange; });

  const parsed = useMemo(() => {
    try {
      return { ok: true as const, blocks: parseBlocksText(blocksText) };
    } catch {
      return { ok: false as const, blocks: [] as AdminPageBlock[] };
    }
  }, [blocksText]);

  const customIndex = parsed.ok
    ? parsed.blocks.findIndex((b) => b.type === 'custom_html')
    : -1;
  const customBlock = customIndex >= 0 ? parsed.blocks[customIndex] : null;
  const html = customBlock && typeof customBlock.data.html === 'string' ? customBlock.data.html : '';
  const customCount = parsed.ok
    ? parsed.blocks.filter((b) => b.type === 'custom_html').length
    : 0;

  /**
   * Commit a new html string into the blocks JSON (creating the custom_html
   * block on first edit). Guarded: while the JSON is invalid we never touch it
   * (the editor goes read-only instead), so in-progress edits are never lost.
   * Updates `jsonMirrorRef` synchronously so rapid keystrokes stack correctly.
   */
  useEffect(() => {
    commitRef.current = (text: string) => {
      let blocks: AdminPageBlock[] | null = null;
      try {
        blocks = parseBlocksText(jsonMirrorRef.current);
      } catch {
        return;
      }
      const next = stringifyBlocks(upsertHtml(blocks, text));
      jsonMirrorRef.current = next;
      onChangeRef.current(next);
      lastHtmlRef.current = text;
    };
  });

  /** Commit a height/title patch; creating the block on first interaction. */
  const commitMeta = (patch: Record<string, unknown>) => {
    let blocks: AdminPageBlock[] | null = null;
    try {
      blocks = parseBlocksText(jsonMirrorRef.current);
    } catch {
      return;
    }
    const next = stringifyBlocks(upsertMeta(blocks, lastHtmlRef.current ?? html, patch));
    jsonMirrorRef.current = next;
    onChangeRef.current(next);
  };

  // Mount CodeMirror once (first-render `html` = the page's current content).
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    lastHtmlRef.current = html;
    const view = new EditorView({
      parent: container,
      state: EditorState.create({
        doc: html,
        extensions: [
          lineNumbers(),
          history(),
          drawSelection(),
          dropCursor(),
          indentOnInput(),
          bracketMatching(),
          highlightActiveLine(),
          highlightActiveLineGutter(),
          htmlLang({ autoCloseTags: false }),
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
  // graphical tab edits) and toggle read-only when the JSON is broken.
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
    const expected = html;
    if (expected !== lastHtmlRef.current) {
      lastHtmlRef.current = expected;
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: expected } });
    }
  }, [html, parsed.ok]);

  if (loading) {
    return (
      <div className="space-y-3" data-testid="code-tab-skeleton">
        <div className="h-9 w-48 rounded-xl bg-slate-100 animate-pulse" />
        <div
          className="rounded-xl border border-slate-200 bg-slate-50 animate-pulse"
          style={{ height: EDITOR_HEIGHT_PX }}
        />
      </div>
    );
  }

  const risk = scriptRisk(html);

  return (
    <div className="space-y-3" data-testid="code-first-editor">
      {/* ─── toolbar ─────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-2 flex-wrap rounded-xl border border-slate-200 bg-white px-3 py-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Code2 className="w-4 h-4 text-indigo-500 shrink-0" />
          <span className="text-xs font-medium text-slate-600 truncate">
            HTML سفارشی (custom_html)
            {customCount === 0 && (
              <span className="text-slate-400 font-normal">
                {' '}— با اولین تایپ، بلاک ساخته می‌شود
              </span>
            )}
            {customCount > 1 && (
              <span className="text-amber-600 font-normal">
                {' '}— {toPersianDigits(customCount)} بلاک؛ ویرایش روی اولین اعمال می‌شود
              </span>
            )}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 text-xs text-slate-600">
            <label htmlFor="code-html-height" className="text-slate-500">ارتفاع:</label>
            <input
              id="code-html-height"
              data-testid="code-html-height"
              type="number"
              dir="ltr"
              min={MIN_HEIGHT}
              max={MAX_HEIGHT}
              disabled={!parsed.ok}
              value={String(clampHeight(customBlock?.data.height ?? 320))}
              onChange={(e) => commitMeta({ height: Number(e.target.value) })}
              className="w-20 px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 text-left font-mono disabled:opacity-50"
            />
          </div>
          <label className="flex items-center gap-1.5 text-xs text-slate-600">
            <span className="text-slate-500">عنوان:</span>
            <input
              data-testid="code-html-title"
              value={customBlock && typeof customBlock.data.title === 'string' ? customBlock.data.title : ''}
              disabled={!parsed.ok}
              onChange={(e) => commitMeta({ title: e.target.value })}
              placeholder="دسترس‌پذیری iframe"
              className="w-36 px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 disabled:opacity-50"
            />
          </label>
          <button
            type="button"
            data-testid="code-tab-preview-toggle"
            aria-pressed={previewOn}
            onClick={() => setPreviewOn((v) => !v)}
            className={cn(
              'inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors',
              previewOn
                ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            )}
          >
            {previewOn ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            پیش‌نمایش
          </button>
        </div>
      </div>

      {/* ─── lint warning (non-blocking) ─────────────────────────────────── */}
      {risk && (
        <div
          data-testid="code-script-warning"
          className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800"
        >
          <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          <span>
            این کد شامل <code className="font-mono">&lt;script&gt;</code> یا رویداد inline
            است. در پیش‌نمایش (سندباکس بدون allow-scripts) اجرا نمی‌شود و در سایت هم
            ایزوله می‌ماند. این فقط یک یادآوری است — ذخیره متوقف نمی‌شود.
          </span>
        </div>
      )}

      {/* ─── the editor (LTR + monospace inside an RTL admin) ────────────── */}
      {!parsed.ok ? (
        <div
          data-testid="code-invalid-json"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
        >
          <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          <span>
            JSON محتوای برگه نامعتبر است و ویرایش کد موقتاً غیرفعال شد تا خراب نشود.
            از «JSON» پایین صفحه برای اصلاح آن استفاده کنید.
          </span>
        </div>
      ) : null}
      <div
        dir="ltr"
        className="overflow-hidden rounded-xl border border-slate-200 bg-[#fbfbfd]"
        data-testid="code-editor"
      >
        <div ref={containerRef} />
      </div>

  {/* ─── preview (sandbox with NO allow-* tokens) ────────────────────── */}
      {previewOn && (
        <div data-testid="code-preview" className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-slate-500">
              پیش‌نمایش سندباکس — دقیقاً همان رشته‌ای که در سایت داخل iframe رندر می‌شود.
            </p>
            <span className="text-[11px] text-slate-400 shrink-0">
              سقف فعلی سایت: {toPersianDigits(20000)} کاراکتر و ارتفاع {toPersianDigits(MIN_HEIGHT)}–{toPersianDigits(MAX_HEIGHT)} پیکسل
            </span>
          </div>
          <iframe
            data-testid="code-preview-frame"
            title="پیش‌نمایش برگه (سندباکس)"
            srcDoc={html}
            sandbox=""
            referrerPolicy="no-referrer"
            loading="lazy"
            className="w-full rounded-xl border border-slate-200 bg-white"
            style={{ height: Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, clampHeight(customBlock?.data.height ?? 320))) }}
          />
        </div>
      )}

      {/* ─── JSON escape hatch (broken-JSON recovery + advanced fixes) ───── */}
      <div className="rounded-xl border border-slate-200 bg-white" data-testid="code-json">
        <button
          type="button"
          data-testid="code-json-toggle"
          onClick={() => setJsonOpen((v) => !v)}
          className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-right"
        >
          <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
            <FileJson2 className="w-3.5 h-3.5 text-slate-400" />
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
              data-testid="code-json-textarea"
              value={blocksText}
              onChange={(e) => onChange(e.target.value)}
              dir="ltr"
              spellCheck={false}
              rows={10}
              className="w-full px-3.5 py-3 text-xs font-mono leading-relaxed border rounded-xl bg-slate-50 text-slate-800 focus:outline-none focus:ring-2 transition-all border-slate-200 focus:border-indigo-400 focus:ring-indigo-500/20"
            />
            <p className="text-[11px] text-slate-400 mt-1.5">
              این متن همان JSON ذخیره‌شده است؛ ویرایش مستقیم آن بلافاصله در کد بالا
              بازتاب می‌یابد. برای دادهٔ بلاک‌های «بلوک‌های گرافیکی» هم قابل استفاده است.
            </p>
          </div>
        )}
      </div>

      {/* ─── starter template for a brand-new page ───────────────────────── */}
      {customCount === 0 && parsed.ok && (
        <button
          type="button"
          data-testid="code-insert-template"
          onClick={() => commitRef.current(starterTemplate(getStorefrontUrl()))}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-indigo-600 hover:bg-indigo-50 rounded-xl border border-indigo-200 bg-white transition-colors"
        >
          <Sparkles className="w-3.5 h-3.5" />
          درج قالب پایه (سند کامل + فونت وزیرمتن)
        </button>
      )}
    </div>
  );
}