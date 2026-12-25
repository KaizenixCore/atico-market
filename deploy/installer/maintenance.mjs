import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { createInterface } from "node:readline/promises"
import { pathToFileURL } from "node:url"
import { MODULE_CATALOG_SQL } from "./module-catalog.mjs"

const id = /^[a-z_][a-z0-9_]{0,62}$/i
const hostname = /^(?=.{1,253}$)[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i
const stateDir = path.resolve(process.env.XDG_STATE_HOME || path.join(os.homedir(), ".local/state"), "atico-market")
const dataDir = path.resolve(process.env.XDG_DATA_HOME || path.join(os.homedir(), ".local/share"), "atico-market/source")
const databaseDir = path.join(stateDir, "db")
const configDir = "/etc/nginx/conf.d"
const owned = file => {
  const stat = fs.lstatSync(file)
  if (stat.isSymbolicLink() || stat.uid !== process.getuid()) throw new Error("مالکیت یا نوع مسیر معتبر نیست: " + file)
}
const within = (dir, root) => dir.startsWith(root + path.sep)

export function findInstallation(dir) {
  const resolved = path.resolve(dir || process.env.ATICO_SOURCE_DIR || (fs.existsSync("deploy/installer/state.json") ? "." : dataDir))
  const root = fs.realpathSync(resolved)
  if (root !== resolved || !within(root, os.homedir()) || root === stateDir || within(root, stateDir) || within(stateDir, root)) {
    // Custom installations outside HOME are permitted only through an explicit
    // path with an installer marker (and can never be a system directory).
    if (root !== resolved || !dir || !/^\/(?:srv|opt|var\/www)\/[^/]+(?:\/.+)?/.test(root) ||
        root === os.homedir() || root === stateDir || within(root, stateDir) || within(stateDir, root)) {
      throw new Error("مسیر نصب ایمن و مشخص نیست.")
    }
  }
  owned(root)
  const marker = path.join(root, "deploy/installer/state.json")
  const envFile = path.join(root, "apps/backend/.env")
  for (const file of [marker, envFile]) {
    if (fs.realpathSync(file) !== file) throw new Error("فایل ثبت نصب یا تنظیمات جابه‌جا شده است.")
    owned(file)
  }
  const state = JSON.parse(fs.readFileSync(marker, "utf8"))
  const value = fs.readFileSync(envFile, "utf8").match(/^DATABASE_URL=([^\r\n]+)$/m)?.[1]?.trim()
  const url = new URL(value?.replace(/^["']|["']$/g, "") || "invalid:")
  if (state.dir !== root || !state.installedAt || !id.test(state.dbName || "") || !id.test(state.dbUser || "") ||
      state.dbUser.toLowerCase() === "postgres" || !["postgres:", "postgresql:"].includes(url.protocol) ||
      decodeURIComponent(url.username) !== state.dbUser || decodeURIComponent(url.pathname.slice(1)) !== state.dbName) {
    throw new Error("مشخصات دیتابیس با پروندهٔ نصب مطابقت ندارد.")
  }
  if ([state.domain, state.adminDomain].some(name => name && !hostname.test(name))) throw new Error("دامنهٔ ثبت‌شده نامعتبر است.")
  return { root, state, url }
}

function call(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: "utf8", cwd: os.homedir(), timeout: 35_000, ...options })
  if (result.status !== 0) throw new Error(`${command}: ${result.error?.message || result.stderr?.trim() || "عملیات ناموفق بود"}`)
  return result.stdout?.trim() ?? ""
}

function postgresTools() {
  const version = fs.readFileSync(path.join(databaseDir, "PG_VERSION"), "utf8").trim()
  const dirs = [...(process.env.PATH || "").split(path.delimiter),
    `/usr/lib/postgresql/${version}/bin`, `/usr/lib/postgresql${version}/bin`,
    "/usr/lib/postgresql/bin", `/usr/pgsql-${version}/bin`, `/opt/homebrew/opt/postgresql@${version}/bin`, `/usr/local/opt/postgresql@${version}/bin`]
  for (const dir of dirs.filter(Boolean)) {
    const ctl = path.join(dir, "pg_ctl")
    const psql = path.join(dir, "psql")
    if (fs.existsSync(ctl) && fs.existsSync(psql) && spawnSync(ctl, ["--version"], { encoding: "utf8" }).stdout?.match(/PostgreSQL\) (\d+)/)?.[1] === version) {
      return { ctl, psql }
    }
  }
  throw new Error(`ابزار PostgreSQL ${version} برای بررسی کلاستر موجود لازم است.`)
}

function query(url, sql, psql = "psql") {
  return call(psql, ["-X", "-w", "-v", "ON_ERROR_STOP=1", "-At", "-h", url.hostname, "-p", url.port || "5432",
    "-U", decodeURIComponent(url.username), "-d", decodeURIComponent(url.pathname.slice(1))], {
    input: sql, env: { ...process.env, PGCONNECT_TIMEOUT: "5", PGPASSWORD: decodeURIComponent(url.password) },
  })
}

export function repairModules(installation) {
  const tools = fs.existsSync(path.join(databaseDir, "PG_VERSION")) ? postgresTools() : null
  return query(installation.url, MODULE_CATALOG_SQL, tools?.psql)
}

function nginxConfig(installation) {
  if (!installation.state.domain) return null
  const domain = installation.state.domain
  const config = path.join(configDir, `atico-market-${domain}.conf`)
  if (!fs.existsSync(config)) return null
  const body = fs.readFileSync(config, "utf8")
  if (fs.lstatSync(config).isSymbolicLink() || !body.startsWith("# Managed by Atico Market installer\n") ||
      !body.split("\n").some(line => line.trim() === `server_name ${domain};`)) {
    throw new Error("مالکیت فایل دامنه برای این فروشگاه تأیید نشد.")
  }
  if (installation.state.installId) {
    if (!body.split("\n").includes(`# Installation: ${installation.state.installId}`)) {
      throw new Error("فایل دامنه به این نصب تعلق ندارد.")
    }
  } else {
    const runtime = fs.readFileSync(path.join(installation.root, "deploy/runtime.conf"), "utf8")
    const ports = [...runtime.matchAll(/^(?:BACKEND|STOREFRONT|ADMIN)_PORT=(\d+)$/gm)].map(match => match[1])
    if (ports.length !== 3 || !ports.every(port => body.includes(`proxy_pass http://127.0.0.1:${port};`))) {
      throw new Error("پورت‌های دامنه با این نصب تطابق ندارند.")
    }
  }
  return config
}

function assertNoMounts(root) {
  if (process.platform !== "linux") return
  const lines = fs.readFileSync("/proc/self/mountinfo", "utf8").split("\n")
  for (const line of lines) {
    const target = line.split(" ")[4]?.replace(/\\([0-7]{3})/g, (_, octal) => String.fromCharCode(parseInt(octal, 8)))
    if (target === root || (target && within(target, root))) {
      throw new Error("این پوشه یا یکی از زیرفولدرهای آن محل اتصال یک دیسک است: " + target)
    }
  }
}

export function removalPlan(installation) {
  const { root, state, url } = installation
  if (url.hostname !== "127.0.0.1" || state.managedDatabase === false || !fs.existsSync(path.join(databaseDir, "PG_VERSION"))) {
    throw new Error("این نصب به دیتابیس بیرونی یا کلاستر تأییدنشده متصل است. برای حذف ایمن، مدیر دیتابیس باید آن را جداگانه بررسی کند.")
  }
  if (fs.realpathSync(databaseDir) !== databaseDir) throw new Error("مسیر کلاستر PostgreSQL تغییر کرده است.")
  owned(databaseDir)
  assertNoMounts(root)
  assertNoMounts(databaseDir)
  const installId = state.installId
  const certificate = !state.hostNginx && state.https && /^[a-f0-9]{24}$/.test(installId || "") ? `atico-market-${installId}` : null
  return {
    store: state.storeName || "آتیکو مارکت", root, dbName: state.dbName, dbUser: state.dbUser,
    domain: state.domain, config: nginxConfig(installation), certificate,
    hostNginxId: state.hostNginx && /^[a-f0-9]{24}$/.test(installId || "") ? installId : null,
    confirmation: `حذف ${state.dbName}`,
  }
}

function managedDatabase(installation) {
  const { ctl, psql } = postgresTools()
  const port = installation.url.port || "5432"
  const passwordFile = path.join(stateDir, "postgres.password")
  owned(passwordFile)
  if (spawnSync(ctl, ["-D", databaseDir, "status"]).status !== 0) {
    call(ctl, ["-D", databaseDir, "-l", path.join(stateDir, "postgres.log"), "-o", `-h 127.0.0.1 -p ${port} -c unix_socket_directories=''`, "-w", "start"])
  }
  const admin = new URL(installation.url)
  admin.username = "postgres"
  admin.password = fs.readFileSync(passwordFile, "utf8").trim()
  admin.pathname = "/postgres"
  const execute = sql => query(admin, sql, psql)
  if (execute("SHOW data_directory;") !== databaseDir) throw new Error("دیتابیس روی کلاستر مورد انتظار پاسخ نداد؛ حذف متوقف شد.")
  const { dbName, dbUser } = installation.state
  const owner = execute(`SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname='${dbName}';`)
  if (owner && owner !== dbUser) throw new Error("مالک دیتابیس با پروندهٔ نصب مطابقت ندارد.")
  return { execute, ctl }
}

function belongsTo(pid, root) {
  let cwd
  try {
    cwd = process.platform === "linux" ? fs.readlinkSync(`/proc/${pid}/cwd`)
      : call("lsof", ["-a", "-p", String(pid), "-d", "cwd", "-Fn"]).split("\n").find(line => line.startsWith("n"))?.slice(1)
  } catch { return false }
  return cwd === root || (cwd && within(cwd, root))
}

async function stopServices(root) {
  for (const name of ["admin", "storefront", "backend"]) {
    const file = path.join(root, "deploy/run", name + ".pid")
    if (!fs.existsSync(file)) continue
    const pid = Number(fs.readFileSync(file, "utf8").trim())
    if (!Number.isSafeInteger(pid) || pid <= 1 || !belongsTo(pid, root)) continue
    const pgid = Number(call("ps", ["-o", "pgid=", "-p", String(pid)]))
    const target = pgid === pid ? -pid : pid
    try { process.kill(target, "SIGTERM") } catch (error) { if (error.code !== "ESRCH") throw error }
    for (let attempt = 0; attempt < 30 && belongsTo(pid, root); attempt++) await new Promise(resolve => setTimeout(resolve, 200))
    if (belongsTo(pid, root)) throw new Error(`سرویس ${name} هنوز فعال است؛ حذف متوقف شد.`)
  }
}

const nginx = () => ["/usr/sbin/nginx", "/sbin/nginx", "/usr/local/sbin/nginx"].find(file => fs.existsSync(file)) || "nginx"
const elevated = (...args) => call("sudo", ["-n", ...args])

function removeCertificate(name) {
  const renewal = `/etc/letsencrypt/renewal/${name}.conf`
  if (spawnSync("sudo", ["-n", "test", "-f", renewal]).status !== 0) return
  const configs = elevated(nginx(), "-T")
  if (configs.includes(`/etc/letsencrypt/live/${name}/`)) {
    throw new Error("گواهی در تنظیمات دیگری استفاده می‌شود و قابل حذف خودکار نیست.")
  }
  elevated("certbot", "delete", "--non-interactive", "--cert-name", name)
}

function removeProxy(config) {
  const backup = config + ".atico-removing"
  if (fs.existsSync(backup)) throw new Error("نسخهٔ موقت تنظیمات دامنه موجود است: " + backup)
  elevated("mv", "--", config, backup)
  try {
    elevated(nginx(), "-t")
    try { elevated("systemctl", "reload", "nginx") }
    catch { elevated(nginx(), "-s", "reload") }
  } catch (error) {
    elevated("mv", "--", backup, config)
    throw error
  }
  elevated("rm", "--", backup)
}

function assertDatabaseRole(database, plan) {
  const shared = database.execute(`
    SELECT EXISTS (
      SELECT FROM pg_shdepend s JOIN pg_roles r ON r.oid=s.refobjid
      WHERE r.rolname='${plan.dbUser}' AND s.refclassid='pg_authid'::regclass
        AND NOT (s.dbid=COALESCE((SELECT oid FROM pg_database WHERE datname='${plan.dbName}'), 0) AND s.dbid<>0)
        AND NOT (s.classid='pg_database'::regclass AND s.objid=(SELECT oid FROM pg_database WHERE datname='${plan.dbName}'))
    );`)
  if (shared === "t") throw new Error("کاربر دیتابیس در بیرون از فروشگاه وابستگی دارد؛ حذف متوقف شد.")
}

export async function removeStore(installation, confirmation, onStep = () => {}) {
  const plan = removalPlan(installation)
  if (confirmation !== plan.confirmation) throw new Error("عبارت تأیید درست نیست.")
  const lock = path.join(stateDir, `remove-${createHash("sha256").update(plan.root).digest("hex").slice(0, 16)}.lock`)
  const fd = fs.openSync(lock, "wx", 0o600)
  const step = async (key, action) => {
    onStep(key, "running")
    try { onStep(key, "done", await action()) }
    catch (error) { onStep(key, "failed", error.message); throw error }
  }
  try {
    let database
    await step("verify", () => {
      if (plan.config || plan.certificate) elevated("true")
      database = managedDatabase(installation)
      assertDatabaseRole(database, plan)
    })
    await step("services", () => stopServices(plan.root))
    await step("domain", () => {
      if (plan.config) removeProxy(plan.config)
      if (plan.certificate) removeCertificate(plan.certificate)
      if (plan.config && installation.state.https && !plan.certificate && !plan.hostNginxId) {
        return "مسیر دامنه برداشته شد. گواهی نصب قدیمی به دلیل نامشخص بودن مالکیت حفظ شد."
      }
      return plan.config || plan.certificate ? "پیکربندی اختصاصی دامنه بررسی و پاک‌سازی شد." : "پیکربندی اختصاصی دامنه پیدا نشد."
    })
    await step("database", () => {
      assertDatabaseRole(database, plan)
      database.execute(`DROP DATABASE IF EXISTS "${plan.dbName}" WITH (FORCE);\nDROP ROLE IF EXISTS "${plan.dbUser}";`)
    })
    await step("files", () => {
      const shared = database.execute("SELECT EXISTS (SELECT FROM pg_database WHERE datname NOT IN ('postgres','template0','template1')) OR EXISTS (SELECT FROM pg_roles WHERE rolname <> 'postgres' AND rolname NOT LIKE 'pg_%');")
      if (shared !== "t") call(database.ctl, ["-D", databaseDir, "-m", "fast", "-w", "stop"])
      fs.rmSync(plan.root, { recursive: true })
      if (shared === "t") return "فایل‌های فروشگاه حذف شدند. کلاستر مشترک PostgreSQL باقی ماند."
      fs.rmSync(databaseDir, { recursive: true })
      for (const name of ["postgres.password", "postgres.log"]) fs.rmSync(path.join(stateDir, name), { force: true })
      return "فایل‌های فروشگاه و کلاستر خالی PostgreSQL حذف شدند."
    })
  } finally {
    fs.closeSync(fd)
    fs.unlinkSync(lock)
    if (fs.readdirSync(stateDir).length === 0) fs.rmdirSync(stateDir)
  }
}

export const REMOVAL_STEPS = {
  verify: "تطبیق نصب و دیتابیس",
  services: "توقف سرویس‌های فروشگاه",
  domain: "پاک‌سازی تنظیمات دامنه",
  database: "حذف دیتابیس و کاربر فروشگاه",
  files: "حذف فایل‌ها و بررسی کلاستر",
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [mode, dir, supplied] = process.argv.slice(2)
    const installation = findInstallation(dir)
    if (mode === "worker" && process.send) {
      const { confirmation } = await new Promise(resolve => process.once("message", resolve))
      await removeStore(installation, confirmation, (key, status, detail) => process.send({ key, status, detail }))
      process.send({ result: { ok: true } })
      process.disconnect()
    } else if (mode === "repair") {
      repairModules(installation)
      console.log("ماژول‌های پایه بررسی و موارد غایب ثبت شدند.")
    } else {
      const plan = removalPlan(installation)
      console.log(JSON.stringify(plan, null, 2))
      if (mode === "authorize" && (plan.config || plan.certificate)) call("sudo", ["-v"], { stdio: "inherit" })
      if (mode === "cli") {
        let confirmation = supplied
        if (!confirmation) {
          if (!process.stdin.isTTY) throw new Error("برای اجرای غیرتعاملی از --confirm با عبارت ثبت‌شده استفاده کن.")
          const prompt = createInterface({ input: process.stdin, output: process.stdout })
          try { confirmation = await prompt.question(`برای حذف دائمی «${plan.confirmation}» را وارد کن: `) } finally { prompt.close() }
        }
        if (confirmation !== plan.confirmation) throw new Error("عبارت تأیید درست نیست.")
        if (plan.config || plan.certificate) call("sudo", ["-v"], { stdio: "inherit" })
        await removeStore(installation, confirmation, (step, status, detail) => console.log(`[${status}] ${REMOVAL_STEPS[step]}${detail ? " — " + detail : ""}`))
      }
    }
  } catch (error) {
    if (process.send) {
      process.send({ result: { ok: false, error: error.message } })
      process.disconnect()
    } else console.error(error.message)
    process.exitCode = 1
  }
}
