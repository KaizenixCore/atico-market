#!/usr/bin/env node
/**
 * Atico Market installer web wizard server.
 *
 * Serves a Persian RTL wizard on 127.0.0.1:8787 (configurable).
 * Endpoints:
 *   GET  /            -> wizard.html
 *   GET  /api/info    -> defaults + seed availability
 *   POST /api/check   -> preflight
 *   POST /api/test-db -> test DB connection as superuser
 *   POST /api/install -> start install job (single concurrent)
 *   GET  /api/progress -> {steps, log, result, running}
 */
import { randomBytes } from "node:crypto"
import http from "node:http"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { normalizeConfig, preflight, testDb, install, DEFAULTS, SOURCE_ROOT, SEED_DB } from "./engine.mjs"

const HERE = path.dirname(fileURLToPath(import.meta.url))
const HOST = "127.0.0.1"
const PORT = Number(process.env.WIZARD_PORT || 8787)
if (!Number.isInteger(PORT) || PORT < 1024 || PORT > 65535) throw new Error("WIZARD_PORT must be an unprivileged TCP port")

const session = randomBytes(32).toString("hex")
let job = null // { running, steps, logLines, result, startedAt }
let logBuffer = []

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = ""
    req.on("data", (c) => { data += c; if (data.length > 1e6) req.destroy() })
    req.on("end", () => { try { resolve(data ? JSON.parse(data) : {}) } catch (e) { reject(e) } })
    req.on("error", reject)
  })
}

function json(res, status, obj) {
  const b = JSON.stringify(obj)
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" })
  res.end(b)
}

function isLocalRequest(req) {
  const host = (req.headers.host || "").toLowerCase()
  if (!new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`, `[::1]:${PORT}`]).has(host)) return false
  return req.method === "GET" || req.headers.origin === `http://${host}`

}

const server = http.createServer(async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff")
  res.setHeader("Referrer-Policy", "no-referrer")
  if (!isLocalRequest(req)) return json(res, 403, { ok: false, error: "درخواست محلی معتبر نیست" })
  const url = new URL(req.url, "http://localhost")
  res.setHeader("X-Frame-Options", "DENY")
  res.setHeader("Content-Security-Policy", "default-src 'self'; img-src 'self' data:; font-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'")
  if (url.pathname.startsWith("/api/") && req.headers["x-atico-session"] !== session) return json(res,403,{ok:false,error:"لینک کامل ترمینال را باز کنید"})
  if (req.method === "GET" && url.pathname.startsWith("/assets/")) {
    const name = url.pathname.slice("/assets/".length)
    const types = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".woff2": "font/woff2" }
    const ext = path.extname(name).toLowerCase()
    if (!/^[A-Za-z0-9._-]+$/.test(name) || !types[ext]) return json(res, 404, { ok: false, error: "not found" })
    const file = path.join(HERE, "assets", name)
    if (!fs.existsSync(file)) return json(res, 404, { ok: false, error: "not found" })
    res.writeHead(200, { "Content-Type": types[ext], "Cache-Control": "public, max-age=3600" })
    return res.end(fs.readFileSync(file))
  }
  if (req.method === "GET" && url.pathname === "/wizard.js") {
    res.writeHead(200, {"Content-Type":"text/javascript; charset=utf-8"})
    return res.end(fs.readFileSync(path.join(HERE,"wizard.js")))
  }
  // CORS not needed (same origin) but allow local
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end() }

  if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) {
    const html = fs.readFileSync(path.join(HERE, "wizard.html"))
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" })
    return res.end(html)
  }

  if (req.method === "GET" && url.pathname === "/api/info") {
    return json(res, 200, {
      defaults: DEFAULTS,
      sourceRoot: SOURCE_ROOT,
      seedAvailable: fs.existsSync(SEED_DB),
    })
  }

  if (req.method === "POST" && url.pathname === "/api/check") {
    try {
      const body = await readBody(req)
      const p = await preflight(body)
      return json(res, 200, p)
    } catch { return json(res, 400, { ok: false, error: "درخواست بررسی نامعتبر است" }) }
  }

  if (req.method === "POST" && url.pathname === "/api/test-db") {
    try {
      const body = await readBody(req)
      const r = await testDb(body)
      return json(res, 200, r)
    } catch { return json(res, 400, { ok: false, error: "درخواست اتصال نامعتبر است" }) }
  }

  if (req.method === "POST" && url.pathname === "/api/install") {
    if (job && job.running) return json(res, 409, { ok: false, error: "نصب دیگری در حال اجراست" })
    let body
    try { body = await readBody(req) } catch { return json(res, 400, { ok: false, error: "درخواست نصب نامعتبر است" }) }
    if (job?.running) return json(res,409,{ok:false,error:"نصب در حال اجراست"})
    logBuffer = []
    const steps = []
    job = { running: true, steps, startedAt: Date.now(), result: null }
    // fire and forget
    install(body, {
      onStep: (s) => {
        const idx = steps.findIndex((x) => x.name === s.name)
        if (idx >= 0) steps[idx] = s; else steps.push(s)
      },
      onLog: (l) => { logBuffer.push(l); if (logBuffer.length > 5000) logBuffer.shift() },
    }).then((r) => {
      job.running = false
      job.result = r
    }).catch((e) => {
      job.running = false
      job.result = { ok: false, error: e.message }
    })
    return json(res, 202, { ok: true, message: "نصب شروع شد" })
  }

  if (req.method === "GET" && url.pathname === "/api/progress") {
    return json(res, 200, {
      running: job ? job.running : false,
      steps: job ? job.steps : [],
      log: logBuffer.slice(-200),
      result: job ? job.result : null,
      startedAt: job ? job.startedAt : null,
    })
  }

  res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" })
  res.end("Not Found")
})

server.listen(PORT, HOST, () => {
  console.log(`[installer] wizard at http://${HOST}:${PORT}/#${session}`)
  console.log(`[installer] source: ${SOURCE_ROOT}`)
})
