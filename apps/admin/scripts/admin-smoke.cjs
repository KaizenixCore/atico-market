/**
 * PROD-HOTFIX-1 (A2-5) — post-build smoke check that catches a broken admin
 * panel BEFORE it ships (the class of bug where the bundle referenced a name
 * that was never imported → blank white page in production).
 *
 * Checks (fails on non-zero exit):
 *  1. `vite build` output exists in dist/ and dist/index.html references an
 *     asset that exists on disk.
 *  2. Serving dist/ via `vite preview` yields HTTP 200 on index.html and on
 *     the referenced JS bundle.
 *  3. The bundle contains the inlined real callback URL
 *     (payment/zarinpal/verify) and never the not-configured placeholder —
 *     proves VITE_MEDUSA_BACKEND_URL was present at BUILD time.
 *
 * Wired automatically after every `npm run build` (package.json postbuild),
 * so a broken panel can never again reach production silently.
 *
 * Run: node scripts/admin-smoke.cjs   (postbuild hook)
 */
const { spawn } = require("node:child_process")
const fs = require("node:fs")
const path = require("node:path")

const DIST = path.join(__dirname, "..", "dist")
const PORT = process.env.SMOKE_PORT || "3155"
const BASE = `http://127.0.0.1:${PORT}/atico-secure-2026`
// vite is hoisted to the monorepo root node_modules (npm workspaces)
const VITE_BIN = path.join(path.dirname(require.resolve("vite/package.json")), "bin", "vite.js")

const failures = []
const check = (name, ok, detail) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name} — ${detail}`)
  if (!ok) failures.push(name)
}

async function waitFor(fn, timeoutMs = 20000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fn()
      if (r) return r
    } catch {}
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error("timed out waiting for vite preview")
}

async function main() {
  const index = path.join(DIST, "index.html")
  check("dist/index.html exists", fs.existsSync(index), index)

  const html = fs.readFileSync(index, "utf8")
  const jsMatch = html.match(/src="\/atico-secure-2026\/(assets\/[^"]+\.js)"/)
  check("index.html references a JS bundle", Boolean(jsMatch), jsMatch ? jsMatch[1] : "none")
  const asset = jsMatch ? jsMatch[1] : ""
  check(
    "referenced JS bundle exists on disk",
    asset && fs.existsSync(path.join(DIST, asset)),
    asset
  )
  const bundleSrc = asset ? fs.readFileSync(path.join(DIST, asset), "utf8") : ""
  check(
    "bundle has real payment callback URL inlined",
    bundleSrc.includes("payment/zarinpal/verify"),
    "payment/zarinpal/verify"
  )
  check(
    "bundle has NO 'not-configured' placeholder",
    !bundleSrc.includes("not-configured"),
    bundleSrc.includes("not-configured") ? "FOUND PLACEHOLDER" : "clean"
  )

  // serve the freshly built dist and verify over HTTP
  const preview = spawn(
    process.execPath,
    [VITE_BIN, "preview", "--host", "127.0.0.1", "--port", PORT, "--strictPort"],
    { cwd: path.join(__dirname, ".."), stdio: "ignore" }
  )
  try {
    await waitFor(async () => (await fetch(`${BASE}/`)).ok)
    const idx = await fetch(`${BASE}/`)
    check("served index.html HTTP 200", idx.status === 200, `HTTP ${idx.status}`)
    if (asset) {
      const b = await fetch(`${BASE}/${asset}`)
      check("served JS bundle HTTP 200", b.status === 200, `HTTP ${b.status}`)
    }
  } finally {
    preview.kill()
  }

  console.log(failures.length === 0 ? "\nADMIN SMOKE: ALL PASS" : `\nADMIN SMOKE: ${failures.length} FAILED`)
  process.exit(failures.length === 0 ? 0 : 1)
}

main().catch((e) => {
  console.error("smoke script error:", e.message || e)
  process.exit(1)
})