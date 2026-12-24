#!/usr/bin/env node
import { normalizeConfig, preflight, testDb, install } from "./engine.mjs"
import readline from "node:readline"

const args = process.argv.slice(2)
const cfg = {}
for (let i = 0; i < args.length; i++) {
  const a = args[i]
  if (a.startsWith("--")) {
    const key = a.slice(2)
    const val = args[i + 1] && !args[i + 1].startsWith("--") ? args[++i] : "true"
    cfg[key] = val === "true" ? true : val === "false" ? false : val
  }
}
// map common aliases
if (cfg.mode) cfg.mode = cfg.mode
if (cfg["db-host"]) { cfg.dbHost = cfg["db-host"]; delete cfg["db-host"] }
if (cfg["db-port"]) { cfg.dbPort = Number(cfg["db-port"]); delete cfg["db-port"] }
if (cfg["db-super-user"]) { cfg.dbSuperUser = cfg["db-super-user"]; delete cfg["db-super-user"] }
if (cfg["db-super-pass"]) { cfg.dbSuperPass = cfg["db-super-pass"]; delete cfg["db-super-pass"] }
if (cfg["db-name"]) { cfg.dbName = cfg["db-name"]; delete cfg["db-name"] }
if (cfg["db-user"]) { cfg.dbUser = cfg["db-user"]; delete cfg["db-user"] }
if (cfg["db-pass"]) { cfg.dbPass = cfg["db-pass"]; delete cfg["db-pass"] }
if (cfg["site-url"]) { cfg.siteUrl = cfg["site-url"]; delete cfg["site-url"] }
if (cfg["backend-url"]) { cfg.backendUrl = cfg["backend-url"]; delete cfg["backend-url"] }
if (cfg["admin-url"]) { cfg.adminUrl = cfg["admin-url"]; delete cfg["admin-url"] }
if (cfg["admin-email"]) { cfg.adminEmail = cfg["admin-email"]; delete cfg["admin-email"] }
if (cfg["admin-pass"]) { cfg.adminPass = cfg["admin-pass"]; delete cfg["admin-pass"] }
if (cfg["dir"]) { cfg.dir = cfg.dir; }
if (cfg["seed"] !== undefined) cfg.seed = cfg.seed === true || cfg.seed === "true"

async function main() {
  const ncfg = normalizeConfig(cfg)
  console.log("Preflight...")
  const p = await preflight(ncfg)
  if (!p.ok) { console.error("Preflight failed:", p.errors.join("; ")); process.exit(1) }
  console.log("Preflight OK")
  const t = await testDb(ncfg)
  if (!t.ok) { console.error("DB test failed:", t.error); process.exit(1) }
  console.log("DB OK")
  if (!ncfg.adminPass) {
    // prompt
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
    ncfg.adminPass = await new Promise((res) => rl.question("Admin password (min 8): ", (a) => { rl.close(); res(a) }))
  }
  const r = await install(ncfg, {
    onStep: (s) => console.log(`[${s.status}] ${s.name}` + (s.detail ? " - " + s.detail : "")),
    onLog: (l) => console.log(l),
  })
  if (!r.ok) { console.error("INSTALL FAILED:", r.error); process.exit(1) }
  console.log("INSTALL OK")
  console.log(JSON.stringify(r.urls, null, 2))
}
main().catch((e) => { console.error(e); process.exit(1) })
