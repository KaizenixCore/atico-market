import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import {
  compileReactComponentBlocks,
  ReactBlockCompileError,
} from "../../../../../modules/content/react-block-compiler"

/**
 * Gate 3A / G6 (A3) — POST /admin/content/pages/validate
 *
 * "کامپایل و بررسی" in the admin: runs the EXACT same server-side compile the
 * save path runs, but writes NOTHING. The editor calls this to show the
 * compiler's Persian diagnostics (with line/column) under the TSX editor without
 * having to save.
 *
 *   body: { source: string }
 *   200 → { ok: true, bytes: {js, css}, compilerVersion, iframes }  (nothing stored)
 *   400 → { message, compileError: { line, column } }               (same shape as save)
 */
export async function POST(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const body = (req.body || {}) as Record<string, unknown>
  const source = typeof body.source === "string" ? body.source : ""

  if (!source.trim()) {
    // An empty block is legal (it saves as an inert block) — report it as such
    // rather than as an error, so the button never "fails" on a fresh block.
    return res.status(200).json({ ok: true, empty: true })
  }

  try {
    const [compiled] = await compileReactComponentBlocks([
      { id: "validate", type: "react_component", data: { source } },
    ])
    const data = (compiled?.data || {}) as Record<string, unknown>
    const js = typeof data.compiled_js === "string" ? data.compiled_js : ""
    const css = typeof data.compiled_css === "string" ? data.compiled_css : ""
    return res.status(200).json({
      ok: true,
      bytes: { js: js.length, css: css.length },
      compilerVersion: data.compiler_version ?? null,
      // Count of iframes that passed the domain allowlist (0 or more).
      iframes: (source.match(/<iframe\b/gi) || []).length,
    })
  } catch (err) {
    if (err instanceof ReactBlockCompileError) {
      return res.status(400).json({
        message: err.message,
        compileError: { line: err.line, column: err.column },
      })
    }
    return res.status(400).json({
      message: err instanceof Error ? err.message : "بررسی کد ناموفق بود.",
    })
  }
}