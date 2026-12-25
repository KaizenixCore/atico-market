import assert from "node:assert/strict"
import { execFileSync, spawn } from "node:child_process"
import { randomBytes } from "node:crypto"
import { request as httpRequest } from "node:http"
import { setTimeout as sleep } from "node:timers/promises"

const publicMode = process.env.ATICO_TEST_PUBLIC === "1"
const hostNginx = process.env.ATICO_TEST_HOST_NGINX === "1"
const origin = "http://127.0.0.1:8787"
const docker = (...args) => execFileSync("docker", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
let token
const completed = new Set()

async function until(description, check, timeout = 60_000) {
  const end = Date.now() + timeout
  while (Date.now() < end) {
    const value = await check()
    if (value) return value
    await sleep(1000)
  }
  throw new Error("Timed out: " + description)
}

async function api(endpoint, body) {
  const response = await fetch(origin + "/api/" + endpoint, {
    method: body === undefined ? "GET" : "POST",
    headers: { "X-Atico-Session": token, Origin: origin, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  })
  const data = await response.json()
  assert.ok(response.ok, JSON.stringify(data))
  return data
}

async function wizard(readLog) {
  token = await until("wizard session", () => readLog().match(/wizard at http:\/\/127\.0\.0\.1:8787\/#([a-f0-9]{64})/)?.[1], hostNginx ? 240_000 : 60_000)
  const html = await (await fetch(origin)).text()
  assert.match(html, /آتیکو مارکت/)
  assert.equal((await fetch(origin + "/api/info")).status, 403)
}

async function verifyServices() {
  for (const address of ["9000/health", "8000/ir", "3001/atico-secure-2026/login"]) {
    await until(address, async () => {
      try { return (await fetch("http://127.0.0.1:" + address, { signal: AbortSignal.timeout(5000) })).ok }
      catch { return false }
    }, 240_000)
  }
}

await wizard(() => {
  try { return docker("compose", "logs", "--no-log-prefix", "shop") }
  catch { return "" }
})
await api("prepare", {})
await until("PostgreSQL", async () => {
  const info = await api("prepare")
  if (info.state === "failed") throw new Error(info.log.join("\n"))
  return info.state === "ready"
}, 120_000)

const { defaults, domain, publicDocker } = await api("info")
assert.equal(publicDocker, publicMode)
assert.equal(domain.available, publicMode)
const adminEmail = "smoke@example.test"
const adminPass = randomBytes(22).toString("hex")
const config = { ...defaults, adminEmail, adminPass }
if (publicMode) Object.assign(config, { domain: "shop.atico.test", adminDomain: "panel.atico.test", https: false })
const preflight = await api("check", config)
assert.equal(preflight.ok, true, JSON.stringify(preflight.errors))
if (publicMode) assert.equal(preflight.cfg.adminUrl, "http://panel.atico.test/atico-secure-2026")
await api("install", config)
await until("production build and catalog verification", async () => {
  const progress = await api("progress")
  for (const step of progress.steps) {
    if (step.status === "done" && !completed.has(step.name)) {
      console.log("Completed " + step.name)
      completed.add(step.name)
    }
  }
  if (hostNginx && progress.result && !progress.result.ok && progress.result.error.includes("پاسخ عمومی")) {
    assert.ok(completed.has("start-services"))
    return true
  }
  if (progress.result && !progress.result.ok) throw new Error(progress.result.error + "\n" + progress.log.join("\n"))
  return progress.result?.ok
}, 1_080_000)
if (hostNginx) {
  assert.equal((await api("progress")).result.ok, false, "incorrect CDN route must fail")
  execFileSync("sudo", ["rm", "/etc/nginx/conf.d/ci-edge.conf"])
  execFileSync("sudo", ["nginx", "-s", "reload"])
  execFileSync("sudo", ["--preserve-env=ATICO_HTTP_PORT,ATICO_HTTPS_PORT,ATICO_PROXY_PORT",
    "bash", "docker.sh", "install", "--repair-domain"], {stdio: "inherit"})
  console.log("Recovered existing installation after a domain failure")
} else {
  await api("finish", {})
}
await verifyServices()
const login = await fetch("http://127.0.0.1:9000/auth/user/emailpass", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email: adminEmail, password: adminPass }),
})
assert.ok(login.ok, "Admin login failed")
assert.ok((await login.json()).token)
// The shop container must come back automatically after a server reboot.
const containerId = docker("compose", "ps", "-q", "shop").trim()
assert.equal(docker("inspect", "-f", "{{.HostConfig.RestartPolicy.Name}}", containerId).trim(), "unless-stopped")

docker("compose", "restart", "shop")
await verifyServices()
console.log("Service and database survived a restart")
if (publicMode) {
  await verifyDomain()
}

async function verifyDomain() {
  const address = "http://127.0.0.1:" + (process.env.ATICO_HTTP_PORT || "80")
  function request(host, route, { method = "GET", headers = {}, body } = {}) {
    // Use the HTTP client so the exact virtual-host header reaches Nginx.
    return new Promise((resolve, reject) => {
      const req = httpRequest(address + route, {
        method, headers: { Host: host, ...headers }, signal: AbortSignal.timeout(5000),
      }, res => {
        let responseBody = ""
        if (body) res.setEncoding("utf8").on("data", chunk => { responseBody += chunk })
        res.on("error", reject)
        res.on("end", () => resolve({
          status: res.statusCode,
          ok: res.statusCode >= 200 && res.statusCode < 300,
          headers: res.headers,
          body: responseBody,
        }))
        res.resume()
      })
      req.on("error", reject)
      req.end(body)
    })
  }
  for (const [host, route] of [
    ["shop.atico.test", "/ir"],
    ["shop.atico.test", "/health"],
    ["panel.atico.test", "/atico-secure-2026/login"],
  ]) {
    await until(`public HTTP routing ${host}${route}`, async () => {
      try { return (await request(host, route)).ok }
      catch { return false }
    })
  }
  const redirect = await request("panel.atico.test", "/", {})
  assert.equal(redirect.headers.location, "/atico-secure-2026/")
  assert.equal((await request("shop.atico.test", "/atico-secure-2026/login")).status, 404)
  const login = await request("shop.atico.test", "/auth/user/emailpass", {
    method: "POST",
    headers: { Origin: "http://panel.atico.test", "Content-Type": "application/json" },
    body: JSON.stringify({ email: adminEmail, password: adminPass }),
  })
  assert.equal(login.headers["access-control-allow-origin"], "http://panel.atico.test")
  assert.ok(login.ok)
  assert.ok(JSON.parse(login.body).token)
}

function verifyVolumesRemoved() {
  assert.equal(docker("volume", "ls", "-q", "--filter", "label=com.docker.compose.project=atico-market").trim(), "")
}

function verifyExistingHostSite() {
  // A reload can close an old keep-alive socket. Probe from a new connection.
  const body = execFileSync("curl", ["-fsS", "--max-time", "5", "--retry", "3", "--retry-all-errors",
    `http://127.0.0.1:${process.env.ATICO_HTTP_PORT}/`], { encoding: "utf8" })
  assert.equal(body, "existing vhost")
}

if (publicMode) {
  if (hostNginx) verifyExistingHostSite()
  const remove = ["docker.sh", "remove", "--public", "--cli", "--confirm"]
  const command = hostNginx ? "sudo" : "bash"
  const args = hostNginx ? ["--preserve-env=ATICO_HTTP_PORT,ATICO_HTTPS_PORT,ATICO_PROXY_PORT", "bash", ...remove] : remove
  const rejected = spawn(command, [...args, "incorrect"], { stdio: "ignore" })
  const invalidExit = await new Promise(resolve => rejected.once("exit", resolve))
  assert.notEqual(invalidExit, 0)
  await verifyServices()
  assert.notEqual(docker("volume", "ls", "-q", "--filter", "label=com.docker.compose.project=atico-market").trim(), "")
  execFileSync(command, [...args, "حذف atico_market"], { stdio: "inherit" })
  if (hostNginx) {
    verifyExistingHostSite()
    const nginx = execFileSync("sudo", ["nginx", "-T"], {encoding: "utf8", stdio: ["ignore", "pipe", "ignore"]})
    assert.doesNotMatch(nginx, /server_name (shop|panel)\.atico\.test;/)
  }
  verifyVolumesRemoved()
  console.log("CLI confirmation, public proxy and volume cleanup passed")
}


if (!publicMode) {
  const preview = execFileSync("bash", ["docker.sh", "remove", "--plan"], { encoding: "utf8" })
  assert.match(preview, /atico_market/)
  await verifyServices()
  const removal = spawn("bash", ["docker.sh", "remove"], { stdio: ["ignore", "pipe", "pipe"] })
  let logs = ""
  for (const stream of [removal.stdout, removal.stderr]) stream.on("data", chunk => { logs += chunk })
  const removed = new Promise((resolve, reject) => {
    removal.once("error", reject)
    removal.once("exit", code => {
      if (code === 0) resolve()
      else reject(new Error("Removal stopped: " + logs.replace(/#[a-f0-9]{64}/g, "#[session]")))
    })
  })
  removed.catch(() => {})
  try {
    await wizard(() => logs)
    const { plan } = await api("removal")
    assert.equal(plan.dbName, "atico_market")
    await api("removal", { confirmation: plan.confirmation })
    await until("volume data cleanup", async () => {
      const { result } = await api("removal")
      if (result && !result.ok) throw new Error(result.error)
      return result?.ok
    })
    await api("finish", {})
    await removed
    verifyVolumesRemoved()
    console.log("Browser removal and Docker volume cleanup completed")
  } finally {
    if (removal.exitCode === null) removal.kill()
  }
}
