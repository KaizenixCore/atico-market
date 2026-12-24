import path from "node:path"
import fs from "node:fs"
import esbuild from "esbuild"
import postcss from "postcss"
import tailwindcss from "tailwindcss"
import {
  REACT_COMPONENT_IMPORT_ALLOWLIST,
  REACT_COMPONENT_SCOPE_BACKED_IMPORTS,
  REACT_COMPONENT_BUNDLE_EXTERNALS,
  REACT_COMPONENT_IFRAME_ALLOWED_HOSTS,
  REACT_COMPONENT_IFRAME_FORCED_ATTRS,
} from "@atico/content-core"

/**
 * Gate 3A / G2 — server-side compiler for the `react_component` block.
 *
 * Runs ONCE per save, on the BACKEND (never in the visitor's browser):
 *   1. validates every `import` line against REACT_COMPONENT_IMPORT_ALLOWLIST
 *      (relative imports rejected with a dedicated Persian message), then erases
 *      only the SCOPE-BACKED ones (react / next-link / next-image / clsx) — the
 *      runtime scope injects those as bare identifiers;
 *   2. requires an `export default …` contract and validates it;
 *   3. BUNDLES the TSX with esbuild → CJS whose `module.exports.default` IS the
 *      component (the storefront's `new Function(...)` shim reads exactly this).
 *      Allow-listed code imports (`lucide-react`) are resolved and tree-shaken
 *      here, at save time; React stays EXTERNAL so the bundle can never carry a
 *      second React copy (its `require("react")` is served by the renderer shim);
 *   4. compiles Tailwind utilities for the SOURCE against the STOREFRONT's own
 *      tailwind.config.js, so the block's classes are pixel-identical to the rest
 *      of the site (same theme tokens, same breakpoints, same plugins).
 *
 * Field ownership (non-negotiable): `compiled_js`, `compiled_css`,
 * `compiled_at`, `compile_error`, `compiler_version` are ALWAYS overwritten here
 * — whatever the client sends in those fields is discarded on the write path.
 * If the compile fails, the caller rejects the whole save with a 400 and the
 * broken code never reaches the DB.
 *
 * Output contract (see ReactComponentBlock in the storefront):
 *   new Function('React', …scope…, 'var module={exports:{}},exports=module.exports;'
 *                + compiled_js + ';return module.exports&&(module.exports.default||module.exports);')
 *     → the block's component (a function) or undefined → error box on render.
 */

const COMPILER_VERSION = "esbuild@0.21.5|tw@3.4.19"

/** Hard cap for the generated CSS so a pathological source cannot bloat the row. */
const MAX_COMPILED_CSS = 300_000

export class ReactBlockCompileError extends Error {
  readonly line: number | null
  readonly column: number | null

  constructor(message: string, line: number | null = null, column: number | null = null) {
    super(message)
    this.line = line
    this.column = column
  }
}

// ─── tailwind.config.js resolution (never keyed to process.cwd) ──────────────
// PM2 and `medusa build` move cwd around, so we resolve relative to THIS file
// (`__dirname`) and walk up to the monorepo root. `STOREFRONT_TAILWIND_CONFIG`
// overrides everything when set.
function resolveStorefrontTailwindConfig(): string {
  const fromEnv = process.env.STOREFRONT_TAILWIND_CONFIG
  if (fromEnv && fromEnv.trim()) return path.resolve(fromEnv)

  let dir = __dirname
  for (let i = 0; i < 10 && dir !== path.dirname(dir); i++) {
    const probe = path.join(dir, "apps", "storefront", "tailwind.config.js")
    if (fs.existsSync(probe)) return probe
    dir = path.dirname(dir)
  }
  throw new ReactBlockCompileError(
    "کانفیگ تیل‌ویند استورفرانت پیدا نشد؛ مسیر «apps/storefront/tailwind.config.js» نسبت به ریشهٔ مونوریپو در دسترس نیست. متغیر محیطی STOREFRONT_TAILWIND_CONFIG را با مسیر کامل ست کنید."
  )
}

let tailwindConfigCache: unknown | null = null

function loadTailwindConfig(): unknown {
  if (tailwindConfigCache === null) {
    tailwindConfigCache = require(resolveStorefrontTailwindConfig())
  }
  return tailwindConfigCache
}

/**
 * Boot-time readiness check — fail-fast with a LOUD Persian log (called once
 * from src/api/middlewares.ts at server start). Deliberately NON-throwing: this
 * process also serves /store and every other admin surface, so a missing config
 * must not take the whole backend down; saves stay fail-closed (400) meanwhile.
 */
export function assertReactBlockCompilerReady(): boolean {
  try {
    const resolved = resolveStorefrontTailwindConfig()
    const cfg = loadTailwindConfig()
    if (!cfg || typeof cfg !== "object") {
      throw new Error("محتوای کانفیگ تیل‌ویند معتبر نیست (Object نبود).")
    }
    console.log(`[react-block] کامپایلر بلاک React آماده است — کانفیگ تیل‌ویند: ${resolved}`)
    return true
  } catch (err) {
    console.error(
      [
        "\n[react-block] خطای پیکربندی کامپایلر بلاک React —",
        "ذخیرهٔ بلاک‌های react_component تا رفع این مشکل با 400 رد می‌شود.",
        `جزئیات: ${err instanceof Error ? err.message : String(err)}`,
        "راه‌حل: مطمئن شوید apps/storefront/tailwind.config.js وجود دارد،",
        "یا متغیر محیطی STOREFRONT_TAILWIND_CONFIG را با مسیر کامل ست کنید.\n",
      ].join("\n  ")
    )
    return false
  }
}

// ─── import validation + selective stripping (line-preserving!) ──────────────
// Scope-backed imports are BLANKED in place (space-padded, newlines kept) so
// esbuild's reported line/column still match what the admin sees in the editor.
// Bundled imports (lucide-react) are LEFT IN PLACE — esbuild needs them to
// tree-shake the referenced icons into `compiled_js`.
const IMPORT_FROM_RE = /^[ \t]*import[\s\S]*?from[ \t]+['"]([^'"]+)['"][ \t]*;?[ \t]*$/gm
const IMPORT_SIDE_EFFECT_RE = /^[ \t]*import[ \t]+['"]([^'"]+)['"][ \t]*;?[ \t]*$/gm

function stripImportsAndCheckAllowlist(source: string): string {
  if (!/\bexport\s+default\b/.test(source)) {
    throw new ReactBlockCompileError(
      "قرارداد کامپوننت رعایت نشده است: کد باید شامل «export default function X(props) { … }» باشد — مقدار پیش‌فرض، کامپوننت بلاک می‌شود."
    )
  }

  const allowed = new Set<string>(REACT_COMPONENT_IMPORT_ALLOWLIST)
  const scopeBacked = new Set<string>(REACT_COMPONENT_SCOPE_BACKED_IMPORTS)
  const offending: string[] = []
  const relative: string[] = []

  const check = (specifier: string) => {
    if (/^\.{1,2}\//.test(specifier)) relative.push(specifier)
    else if (!allowed.has(specifier)) offending.push(specifier)
  }
  const blank = (match: string) => match.replace(/[^\n]/g, " ")
  const handle = (match: string, specifier: string) => {
    check(specifier)
    // Erase scope-backed imports only; bundled ones must survive for esbuild.
    return scopeBacked.has(specifier) ? blank(match) : match
  }

  let stripped = source.replace(IMPORT_FROM_RE, handle)
  stripped = stripped.replace(IMPORT_SIDE_EFFECT_RE, handle)

  if (relative.length > 0) {
    const list = Array.from(new Set(relative)).join("، ")
    throw new ReactBlockCompileError(
      `import نسبی «${list}» پشتیبانی نمی‌شود: کد بلاک جدا از پروژه کامپایل می‌شود و هیچ فایلی از سورس استورفرانت در دسترس نیست. ` +
        `مقدارهای مشترک را مستقیم داخل خود بلاک تعریف کنید. پکیج‌های مجاز: ${REACT_COMPONENT_IMPORT_ALLOWLIST.join("، ")}`
    )
  }
  if (offending.length > 0) {
    const list = Array.from(new Set(offending)).join("، ")
    throw new ReactBlockCompileError(
      `import «${list}» مجاز نیست. پیش‌فرض‌ها تزریق می‌شوند؛ فقط این‌ها مجازند: ${REACT_COMPONENT_IMPORT_ALLOWLIST.join("، ")}`
    )
  }
  return stripped
}

// ─── iframe policy (G6 / B1) ────────────────────────────────────────────────
// Every authored <iframe> must have a STATIC src whose host is in
// REACT_COMPONENT_IFRAME_ALLOWED_HOSTS; the forced attributes (sandbox /
// referrerpolicy / loading) are injected when missing. Injection is INLINE — no
// newline is added — so esbuild's line numbers keep matching the editor.
const IFRAME_OPEN_RE = /<iframe\b/gi

/** Finds the end index (exclusive) of the tag starting at `start`, quote-aware. */
function findTagEnd(source: string, start: number): number {
  let quote: string | null = null
  for (let i = start; i < source.length; i++) {
    const ch = source[i]
    if (quote) {
      if (ch === quote) quote = null
    } else if (ch === '"' || ch === "'") {
      quote = ch
    } else if (ch === ">") {
      return i + 1
    }
  }
  return -1
}

function enforceIframePolicy(source: string): string {
  const allowed = new Set<string>(REACT_COMPONENT_IFRAME_ALLOWED_HOSTS)
  let out = source
  let searchFrom = 0

  for (;;) {
    IFRAME_OPEN_RE.lastIndex = searchFrom
    const match = IFRAME_OPEN_RE.exec(out)
    if (!match) break

    const tagStart = match.index
    const tagEnd = findTagEnd(out, tagStart)
    if (tagEnd < 0) {
      throw new ReactBlockCompileError(
        "تگ <iframe> بسته نشده است؛ صفت‌ها را بررسی کنید (نشانهٔ «>» پیدا نشد)."
      )
    }
    const tag = out.slice(tagStart, tagEnd)

    // A static src is REQUIRED: only then can the host be verified.
    const srcMatch = /\bsrc\s*=\s*("([^"]*)"|'([^']*)')/i.exec(tag)
    if (!srcMatch) {
      throw new ReactBlockCompileError(
        `هر <iframe> باید یک آدرس ثابت داشته باشد: src="https://…". دامنه‌های مجاز: ${REACT_COMPONENT_IFRAME_ALLOWED_HOSTS.join("، ")}. ` +
          `src داینامیک ({…}) یا بدون src پذیرفته نمی‌شود.`
      )
    }
    const src = srcMatch[2] ?? srcMatch[3] ?? ""
    let host = ""
    let protocol = ""
    try {
      const url = new URL(src)
      host = url.hostname.toLowerCase()
      protocol = url.protocol
    } catch {
      throw new ReactBlockCompileError(
        `آدرس iframe نامعتبر است: «${src}». باید یک URL کامل با https باشد. دامنه‌های مجاز: ${REACT_COMPONENT_IFRAME_ALLOWED_HOSTS.join("، ")}.`
      )
    }
    if (protocol !== "https:" && protocol !== "http:") {
      throw new ReactBlockCompileError(
        `پروتکل iframe باید http یا https باشد (فعلی: ${protocol}). دامنه‌های مجاز: ${REACT_COMPONENT_IFRAME_ALLOWED_HOSTS.join("، ")}.`
      )
    }
    if (!allowed.has(host)) {
      throw new ReactBlockCompileError(
        `دامنهٔ iframe «${host}» مجاز نیست. فقط این دامنه‌ها اجازه دارند: ${REACT_COMPONENT_IFRAME_ALLOWED_HOSTS.join("، ")}.`
      )
    }

    // Inject the forced attributes that are missing (existing ones win).
    const missing = REACT_COMPONENT_IFRAME_FORCED_ATTRS.filter(
      ([name]) => !new RegExp(`\\b${name}\\b\\s*=`, "i").test(tag)
    )
    if (missing.length > 0) {
      const injected = missing.map(([n, v]) => ` ${n}="${v}"`).join("")
      const closing = tag.endsWith("/>") ? tag.length - 2 : tag.length - 1
      const nextTag = tag.slice(0, closing) + injected + tag.slice(closing)
      out = out.slice(0, tagStart) + nextTag + out.slice(tagEnd)
      searchFrom = tagStart + nextTag.length
    } else {
      searchFrom = tagEnd
    }
  }
  return out
}

// ─── esbuild BUNDLE → CJS (module.exports.default = component) ───────────────
// Bundle (not transform) so allow-listed BUNDLED imports — currently
// `lucide-react` — are resolved and tree-shaken at SAVE time: only the icons the
// code actually references are inlined. Everything in
// REACT_COMPONENT_BUNDLE_EXTERNALS stays external, so the bundled dependency
// calls `require("react")` and the storefront's require-shim hands back the
// SITE'S OWN React instance — never a second copy.
const MAX_COMPILED_JS = 500_000

/** Directory resolution for bundled packages: the storefront's own node_modules. */
function resolveBaseDir(): string {
  return path.dirname(resolveStorefrontTailwindConfig())
}

function compileJs(source: string): string {
  const baseDir = resolveBaseDir()
  let result: esbuild.BuildResult
  try {
    result = esbuild.buildSync({
      stdin: {
        contents: source,
        loader: "tsx",
        resolveDir: baseDir,
        sourcefile: "block.tsx",
      },
      bundle: true,
      external: [...REACT_COMPONENT_BUNDLE_EXTERNALS],
      jsx: "transform",
      jsxFactory: "React.createElement",
      jsxFragment: "React.Fragment",
      target: "es2020",
      format: "cjs",
      platform: "browser",
      write: false,
      logLevel: "silent",
      // Never keyed to process.cwd (PM2/medusa build move it around).
      absWorkingDir: baseDir,
    })
  } catch (rawErr) {
    // esbuild 0.21.5 THROWS a BuildFailure on error — never returns errors.
    const err = rawErr as {
      errors?: Array<{
        text?: string
        location?: { line?: number; column?: number; lineText?: string }
      }>
    }
    const first = err.errors?.[0]
    const loc = first?.location
    const line = typeof loc?.line === "number" ? loc.line : null
    const column = typeof loc?.column === "number" ? loc.column + 1 : null
    const text = loc?.lineText?.trim?.() ? ` — «${loc.lineText.trim()}»` : ""

    // Unresolvable allow-listed package → say it in Persian instead of raw esbuild.
    const unresolved = /Could not resolve "([^"]+)"/.exec(String(first?.text ?? ""))
    if (unresolved) {
      throw new ReactBlockCompileError(
        `پکیج «${unresolved[1]}» روی سرور پیدا نشد. importهای مجاز: ${REACT_COMPONENT_IMPORT_ALLOWLIST.join("، ")} — ` +
          `اگر پکیج مجاز است، نصب بودن آن در استورفرانت را بررسی کنید.`
      )
    }

    throw new ReactBlockCompileError(
      `خطای کامپایل در خط ${line ?? "?"}، ستون ${column ?? "?"}: ${String(first?.text ?? "سینتکس نامعتبر")}${text}`,
      line ?? null,
      column ?? null
    )
  }

  const code = result.outputFiles?.[0]?.text ?? ""
  if (code.length > MAX_COMPILED_JS) {
    throw new ReactBlockCompileError(
      `کد کامپایل‌شده از سقف مجاز (${MAX_COMPILED_JS} کاراکتر) بزرگ‌تر است؛ تعداد/حجم importهای bundleشده را کم کنید.`
    )
  }
  return code
}

// ─── Tailwind utilities against the STOREFRONT'S OWN config ──────────────────
// `@tailwind utilities` ONLY (no preflight/base/components — those already ship
// with the site's own stylesheet; duplicating resets here would break the page).
async function compileCss(source: string): Promise<string> {
  const base = loadTailwindConfig()
  const config = {
    ...((base as Record<string, unknown>) || {}),
    content: [{ raw: source, extension: "tsx" }],
  }
  const result = await postcss([tailwindcss(config)]).process("@tailwind utilities;", {
    from: undefined,
  })
  const css = (result.css || "").trim()
  if (css.length > MAX_COMPILED_CSS) {
    throw new ReactBlockCompileError(
      `CSS تولیدشده برای این بلاک از سقف مجاز (${MAX_COMPILED_CSS} کاراکتر) بزرگ‌تر است؛ تعداد کلاس‌های یکتا را کم کنید.`
    )
  }
  return css
}

/**
 * Public entrypoint — compiles every `react_component` block found in the body.
 * No react_component block present → returns the input untouched (zero cost for
 * every other page). On ANY compile error it THROWS ReactBlockCompileError; the
 * route caller converts it to a 400 so the bad body never reaches the DB.
 */
export async function compileReactComponentBlocks(
  blocks: Array<Record<string, unknown>>
): Promise<Array<Record<string, unknown>>> {
  if (!Array.isArray(blocks) || blocks.length === 0) return blocks
  const hasReactBlock = blocks.some((b) => b && (b as any).type === "react_component")
  if (!hasReactBlock) return blocks

  const out: Array<Record<string, unknown>> = []
  for (const raw of blocks) {
    if (!raw || typeof raw !== "object" || (raw as any).type !== "react_component") {
      out.push(raw)
      continue
    }

    const block = { ...raw }
    const data = {
      ...(block.data && typeof block.data === "object" && !Array.isArray(block.data)
        ? (block.data as Record<string, unknown>)
        : {}),
    }
    const stamp = () => ({
      compiled_at: new Date().toISOString(),
      compiler_version: COMPILER_VERSION,
    })
    const source = typeof data.source === "string" ? data.source : ""

    if (!source.trim()) {
      // Structurally valid "empty" block — nothing to compile, never an error.
      data.source = ""
      data.compiled_js = ""
      data.compiled_css = ""
      data.compile_error = null
      Object.assign(data, stamp())
      block.data = data
      out.push(block)
      continue
    }

    try {
      // Order matters: imports first (allowlist errors are the clearest), then the
      // iframe policy (host allowlist + forced attributes) on the result.
      // `data.source` keeps the AUTHORED text (no injected attributes are written
      // back) — enforcement happens on every save, so it is idempotent.
      const stripped = enforceIframePolicy(stripImportsAndCheckAllowlist(source))
      const js = compileJs(stripped)
      const css = await compileCss(stripped)
      data.source = source
      data.compiled_js = js
      data.compiled_css = css
      data.compile_error = null
      Object.assign(data, stamp())
    } catch (err) {
      if (err instanceof ReactBlockCompileError) throw err
      throw new ReactBlockCompileError(
        `خطای نامشخص در کامپایل: ${err instanceof Error ? err.message : String(err)}`
      )
    }

    block.data = data
    out.push(block)
  }
  return out
}