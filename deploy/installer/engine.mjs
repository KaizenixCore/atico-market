#!/usr/bin/env node
/**
 * Atico Market installer engine.
 *
 * Shared by the web wizard (server.mjs), the CLI (cli.mjs) and tests.
 * Exports: SOURCE_ROOT, DEFAULTS, preflight(), testDb(), install().
 */
import { gunzipSync } from "node:zlib"
import fs from "node:fs"
import path from "node:path"
import os from "node:os"
import { createServer } from "node:net"
import crypto from "node:crypto"
import { spawn, spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { MODULE_CATALOG_SQL } from "./module-catalog.mjs"

const HERE = path.dirname(fileURLToPath(import.meta.url))

// Resolve a binary even when its directory (/usr/sbin, /sbin) is not in PATH.
function binPath(name) {
  const dirs = `${process.env.PATH || ""}:/usr/sbin:/sbin:/usr/local/sbin:/usr/local/bin:/usr/bin:/bin`.split(":")
  for (const dir of dirs) {
    if (!dir) continue
    const candidate = path.join(dir, name)
    try { fs.accessSync(candidate, fs.constants.X_OK); if (fs.statSync(candidate).isFile()) return candidate } catch {}
  }
  return name
}
export const SOURCE_ROOT = path.resolve(HERE, "..", "..")
export const INSTALLER_DIR = path.resolve(HERE)
export const SEED_DB = path.join(INSTALLER_DIR, "demo.sql.gz")
const container = process.env.ATICO_DOCKER === "1"
const hostNginx = container && process.env.ATICO_HOST_NGINX === "1"
const serviceHost = container ? "0.0.0.0" : "127.0.0.1"

export const DEFAULTS = {
  dir: SOURCE_ROOT,
  mode: "production", // "production" | "dev"
  seed: true,
  dbHost: "127.0.0.1",
  dbPort: Number(process.env.ATICO_PGPORT || 5432),
  dbSuperUser: "postgres",
  dbSuperPass: "",
  dbName: "atico_market",
  dbUser: "atico",
  dbPass: "", // filled with random if empty
  siteUrl: "http://127.0.0.1:8000",
  backendUrl: "http://127.0.0.1:9000",
  adminUrl: "http://127.0.0.1:3001/atico-secure-2026",
  adminEmail: "admin@atico.com",
  adminPass: "",
  domain: "",
  adminDomain: "",
  https: false,
  storeName: "آتیکو مارکت",
}

function rndHex(n) { return crypto.randomBytes(n).toString("hex") }

function escSql(s) { return String(s).replace(/'/g, "''") }

function parseUrl(u) {
  try { return new URL(u) } catch { return null }
}
function portOf(u, fallback) {
  const x = parseUrl(u); if (!x) return fallback
  return x.port ? Number(x.port) : fallback
}
function originOf(u) { const x = parseUrl(u); return x ? x.origin : u }

export function normalizeConfig(raw = {}) {
  const cfg = { ...DEFAULTS, ...raw }
  if (!cfg.dir) cfg.dir = SOURCE_ROOT
  if (process.env.ATICO_PG_ADMIN_PASSWORD) {
    Object.assign(cfg,{dbHost:"127.0.0.1",dbPort:DEFAULTS.dbPort,dbSuperUser:"postgres",dbSuperPass:process.env.ATICO_PG_ADMIN_PASSWORD})
  }
  cfg.domain = String(cfg.domain || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "")
  cfg.adminDomain = String(cfg.adminDomain || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "")
  if (cfg.adminDomain === cfg.domain) cfg.adminDomain = ""
  cfg.https = cfg.https === true || cfg.https === "true" || cfg.https === "on"
  cfg.storeName = String(cfg.storeName ?? DEFAULTS.storeName).trim()
  if (container) {
    Object.assign(cfg, { dir: SOURCE_ROOT, mode: "production" })
    for (const key of ["siteUrl", "backendUrl", "adminUrl"]) cfg[key] = DEFAULTS[key]
  }
  cfg.backendPort = portOf(cfg.backendUrl, 9000)
  cfg.storefrontPort = portOf(cfg.siteUrl, 8000)
  cfg.adminPort = portOf(cfg.adminUrl, 3001)
  if (cfg.domain) {
    const scheme = cfg.https ? "https" : "http"
    cfg.siteUrl = `${scheme}://${cfg.domain}`
    cfg.backendUrl = cfg.siteUrl
    cfg.adminUrl = `${scheme}://${cfg.adminDomain || cfg.domain}/atico-secure-2026`
  }
  if (!cfg.dbPass) cfg.dbPass = rndHex(20)
  cfg.siteOrigin = originOf(cfg.siteUrl)
  cfg.backendOrigin = originOf(cfg.backendUrl)
  cfg.adminOrigin = originOf(cfg.adminUrl)
  return cfg
}

function publicConfig(cfg) {
  const { dbSuperPass, dbPass, adminPass, ...safe } = cfg
  return safe
}

function redactSecrets(value, cfg) {
  let text = String(value ?? "")
  for (const secret of [cfg.dbSuperPass, cfg.dbPass, cfg.adminPass]) {
    if (typeof secret === "string" && secret.length >= 4) text = text.split(secret).join("[redacted]")
  }
  return text
}

function validateConfig(cfg) {
  const identifier = /^[a-z_][a-z0-9_]{0,62}$/i
  const hostRe = /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i
  if (cfg.domain && !(hostRe.test(cfg.domain) || /^(\d{1,3}\.){3}\d{1,3}$/.test(cfg.domain))) throw new Error("دامنهٔ فروشگاه نامعتبر است؛ مثلاً arman.atico.com")
  if (cfg.adminDomain && (!cfg.domain || !hostRe.test(cfg.adminDomain))) throw new Error("برای پنل مدیریت، یک دامنه یا زیردامنهٔ معتبر وارد کن")
  if (typeof cfg.storeName !== "string" || cfg.storeName.length < 2 || cfg.storeName.length > 80 || /[\0\r\n]/.test(cfg.storeName)) throw new Error("نام فروشگاه باید بین ۲ تا ۸۰ نویسه و بدون نویسهٔ کنترلی باشد")
  if (!identifier.test(String(cfg.dbName)) || !identifier.test(String(cfg.dbUser)) || !identifier.test(String(cfg.dbSuperUser))) {
    throw new Error("نام دیتابیس و کاربر باید فقط حروف لاتین، عدد و زیرخط داشته باشد")
  }
  if (!Number.isInteger(Number(cfg.dbPort)) || Number(cfg.dbPort) < 1 || Number(cfg.dbPort) > 65535) throw new Error("پورت دیتابیس نامعتبر است")
  if (!/^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*$/i.test(String(cfg.dbHost))) throw new Error("نام میزبان دیتابیس نامعتبر است")
  for (const password of [cfg.dbSuperPass, cfg.dbPass]) {
    if (typeof password !== "string" || password.length > 1024 || /[\0\r\n]/.test(password)) throw new Error("رمز دیتابیس نامعتبر است")
  }
  if (cfg.dbPass.length < 14) throw new Error("رمز کاربر دیتابیس باید دست‌کم ۱۴ نویسه باشد")
  if (!new Set(["production", "dev"]).has(cfg.mode)) throw new Error("حالت نصب نامعتبر است")
  for (const field of ["siteUrl", "backendUrl", "adminUrl"]) {
    const u = parseUrl(cfg[field])
    const input = cfg[field]
    const pathAllowed = u && (u.pathname === "/" || (field === "adminUrl" && /^\/atico-secure-2026\/?$/.test(u.pathname)))
    if (typeof input !== "string" || /[\s\\$#]/.test(input) || !u || !pathAllowed || u.search || !["http:", "https:"].includes(u.protocol) || u.username || u.password) throw new Error(`آدرس ${field} نامعتبر است`)
  }
  if (typeof cfg.adminPass !== "string" || cfg.adminPass.length < 14 || cfg.adminPass.length > 128 || /[\0\r\n]/.test(cfg.adminPass)) throw new Error("رمز مدیر باید ۱۴ تا ۱۲۸ نویسه و بدون نویسهٔ کنترلی باشد")
  if (typeof cfg.adminEmail !== "string" || cfg.adminEmail.length > 254 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(cfg.adminEmail)) throw new Error("ایمیل مدیر نامعتبر است")
}

function logStep(hooks, name, status, detail) {
  if (hooks?.onStep) hooks.onStep({ name, status, detail, ts: Date.now() })
}

function emitLog(hooks, line) {
  if (hooks?.onLog) hooks.onLog(String(line))
}

function run(cmd, args, opts = {}) {
  // synchronous-ish spawn with streaming; returns {code, stdout, stderr}
  return new Promise((resolve) => {
    const { cwd, env, hooks, input } = opts
    emitLog(hooks, `$ ${cmd} ${args.join(" ")}`)
    const { ATICO_PG_ADMIN_PASSWORD, ...childEnv } = process.env
    const child = spawn(cmd, args, { cwd, env: { ...childEnv, ...(env || {}) }, stdio: ["pipe", "pipe", "pipe"] })
    let stdout = "", stderr = ""
    child.stdout.on("data", (d) => { const s = d.toString(); stdout += s; for (const l of s.split(/\n/)) if (l.trim()) emitLog(hooks, l) })
    child.stderr.on("data", (d) => { const s = d.toString(); stderr += s; for (const l of s.split(/\n/)) if (l.trim()) emitLog(hooks, l) })
    child.stdin.on("error", (e) => { if (e.code !== "EPIPE") emitLog(hooks, e.message) })
    if (input != null) { child.stdin.write(input); child.stdin.end() } else { child.stdin.end() }
    child.on("close", (code) => resolve({ code: code ?? -1, stdout, stderr }))
    child.on("error", (e) => { emitLog(hooks, `spawn error: ${e.message}`); resolve({ code: -1, stdout, stderr: e.message }) })
  })
}

function psqlArgs(cfg, user, pass, db, extra = []) {
  return ["-X", "-w", "-h", cfg.dbHost, "-p", String(cfg.dbPort), "-U", user, "-d", db, ...extra]
}

export function domainSupport() {
  if (process.platform !== "linux" || process.env.ATICO_DOMAIN_ENABLED === "0") {
    return { available: false, https: false, reason: "تنظیم خودکار دامنه در این اجرا در دسترس نیست. از نصب محلی استفاده کن." }
  }
  if (spawnSync(binPath("nginx"), ["-v"], { timeout: 3000 }).status !== 0) {
    return { available: false, https: false, reason: "برای دامنه باید nginx نصب باشد." }
  }
  const root = process.getuid?.() === 0
  if (!root && spawnSync("sudo", ["-n", "true"], { timeout: 3000 }).status !== 0) {
    return { available: false, https: false, reason: "دسترسی sudo برای تنظیم دامنه فعال نیست. نصاب را دوباره از ترمینال اجرا کن." }
  }
  if (hostNginx) return { available: true, https: process.env.ATICO_HOST_NGINX_HTTPS === "1" }
  const certbot = binPath("certbot")
  const plugins = spawnSync(root ? certbot : "sudo", root ? ["plugins"] : ["-n", certbot, "plugins"], { encoding: "utf8", timeout: 5000 })
  return { available: true, https: plugins.status === 0 && /^\* nginx\b/m.test(plugins.stdout || "") }
}

function probePort(port) {
  return new Promise(resolve => {
    const probe = createServer()
    probe.once("error", () => resolve(null))
    probe.listen(port, serviceHost, () => {
      const bound = probe.address().port
      probe.close(() => resolve(bound))
    })
  })
}

export async function availableServiceUrls() {
  if (container) return {}
  const urls = {}
  const selected = new Set()
  for (const key of ["siteUrl", "backendUrl", "adminUrl"]) {
    const url = new URL(DEFAULTS[key])
    const preferred = Number(url.port)
    let port
    for (let candidate = preferred; candidate < preferred + 40; candidate += 1) {
      if (selected.has(candidate) || !(await probePort(candidate))) continue
      port = candidate
      break
    }
    port ||= await probePort(0) || preferred
    selected.add(port)
    url.port = String(port)
    urls[key] = url.href.replace(/\/$/, "")
  }
  return urls
}

export async function preflight(cfgRaw) {
  const cfg = normalizeConfig(cfgRaw)
  const errors = []
  try { validateConfig(cfg) } catch (e) { errors.push(e.message) }
  // node version
  const [nodeMajor, nodeMinor] = process.versions.node.split(".").map(Number)
  if (nodeMajor < 20 || (nodeMajor === 20 && nodeMinor < 9)) errors.push(`Node.js >=20.9 required (found ${process.versions.node})`)
  // npm
  const npm = spawnSync("npm", ["--version"], { encoding: "utf8" })
  if (npm.status !== 0) errors.push("npm not found")
  // psql
  const psql = spawnSync("psql", ["--version"], { encoding: "utf8" })
  if (psql.status !== 0) errors.push("psql not found")
  const pgDump = spawnSync("pg_dump", ["--version"], { encoding: "utf8" })
  if (pgDump.status !== 0) errors.push("pg_dump not found")
  // disk space
  try {
    const st = fs.statfsSync(cfg.dir || os.homedir())
    const freeGB = (st.bavail * st.bsize) / 1024 / 1024 / 1024
    if (freeGB < 2) errors.push(`Not enough free disk space (need >=2GB, have ${freeGB.toFixed(1)}GB)`)
  } catch (e) {
    // statfs may not exist on some fs; skip
  }
  const target = path.resolve(cfg.dir)
  if (target === SOURCE_ROOT && ["apps/backend/.env", "apps/admin/.env", "apps/storefront/.env.local"].some(f => fs.existsSync(path.join(target, f)))) {
    errors.push("این نسخه تنظیمات فعال دارد. نصب را از یک کپی تازه اجرا کنید.")
  }
  const ports = [cfg.backendPort, cfg.storefrontPort, cfg.adminPort]
  if (ports.some(port => port < 1024)) errors.push("پورت سرویس‌ها باید ۱۰۲۴ یا بالاتر باشد")
  if (new Set(ports).size !== 3) errors.push("سه سرویس باید پورت متفاوت داشته باشند")
  for (const port of ports) {
    if (!(await probePort(port))) errors.push(`پورت ${port} در حال استفاده است`)
  }
  // source root
  if (!fs.existsSync(path.join(SOURCE_ROOT, "package.json"))) errors.push(`Source root missing: ${SOURCE_ROOT}`)
  if (cfg.seed && !fs.existsSync(SEED_DB)) errors.push(`Seed DB dump missing: ${SEED_DB}`)
  if (cfg.domain) {
    const domain = domainSupport()
    if (!domain.available) errors.push(domain.reason)
    else if (cfg.https && !domain.https) errors.push("Certbot و افزونهٔ nginx برای HTTPS لازم‌اند")
  }
  return { ok: errors.length === 0, errors, cfg: publicConfig(cfg) }
}

export async function testDb(cfgRaw) {
  const cfg = normalizeConfig(cfgRaw)
  try { validateConfig(cfg) } catch (e) { return { ok:false, error:e.message } }
  const query = `SELECT EXISTS (SELECT FROM pg_database WHERE datname='${escSql(cfg.dbName)}'), EXISTS (SELECT FROM pg_roles WHERE rolname='${escSql(cfg.dbUser)}');`
  const r = await run("psql", psqlArgs(cfg, cfg.dbSuperUser, cfg.dbSuperPass, "postgres", ["-tAc", query]), {
    env: { PGPASSWORD: cfg.dbSuperPass, PGCONNECT_TIMEOUT: "5" },
  })
  if (r.code !== 0) return { ok: false, error: redactSecrets(r.stderr.trim() || "اتصال به PostgreSQL ناموفق بود", cfg) }
  const [databaseExists, roleExists] = r.stdout.trim().split("|")
  if (databaseExists === "t" || roleExists === "t") {
    return { ok: false, error: "این دیتابیس یا کاربر از قبل وجود دارد. در تنظیمات پیشرفته، نام تازه‌ای انتخاب کن." }
  }
  return { ok: true }
}

export async function install(cfgRaw, hooks = {}) {
  const cfg = normalizeConfig(cfgRaw)
  const callbacks = hooks
  hooks = {
    onStep: (event) => callbacks?.onStep?.({ ...event, detail: event.detail ? redactSecrets(event.detail, cfg) : undefined }),
    onLog: (line) => callbacks?.onLog?.(redactSecrets(line, cfg)),
  }
  const steps = []
  const step = async (name, fn) => {
    logStep(hooks, name, "running")
    emitLog(hooks, `\n===== ${name} =====`)
    try {
      const res = await fn()
      if (res && res.ok === false) throw new Error(res.error || name + " failed")
      logStep(hooks, name, "done")
      steps.push({ name, status: "done" })
      return res
    } catch (e) {
      logStep(hooks, name, "failed", e.message)
      steps.push({ name, status: "failed", error: e.message })
      throw e
    }
  }

  try {
    // 1. preflight
    await step("preflight", async () => {
      const p = await preflight(cfgRaw)
      if (!p.ok) throw new Error(p.errors.join("; "))
      return testDb(cfgRaw)
    })

    // 2. copy source if needed
    await step("copy-source", async () => {
      const target = path.resolve(cfg.dir)
      if (target === SOURCE_ROOT) { emitLog(hooks, "Using source in place."); return { ok: true } }
      if (!fs.existsSync(target)) fs.mkdirSync(target, { recursive: true })
      const targetStat = fs.lstatSync(target)
      if (targetStat.isSymbolicLink() || !targetStat.isDirectory()) throw new Error("مسیر مقصد باید پوشهٔ واقعی باشد، نه پیوند یا فایل")
      const entries = fs.readdirSync(target)
      if (entries.length > 0) throw new Error("مسیر مقصد خالی نیست؛ برای جلوگیری از بازنویسی، مسیر خالی انتخاب کنید")
      const archive = spawnSync("git", ["-C", SOURCE_ROOT, "archive", "HEAD"], { maxBuffer: 512 * 1024 * 1024 })
      if (archive.status !== 0) throw new Error("تهیه نسخه از فایل‌های ثبت‌شده در Git ناموفق بود")
      const unpack = spawnSync("tar", ["-xf", "-", "-C", target], { input: archive.stdout })
      if (unpack.status !== 0) throw new Error("استخراج سورس ناموفق بود")
      return { ok: true }
    })

    const ROOT = path.resolve(cfg.dir)
    const installId = rndHex(12)

    // 5. npm install
    await step("npm-install", async () => {
      const r = await run("npm", ["ci", "--include=dev", "--prefer-offline", "--replace-registry-host=never", "--fetch-timeout=90000", "--fetch-retries=1", "--no-audit", "--no-fund"], { cwd: ROOT, hooks })
      if (r.code !== 0) {
        const reason = r.stderr.match(/^npm (?:error|ERR!) (?:code|Invalid:|Missing:).*$/gm)?.slice(0, 3).join("، ")
        throw new Error("نصب وابستگی‌های npm ناموفق بود" + (reason ? " (" + reason + ")" : ". جزئیات در گزارش نصب است."))
      }
      const core = await run("npm", ["run","build","-w","@atico/content-core"], { cwd: ROOT, hooks })
      if (core.code !== 0) throw new Error("content-core build failed")
      return { ok: true }
    })

    // 3. create role + db + import seed
    await step("database", async () => {
      if (cfg.seed && !fs.existsSync(SEED_DB)) throw new Error("seed dump missing")
      const check = await run("psql", psqlArgs(cfg, cfg.dbSuperUser, cfg.dbSuperPass, "postgres", ["-tAc", `SELECT 1 FROM pg_database WHERE datname='${escSql(cfg.dbName)}'`]), { env: { PGPASSWORD: cfg.dbSuperPass } })
      if (check.code !== 0) throw new Error("بررسی دیتابیس ناموفق بود؛ عملیات نصب متوقف شد")
      const databaseAlreadyExists = (check.stdout || "").trim().includes("1")
      if (databaseAlreadyExists) throw new Error("نام دیتابیس تازه انتخاب کنید")
      if (cfg.dbUser === cfg.dbSuperUser) throw new Error("کاربر برنامه باید مجزا باشد")
      const roleSql = `CREATE ROLE "${cfg.dbUser}" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD '${escSql(cfg.dbPass)}';`
      const r1 = await run("psql", psqlArgs(cfg, cfg.dbSuperUser, cfg.dbSuperPass, "postgres", ["-v", "ON_ERROR_STOP=1"]), { env: { PGPASSWORD: cfg.dbSuperPass }, input: roleSql })
      if (r1.code !== 0) throw new Error("role create failed: " + (r1.stderr || r1.stdout))

      if (!databaseAlreadyExists) {
        const cdb = await run("psql", psqlArgs(cfg, cfg.dbSuperUser, cfg.dbSuperPass, "postgres", ["-v", "ON_ERROR_STOP=1", "-c", `CREATE DATABASE "${cfg.dbName}" OWNER "${cfg.dbUser}"`]), { env: { PGPASSWORD: cfg.dbSuperPass } })
        if (cdb.code !== 0) throw new Error("db create failed: " + (cdb.stderr || cdb.stdout))
      }

      if (cfg.seed) {
        // import dump as app user
        const seedSql = gunzipSync(fs.readFileSync(SEED_DB)).toString("utf8")
          .replaceAll("http://127.0.0.1:9000/static/", cfg.backendOrigin + "/static/")
          .replaceAll("https://api.aticomarket.com/static/", cfg.backendOrigin + "/static/")
        const imp = await run("psql", psqlArgs(cfg, cfg.dbUser, cfg.dbPass, cfg.dbName, ["--single-transaction", "-v", "ON_ERROR_STOP=1"]), { env: { PGPASSWORD: cfg.dbPass }, input: seedSql })
        if (imp.code !== 0) throw new Error("seed import failed: " + (imp.stderr || imp.stdout).slice(-500))
      } else {
        // run migrations
        const mig = await run("npx", ["medusa", "db:migrate"], { cwd: path.join(ROOT, "apps", "backend"), env: { DATABASE_URL: `postgres://${encodeURIComponent(cfg.dbUser)}:${encodeURIComponent(cfg.dbPass)}@${cfg.dbHost}:${cfg.dbPort}/${encodeURIComponent(cfg.dbName)}` } })
        if (mig.code !== 0) throw new Error("migrate failed: " + (mig.stderr || mig.stdout).slice(-500))
      }
      const brandSql = MODULE_CATALOG_SQL + `UPDATE site_setting SET site_title='${escSql(cfg.storeName)}', updated_at=now() WHERE deleted_at IS NULL; UPDATE store SET name='${escSql(cfg.storeName)}', updated_at=now() WHERE deleted_at IS NULL;`
      const brand = await run("psql", psqlArgs(cfg, cfg.dbUser, cfg.dbPass, cfg.dbName, ["-1", "-v", "ON_ERROR_STOP=1"]), { env: { PGPASSWORD: cfg.dbPass }, input: brandSql })
      if (brand.code !== 0) throw new Error("ثبت نام فروشگاه ناموفق بود: " + (brand.stderr || brand.stdout).slice(-300))
      return { ok: true }
    })

    // 4. write env files
    await step("env", async () => {
      const backendEnvPath = path.join(ROOT, "apps", "backend", ".env")
      const adminEnvPath = path.join(ROOT, "apps", "admin", ".env")
      const storefrontEnvPath = path.join(ROOT, "apps", "storefront", ".env.local")

      // Start only from tracked, secret-free examples; never import a private seed env.
      const backendTemplatePath = path.join(SOURCE_ROOT, "apps", "backend", ".env.example")
      if (!fs.existsSync(backendTemplatePath)) throw new Error("backend .env.example is missing")
      const backendTemplate = fs.readFileSync(backendTemplatePath, "utf8")

      const publishableKey = "pk_" + rndHex(32)
      const keyId = "apk_" + rndHex(16)
      const keySql = `INSERT INTO api_key(id,token,salt,redacted,title,type,created_by) VALUES ('${keyId}','${publishableKey}','','pk_…','Storefront','publishable','installer');
        INSERT INTO publishable_api_key_sales_channel(id,publishable_key_id,sales_channel_id)
        SELECT 'pksc_' || gen_random_uuid(), '${keyId}', id FROM sales_channel WHERE deleted_at IS NULL;`
      const keyResult = await run("psql", psqlArgs(cfg,cfg.dbUser,cfg.dbPass,cfg.dbName,["-1","-v","ON_ERROR_STOP=1"]), {env:{PGPASSWORD:cfg.dbPass},input:keySql})
      if (keyResult.code !== 0) throw new Error("ساخت کلید عمومی فروشگاه ناموفق بود")
      const jwt = rndHex(32), cookie = rndHex(32), mfa = rndHex(32), reval = rndHex(32)
      const dbUrl = `postgres://${encodeURIComponent(cfg.dbUser)}:${encodeURIComponent(cfg.dbPass)}@${cfg.dbHost}:${cfg.dbPort}/${encodeURIComponent(cfg.dbName)}`
      const storeCors = [cfg.siteOrigin, ...(cfg.adminDomain ? [cfg.adminOrigin] : []), "http://localhost:" + cfg.storefrontPort, "http://127.0.0.1:" + cfg.storefrontPort].join(",")
      const adminCors = [cfg.adminOrigin, "http://localhost:" + cfg.adminPort, "http://127.0.0.1:" + cfg.adminPort].join(",")
      const authCors = [cfg.siteOrigin, cfg.adminOrigin, "http://localhost:" + cfg.storefrontPort, "http://127.0.0.1:" + cfg.storefrontPort, "http://localhost:" + cfg.adminPort, "http://127.0.0.1:" + cfg.adminPort].join(",")

      // build backend env from template overriding keys
      const overrides = {
        NODE_ENV: cfg.mode === "production" ? "production" : "development",
        DATABASE_URL: dbUrl,
        HOST: serviceHost,
        STORE_CORS: storeCors,
        ADMIN_CORS: adminCors,
        AUTH_CORS: authCors,
        STOREFRONT_URL: cfg.siteUrl,
        MEDUSA_BACKEND_URL: cfg.backendUrl,
        TELEGRAM_SECRETS_KEY: rndHex(32),
        RELAY_SECRET: rndHex(32),
        STOREFRONT_REVALIDATE_URL: cfg.siteUrl.replace(/\/$/, "") + "/api/revalidate",
        CONTENT_REVALIDATE_SECRET: reval,
        MEDIA_PUBLIC_BASE: cfg.backendUrl,
        JWT_SECRET: jwt,
        COOKIE_SECRET: cookie,
        AUTH_MFA_ENCRYPTION_KEY: mfa,
        MEDUSA_ADMIN_ONBOARDING_NEXTJS_DIRECTORY: path.join(ROOT, "apps", "admin"),
      }
      let backendEnv = backendTemplate
      // remove HOST if duplicate? just set
      for (const [k, v] of Object.entries(overrides)) {
        const re = new RegExp(`^${k}=.*$`, "m")
        if (re.test(backendEnv)) backendEnv = backendEnv.replace(re, `${k}=${v}`)
        else backendEnv += `\n${k}=${v}`
      }
      // ensure HOST present
      if (!/^HOST=/m.test(backendEnv)) backendEnv += `\nHOST=127.0.0.1`
      fs.writeFileSync(backendEnvPath, backendEnv, { mode: 0o600 })
      fs.chmodSync(backendEnvPath, 0o600)
      emitLog(hooks, "wrote " + backendEnvPath)

      // Admin/storefront examples contain placeholders only, never private seed values.
      let adminTemplate = fs.readFileSync(path.join(SOURCE_ROOT, "apps", "admin", ".env.example"), "utf8")
      adminTemplate = adminTemplate.replace(/^VITE_MEDUSA_BACKEND_URL=.*$/m, `VITE_MEDUSA_BACKEND_URL=${cfg.backendUrl}`)
      if (publishableKey) adminTemplate = adminTemplate.replace(/^VITE_MEDUSA_PUBLISHABLE_KEY=.*$/m, `VITE_MEDUSA_PUBLISHABLE_KEY=${publishableKey}`)
      adminTemplate = adminTemplate.replace(/^VITE_STOREFRONT_URL=.*$/m, `VITE_STOREFRONT_URL=${cfg.siteUrl}`)
      if (/^VITE_MEDUSA_PUBLIC_BASE=/m.test(adminTemplate)) adminTemplate = adminTemplate.replace(/^VITE_MEDUSA_PUBLIC_BASE=.*$/m, `VITE_MEDUSA_PUBLIC_BASE=${cfg.backendUrl}`)
      else adminTemplate += `\nVITE_MEDUSA_PUBLIC_BASE=${cfg.backendUrl}`
      fs.writeFileSync(adminEnvPath, adminTemplate, { mode: 0o600 })
      fs.chmodSync(adminEnvPath, 0o600)

      // storefront env
      let sfTemplate = fs.readFileSync(path.join(SOURCE_ROOT, "apps", "storefront", ".env.example"), "utf8")
      if (publishableKey) sfTemplate = sfTemplate.replace(/^NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY=.*$/m, `NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY=${publishableKey}`)
      sfTemplate = sfTemplate.replace(/^NEXT_PUBLIC_MEDUSA_BACKEND_URL=.*$/m, `NEXT_PUBLIC_MEDUSA_BACKEND_URL=${cfg.backendUrl}`)
      sfTemplate = sfTemplate.replace(/^NEXT_PUBLIC_BASE_URL=.*$/m, `NEXT_PUBLIC_BASE_URL=${cfg.siteUrl}`)
      // NODE_ENV
      sfTemplate = sfTemplate.replace(/^NODE_ENV=.*$/m, `NODE_ENV=${cfg.mode === "production" ? "production" : "development"}`)
      // content revalidate secret
      if (/^CONTENT_REVALIDATE_SECRET=/m.test(sfTemplate)) sfTemplate = sfTemplate.replace(/^CONTENT_REVALIDATE_SECRET=.*$/m, `CONTENT_REVALIDATE_SECRET=${reval}`)
      else sfTemplate += `\nCONTENT_REVALIDATE_SECRET=${reval}`
      // MEDUSA_BACKEND_URL (server side)
      if (/^MEDUSA_BACKEND_URL=/m.test(sfTemplate)) sfTemplate = sfTemplate.replace(/^MEDUSA_BACKEND_URL=.*$/m, `MEDUSA_BACKEND_URL=http://127.0.0.1:${cfg.backendPort}`)
      fs.writeFileSync(storefrontEnvPath, sfTemplate, { mode: 0o600 })
      fs.chmodSync(storefrontEnvPath, 0o600)

      // runtime.conf
      const runtimeConf = `MODE=${cfg.mode}\nBACKEND_PORT=${cfg.backendPort}\nSTOREFRONT_PORT=${cfg.storefrontPort}\nADMIN_PORT=${cfg.adminPort}\n`
      fs.writeFileSync(path.join(ROOT, "deploy", "runtime.conf"), runtimeConf)

      // state.json (no secrets)
      const state = {
        installedAt: new Date().toISOString(),
        installId,
        mode: cfg.mode,
        dir: ROOT,
        dbName: cfg.dbName,
        dbUser: cfg.dbUser,
        managedDatabase: !!process.env.ATICO_PG_ADMIN_PASSWORD,
        urls: { site: cfg.siteUrl, backend: cfg.backendUrl, admin: cfg.adminUrl },
        seed: cfg.seed,
        domain: cfg.domain || null,
        adminDomain: cfg.adminDomain || null,
        hostNginx: hostNginx && !!cfg.domain,
        https: !!cfg.https,
        storeName: cfg.storeName,
      }
      fs.mkdirSync(path.join(ROOT, "deploy", "installer"), { recursive: true })
      fs.writeFileSync(path.join(ROOT, "deploy", "installer", "state.json"), JSON.stringify(state, null, 2))

      return { ok: true, publishableKey }
    })

    // 6. build if production
    if (cfg.mode === "production") {
      await step("build-backend", async () => {
        const r = await run("npm", ["run", "build", "--workspace", "@dtc/backend"], { cwd: ROOT, hooks })
        if (r.code !== 0) throw new Error("backend build failed")
        const built = path.join(ROOT,"apps/backend/.medusa/server")
        fs.symlinkSync("../../.env",path.join(built,".env"))
        fs.symlinkSync("../../static",path.join(built,"static"))
        const started = await run("bash",[path.join(ROOT,"deploy/start-services.sh"),"--backend-only"],{cwd:ROOT,hooks})
        if (started.code !== 0) throw new Error("Backend failed to start before storefront build")
        return { ok: true }
      })
      await step("build-storefront", async () => {
        const r = await run("npm", ["run", "build", "--workspace", "@dtc/storefront"], { cwd: ROOT, hooks })
        if (r.code !== 0) throw new Error("storefront build failed")
        return { ok: true }
      })
      await step("build-admin", async () => {
        const r = await run("npm", ["run", "build", "--workspace", "react-vite-tailwind"], { cwd: ROOT, hooks })
        if (r.code !== 0) throw new Error("admin build failed")
        return { ok: true }
      })
    }

    // 7. set admin password
    await step("admin-user", async () => {
        const mu = await run(process.execPath, [path.join(ROOT, "deploy/installer/create-admin-user.mjs")], {
          cwd: path.join(ROOT, cfg.mode === "production" ? "apps/backend/.medusa/server" : "apps/backend"),
          env: {
            DATABASE_URL: `postgres://${encodeURIComponent(cfg.dbUser)}:${encodeURIComponent(cfg.dbPass)}@${cfg.dbHost}:${cfg.dbPort}/${encodeURIComponent(cfg.dbName)}`,
            INSTALL_ADMIN_EMAIL: cfg.adminEmail,
            INSTALL_ADMIN_PASSWORD: cfg.adminPass,
          },
          hooks,
        })
        if (mu.code !== 0) throw new Error("medusa user create failed: " + (mu.stderr || mu.stdout).slice(-500))
      return { ok: true }
    })

    // 8. start services
    await step("start-services", async () => {
      const modeFlag = cfg.mode === "dev" ? "--dev" : ""
      const args = modeFlag ? ["--dev"] : []
      const r = await run("bash", [path.join(ROOT, "deploy", "start-services.sh"), ...args], { cwd: ROOT, hooks })
      if (r.code !== 0) throw new Error("start services failed")
      return { ok: true }
    })

    // 8b. reverse proxy + optional HTTPS when a domain is configured
    await step("domain", async () => {
      if (!cfg.domain) { emitLog(hooks, "No domain configured; skipping reverse proxy."); return { ok: true } }
      const asRoot = typeof process.getuid === "function" && process.getuid() === 0
      const priv = (cmd, args, opts = {}) => run(asRoot ? cmd : "sudo", asRoot ? args : ["-n", "--", cmd, ...args], { hooks, ...opts })
      const confName = `atico-market-${cfg.domain.replace(/[^a-z0-9.-]/gi, "_")}.conf`
      const confPath = `/etc/nginx/conf.d/${confName}`
      const proxyHeaders = [
        "proxy_http_version 1.1;",
        "proxy_set_header Host $host;",
        "proxy_set_header X-Real-IP $remote_addr;",
        "proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;",
        `proxy_set_header X-Forwarded-Proto ${hostNginx ? "$http_x_forwarded_proto" : "$scheme"};`,
        "proxy_set_header Upgrade $http_upgrade;",
        'proxy_set_header Connection "upgrade";',
      ].join("\n        ")
      const panelPath = "/atico-secure-2026"
      const panelRoutes = `    location = ${panelPath} { return 301 ${panelPath}/; }
    location ${panelPath}/ {
        proxy_pass http://127.0.0.1:${cfg.adminPort};
        ${proxyHeaders}
    }`
      let conf = `# Managed by Atico Market installer
# Installation: ${installId}
server {
    listen 80;
    listen [::]:80;
    server_name ${cfg.domain};
    client_max_body_size 100m;

${cfg.adminDomain ? `    location = ${panelPath} { return 404; }
    location ${panelPath}/ { return 404; }` : panelRoutes}
    location ~ ^/(store|admin|auth|payment|torob_api|static|uploads)/ {
        proxy_pass http://127.0.0.1:${cfg.backendPort};
        ${proxyHeaders}
    }
    location = /health {
        proxy_pass http://127.0.0.1:${cfg.backendPort};
        ${proxyHeaders}
    }
    location / {
        proxy_pass http://127.0.0.1:${cfg.storefrontPort};
        ${proxyHeaders}
    }
}
`
      if (cfg.adminDomain) {
        conf += `server {
    listen 80;
    listen [::]:80;
    server_name ${cfg.adminDomain};
    absolute_redirect off;

    location = / { return 302 ${panelPath}/; }
${panelRoutes}
    location / { return 404; }
}
`
      }
      // Create a new config exclusively, keeping any existing virtual host intact.
      const cp = await priv("/bin/sh", ["-c", 'umask 022; set -C; cat > "$1"', "atico-nginx", confPath], { input: conf })
      if (cp.code !== 0) throw new Error("نوشتن تنظیمات وب‌سرور ناموفق بود: " + (cp.stderr || cp.stdout).slice(-300))
      const nginxBin = binPath("nginx")
      const ntest = await priv(nginxBin, ["-t"])
      if (ntest.code !== 0 || (ntest.stderr || "").includes("conflicting server name")) { await priv("rm", ["-f", confPath]); throw new Error("تنظیمات وب‌سرور نامعتبر بود: " + (ntest.stderr || ntest.stdout).slice(-300)) }
      let rel = await priv("systemctl", ["reload", "nginx"])
      if (rel.code !== 0) rel = await priv(nginxBin, ["-s", "reload"])
      if (rel.code !== 0) rel = container ? await priv(nginxBin, []) : await priv("systemctl", ["start", "nginx"])
      if (rel.code !== 0) throw new Error("اجرای وب‌سرور ناموفق بود: " + (rel.stderr || rel.stdout).slice(-300))
      emitLog(hooks, `reverse proxy configured for ${cfg.domain}`)
      if (hostNginx) {
        await requestHostNginx(cfg, installId)
      } else if (cfg.https) {
        const names = cfg.adminDomain ? ["-d", cfg.domain, "-d", cfg.adminDomain] : ["-d", cfg.domain]
        const cb = await priv(binPath("certbot"), ["--nginx", ...names, "--non-interactive", "--agree-tos", "--redirect", "-m", cfg.adminEmail, "--cert-name", `atico-market-${installId}`])
        if (cb.code !== 0) throw new Error("گرفتن گواهی HTTPS ناموفق بود. مطمئن شو دامنه به IP همین سرور وصل است و پورت ۸۰ باز است؛ یا گزینهٔ HTTPS را خاموش کن. " + (cb.stderr || cb.stdout).slice(-300))
        emitLog(hooks, `HTTPS certificate installed for ${cfg.domain}`)
      }
      return { ok: true }
    })

    // 9. verify
    await step("verify", async () => {
      // backend health
      const hc = await fetchWithRetry(`http://127.0.0.1:${cfg.backendPort}/health`, 30)
      if (!hc) throw new Error("backend health not ready")
      if (cfg.seed) {
        const env = fs.readFileSync(path.join(ROOT,"apps/storefront/.env.local"),"utf8")
        const key = env.match(/^NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY=(.+)$/m)?.[1]?.trim()
        const response = await fetch(`http://127.0.0.1:${cfg.backendPort}/store/products?limit=1`, {
          headers:{"x-publishable-api-key":key || ""},signal:AbortSignal.timeout(10000)
        })
        if (!response.ok || !(await response.json()).products?.length) throw new Error("کاتالوگ دمو در API فروشگاه در دسترس نیست")
      }
      // storefront
      const sc = await fetchWithRetry(`http://127.0.0.1:${cfg.storefrontPort}/ir`, 60)
      if (!sc) throw new Error("storefront not ready")
      // admin
      const ac = await fetchWithRetry(`http://127.0.0.1:${cfg.adminPort}/atico-secure-2026/login`, 30)
      if (!ac) throw new Error("admin not ready")
      if (cfg.domain && !hostNginx) {
        const port = cfg.https ? 443 : 80
        for (const [host, url] of [[cfg.domain, `${cfg.siteUrl}/ir`], [cfg.adminDomain || cfg.domain, `${cfg.adminUrl}/login`]]) {
          const probed = spawnSync("curl", ["-fsS", "--noproxy", "*", "--output", "/dev/null", "-m", "12", "--resolve", `${host}:${port}:127.0.0.1`, url], { encoding: "utf8" })
          if (probed.status !== 0) throw new Error(`آدرس ${url} پاسخ نداد. ` + (probed.error?.message || probed.stderr || "").slice(0, 200))
        }
      }
      return { ok: true }
    })

    if (container) {
      const stateHome = process.env.XDG_STATE_HOME
      fs.writeFileSync(path.join(stateHome, "atico-market", "container-ready"), "", { mode: 0o600 })
    }
    return {
      ok: true,
      urls: { site: cfg.siteUrl, backend: cfg.backendUrl, admin: cfg.adminUrl },
      cfg: { dbName: cfg.dbName, dbUser: cfg.dbUser, dir: ROOT },
    }
  } catch (e) {
    return { ok: false, error: redactSecrets(e.message,cfg), steps: steps.map(({name,status})=>({name,status})) }
  }
}

async function requestHostNginx(cfg, installId) {
  const stateDir = path.join(process.env.XDG_STATE_HOME, "atico-market")
  const request = path.join(stateDir, "host-nginx-request")
  const result = path.join(stateDir, `host-nginx-${installId}.result`)
  const fields = [installId, cfg.domain, cfg.adminDomain, cfg.https ? "1" : "0", cfg.adminEmail]
  fs.writeFileSync(request + ".tmp", fields.join("\n") + "\n", { mode: 0o600 })
  fs.renameSync(request + ".tmp", request)
  try {
    for (let attempt = 0; attempt < 900; attempt++) {
      if (fs.existsSync(result)) {
        const reply = fs.readFileSync(result, "utf8").trim()
        if (reply === "ok") return
        throw new Error("انتشار دامنه کامل نشد. " + reply.replace(/^failed\s*/, "").slice(-1200) + " برای ادامه از همین مرحله، --docker --repair-domain را در سرور اجرا کن.")
      }
      if (attempt >= 30 && !fs.existsSync(path.join(stateDir, `host-nginx-${installId}.working`))) {
        throw new Error("درخواست دامنه به فرایند میزبان نرسید. برای ادامه روی همین فروشگاه، --docker --repair-domain را اجرا کن.")
      }
      await new Promise(resolve => setTimeout(resolve, 2000))
    }
    throw new Error("مهلت تنظیم DNS و HTTPS به پایان رسید. با --docker --repair-domain ادامه بده.")
  } finally {
    fs.rmSync(request, { force: true })
    fs.rmSync(result, { force: true })
    fs.rmSync(path.join(stateDir, `host-nginx-${installId}.working`), { force: true })
  }
}

async function fetchWithRetry(url, tries) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { method: "GET", signal: AbortSignal.timeout(6000) })
      if (r.ok) return true
    } catch {}
    await new Promise((r) => setTimeout(r, 2000))
  }
  return false
}
