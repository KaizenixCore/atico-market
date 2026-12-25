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
import { fork, spawn, spawnSync } from "node:child_process"
import http from "node:http"
import { createInterface } from "node:readline"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { findInstallation, removalPlan, REMOVAL_STEPS } from "./maintenance.mjs"
import { availableServiceUrls, domainSupport, preflight, testDb, install, DEFAULTS, SOURCE_ROOT, SEED_DB } from "./engine.mjs"

const HERE = path.dirname(fileURLToPath(import.meta.url))
const HOST = process.env.ATICO_DOCKER === "1" ? "0.0.0.0" : "127.0.0.1"
let PORT = Number(process.env.WIZARD_PORT || 8787)
if (!Number.isInteger(PORT) || PORT < 1024 || PORT > 65535) throw new Error("WIZARD_PORT must be an unprivileged TCP port")

const session = randomBytes(32).toString("hex")
let job = null // { running, steps, logLines, result, startedAt }
let logBuffer = []
const removalMode = process.env.ATICO_REMOVE_MODE === "1"
const installation = removalMode ? findInstallation(process.env.ATICO_REMOVE_DIR) : null
const removePlan = removalMode ? removalPlan(installation) : null
const removalAssets = removalMode ? new Map(
  ["removal.html", "removal.js", "assets/Vazirmatn-Variable.woff2", "assets/logo.webp", "assets/favicon.png"]
    .map(name => [name, fs.readFileSync(path.join(HERE, name))])
) : null
let removal = { running: false, steps: {}, result: null }
const webSetup = process.env.ATICO_WEB_SETUP === "1"
const publicDocker = process.env.ATICO_DOCKER_PUBLIC === "1"
const dnsKeyFile = "/dev/shm/atico-installer-dns"
let providerKeys = {}
function consumeDnsKeys() {
  if (process.env.ATICO_DOCKER !== "1" || !fs.existsSync(dnsKeyFile)) return
  const [cf, arvan] = fs.readFileSync(dnsKeyFile, "utf8").split("\n")
  fs.unlinkSync(dnsKeyFile)
  providerKeys = {ATICO_CF_API_TOKEN: cf || "", ATICO_ARVAN_API_KEY: arvan || ""}
}
const allowDomainSetup = webSetup && process.env.ATICO_WEB_LOCAL !== "1" && process.env.ATICO_SETUP_SUDO === "1"
let preparation = { state: webSetup ? "idle" : "ready", log: [] }

function preparationStatus() {
  if (preparation.state !== "running" || preparation.phase !== "download") return preparation
  const packDir = path.join(SOURCE_ROOT, ".git", "objects", "pack")
  let bytes = 0
  try {
    for (const entry of fs.readdirSync(packDir)) {
      if (entry.startsWith("tmp_pack_")) {
        try { bytes += fs.statSync(path.join(packDir, entry)).size } catch {}
      }
    }
  } catch {}
  preparation.downloadedBytes = Math.max(preparation.downloadedBytes || 0, bytes)
  return preparation
}

function prepareSystem(withDomain) {
  preparation = { state: "running", phase: "system", downloadedBytes: 0, startedAt: Date.now(), log: [] }
  const task = preparation
  const script = path.join(SOURCE_ROOT, "install.sh")
  const args = [script, "--prepare-web", ...(withDomain ? [] : ["--local"])]
  const child = spawn("bash", args, { stdio: ["ignore", "pipe", "pipe", "pipe"] })
  let settings = ""
  child.stdio[3].setEncoding("utf8").on("data", chunk => { settings += chunk })
  for (const stream of [child.stdout, child.stderr]) {
    createInterface({ input: stream, terminal: false }).on("line", line => {
      if (line === "[atico:phase] download" || line === "[atico:phase] system") {
        task.phase = line.split(" ").at(-1)
        return
      }
      if (!line.trim()) return
      task.log.push(line.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, ""))
      if (task.log.length > 200) task.log.shift()
    })
  }
  child.once("error", () => { task.state = "failed" })
  child.once("close", code => {
    try {
      if (code !== 0) throw new Error("Preparation failed")
      const result = JSON.parse(settings)
      const port = Number(result.ATICO_PGPORT)
      if (!Number.isInteger(port) || port < 1024 || port > 65535 || !result.PATH || !result.ATICO_PG_ADMIN_PASSWORD) throw new Error("Invalid preparation result")
      process.env.PATH = result.PATH
      process.env.ATICO_PG_ADMIN_PASSWORD = result.ATICO_PG_ADMIN_PASSWORD
      process.env.ATICO_DOMAIN_ENABLED = result.ATICO_DOMAIN_ENABLED
      DEFAULTS.dbPort = port
      task.state = "ready"
    } catch {
      task.state = "failed"
    }
  })
}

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
  if (!/^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d{1,5})?$/.test(host)) return false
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
  if (removalMode) {
    if (req.method === "GET" && url.pathname === "/api/removal") {
      return json(res, 200, { plan: removePlan, labels: REMOVAL_STEPS, ...removal })
    }
    if (req.method === "POST" && url.pathname === "/api/removal") {
      let body
      try { body = await readBody(req) } catch { return json(res, 400, { ok: false, error: "درخواست نامعتبر است." }) }
      if (body?.confirmation !== removePlan.confirmation) return json(res, 400, { ok: false, error: "عبارت تأیید درست نیست." })
      if (removal.running || removal.result?.ok) return json(res, 409, { ok: false, error: "پاک‌سازی در حال اجراست یا پایان یافته است." })
      removal = { running: true, steps: {}, result: null }
      const worker = fork(path.join(HERE, "maintenance.mjs"), ["worker", installation.root], {
        stdio: ["ignore", "ignore", "ignore", "ipc"],
      })
      worker.on("message", message => {
        if (message.result) removal.result = message.result
        else if (Object.hasOwn(REMOVAL_STEPS, message.key)) removal.steps[message.key] = { status: message.status, detail: message.detail }
      })
      worker.once("error", () => { removal.result = { ok: false, error: "اجرای فرایند پاک‌سازی ممکن نشد." } })
      worker.once("close", () => {
        removal.result ||= { ok: false, error: "فرایند پاک‌سازی پیش از پایان متوقف شد." }
        removal.running = false
      })
      worker.send({ confirmation: body.confirmation })
      return json(res, 202, { ok: true })
    }
    if (req.method === "POST" && url.pathname === "/api/finish") {
      if (removal.running || !removal.result?.ok) return json(res, 409, { ok: false, error: "پاک‌سازی هنوز کامل نشده است." })
      res.once("finish", () => server.close())
      return json(res, 200, { ok: true })
    }
    const key = url.pathname === "/" ? "removal.html" : url.pathname.slice(1)
    if (req.method === "GET" && removalAssets.has(key)) {
      const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".woff2": "font/woff2", ".webp": "image/webp", ".png": "image/png" }
      res.writeHead(200, { "Content-Type": types[path.extname(key)], "Cache-Control": "no-store" })
      return res.end(removalAssets.get(key))
    }
    return json(res, 404, { ok: false, error: "صفحه پیدا نشد." })
  }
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
      defaults: { ...DEFAULTS, ...await availableServiceUrls(), seed: fs.existsSync(SEED_DB) },
      domain: preparation.state === "ready" ? domainSupport() : { available: false, https: false },
      preparation: preparationStatus(),
      allowDomainSetup,
      publicDocker,
      originIp: process.env.ATICO_ORIGIN_IP || "",
      container: process.env.ATICO_DOCKER === "1",
      managedDatabase: !!process.env.ATICO_PG_ADMIN_PASSWORD,
      sourceRoot: SOURCE_ROOT,
      seedAvailable: fs.existsSync(SEED_DB),
    })
  }

  if (req.method === "GET" && url.pathname === "/api/prepare") return json(res, 200, preparationStatus())

  if (req.method === "POST" && url.pathname === "/api/prepare") {
    let body
    try { body = await readBody(req) } catch { return json(res, 400, { ok: false, error: "درخواست آماده‌سازی نامعتبر است" }) }
    if (!webSetup || preparation.state === "ready" || preparation.state === "running") return json(res, 200, preparation)
    prepareSystem(allowDomainSetup && (publicDocker || body?.domain === true))
    return json(res, 202, preparation)
  }

  if (req.method === "POST" && new Set(["/api/check", "/api/test-db", "/api/install"]).has(url.pathname) && preparation.state !== "ready") {
    return json(res, 409, { ok: false, error: "ابتدا آماده‌سازی سیستم را کامل کن." })
  }

  if (publicDocker && req.method === "POST" && url.pathname === "/api/domain-dns") {
    let body
    try { body = await readBody(req) } catch { return json(res, 400, { error: "درخواست DNS نامعتبر است." }) }
    if (!Array.isArray(body?.names) || !body.names.length || body.names.length > 2 ||
        !body.names.every(n => typeof n === "string" && n.length <= 253) ||
        (body.key !== undefined && (typeof body.key !== "string" || !/^[\x21-\x7e]{1,2048}$/.test(body.key)))) {
      return json(res, 400, { error: "مشخصات دامنه یا کلید معتبر نیست." })
    }
    if (job?.running || job?.result?.ok) return json(res, 409, {error: "مرحلهٔ تنظیم DNS پایان یافته است."})
    consumeDnsKeys()
    const child = spawn("python3", [path.join(SOURCE_ROOT, "deploy/domain-dns.py"), "wizard"],
      {stdio: ["pipe", "pipe", "pipe"], timeout: 90000, env: {...process.env, ...providerKeys}})
    let output = "", diagnostic = ""
    child.stdout.on("data", chunk => { output += chunk })
    child.stderr.on("data", chunk => { diagnostic = (diagnostic + chunk).slice(-600) })
    child.stdin.on("error", () => {})
    const code = await new Promise(resolve => {
      child.once("error", () => resolve(1))
      child.once("close", resolve)
      child.stdin.end(JSON.stringify(body))
    })
    if (code !== 0) return json(res, 400, {error: diagnostic.trim() || "بررسی DNS کامل نشد."})
    try { return json(res, 200, JSON.parse(output)) }
    catch { return json(res, 500, {error: "پاسخ DNS معتبر نیست."}) }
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
    if (publicDocker) {
      consumeDnsKeys()
      providerKeys = {}
    }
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

  if (req.method === "POST" && url.pathname === "/api/finish") {
    if (!job?.result?.ok || job.running) return json(res, 409, { ok: false, error: "نصب هنوز به پایان نرسیده است." })
    res.once("finish", () => server.close())
    return json(res, 200, { ok: true })
  }

  res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" })
  res.end("Not Found")
})

function openBrowser(url) {
  if (process.env.ATICO_NO_BROWSER === "1" || process.env.SSH_CONNECTION || process.env.SSH_TTY || process.env.SSH_CLIENT) return
  const desktop = process.env.DISPLAY || process.env.WAYLAND_DISPLAY
  const commands = process.platform === "darwin" ? ["open"]
    : process.env.WSL_DISTRO_NAME ? ["wslview", ...(desktop ? ["xdg-open"] : [])]
    : desktop ? ["xdg-open"] : []
  const { ATICO_PG_ADMIN_PASSWORD, ...env } = process.env
  function attempt(index) {
    const command = commands[index]
    if (!command) {
      if (commands.length) console.log("[installer] مرورگر خودکار باز نشد. لینک بالا را در مرورگر باز کن.")
      return
    }
    const browser = spawn(command, [url], { env, stdio: "ignore" })
    browser.once("error", () => attempt(index + 1))
    browser.once("exit", (code) => { if (code !== 0) attempt(index + 1) })
    browser.unref()
  }
  attempt(0)
}

server.on("error", (error) => {
  if (error.code === "EADDRINUSE" && !process.env.WIZARD_PORT && PORT < 8807) {
    PORT += 1
    server.listen(PORT, HOST)
    return
  }
  console.error(`[installer] راه‌اندازی نصاب روی پورت ${PORT} ناموفق بود. ${error.message}`)
  process.exitCode = 1
})

server.on("listening", () => {
  const url = `http://127.0.0.1:${PORT}/#${session}`
  console.log(`[installer] wizard at ${url}`)
  console.log("[installer] ترمینال را باز نگه دار. اگر مرورگر باز نشد، لینک کامل بالا را باز کن.")
  if (process.env.SSH_CONNECTION || process.env.SSH_TTY || process.env.SSH_CLIENT) {
    console.log(`[installer] در رایانهٔ خودت تونل بزن: ssh -N -L ${PORT}:127.0.0.1:${PORT} USER@SERVER`)
  }
  if (removePlan?.config || removePlan?.certificate || process.env.ATICO_SETUP_SUDO === "1" || process.env.ATICO_DOMAIN_ENABLED === "1") {
    setInterval(() => spawnSync("sudo", ["-n", "-v"], { stdio: "ignore", timeout: 3000 }), 60_000).unref()
  }
  openBrowser(url)
})

server.listen(PORT, HOST)
