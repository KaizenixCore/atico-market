#!/usr/bin/env node
import fs from "node:fs"
import path from "node:path"
import { createRequire } from "node:module"

const email = process.env.INSTALL_ADMIN_EMAIL
const password = process.env.INSTALL_ADMIN_PASSWORD
if (!email || !password) throw new Error("Admin credentials are missing")

// Invoke Medusa's user command in-process so the password stays out of argv and logs.
const require = createRequire(import.meta.url)

// The Medusa CLI registers a TypeScript loader before loading the config.
// Dev installs use medusa-config.ts, so register the same loaders here.
if (!fs.existsSync(path.join(process.cwd(), "medusa-config.js"))) {
  try { require("ts-node").register({ transpileOnly: true }) } catch {}
  try { require("tsconfig-paths").register({}) } catch {}
}

const packageJson = require.resolve("@medusajs/medusa/package.json")
const commandPath = path.join(path.dirname(packageJson), "dist/commands/user.js")
const { default: createUser } = require(commandPath)
await createUser({ directory: process.cwd(), email, password, keepAlive: false })
