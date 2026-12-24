#!/usr/bin/env node
/**
 * Atico admin panel static server (production).
 *
 * Serves the built admin SPA (apps/admin/dist) under /atico-secure-2026/
 * on 127.0.0.1 only, with security headers. This replaces the old
 * nginx-strip setup so the panel works standalone after installation.
 *
 * Usage: node deploy/serve-admin.mjs [--port 3001] [--host 127.0.0.1]
 *        [--base /atico-secure-2026] [--dist apps/admin/dist] [--backend URL]
 */
import http from "node:http"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, "..")

function readArg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`)
  if (i !== -1 && process.argv[i + 1]) return process.argv[i + 1]
  return fallback
}

function readAdminBackendUrl() {
  try {
    const txt = fs.readFileSync(path.join(ROOT, "apps/admin/.env"), "utf8")
    const m = txt.match(/^VITE_MEDUSA_BACKEND_URL=(.*)$/m)
    if (m) return m[1].trim().replace(/^"|"$/g, "")
  } catch {}
  return "http://127.0.0.1:9000"
}

const PORT = Number(readArg("port", process.env.ADMIN_PORT || 3001))
const HOST = readArg("host", "127.0.0.1")
const DIST = path.resolve(ROOT, readArg("dist", "apps/admin/dist"))
const BASE_RAW = readArg("base", "/atico-secure-2026").replace(/^\/+|\/+$/g, "")
const BASE = `/${BASE_RAW}/`
const BACKEND_URL = readArg("backend", readAdminBackendUrl())

let backendOrigin = ""
try {
  backendOrigin = new URL(BACKEND_URL).origin
} catch {}

const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: https:${backendOrigin ? " " + backendOrigin : ""}`,
  "font-src 'self' data:",
  `media-src 'self' blob: https:${backendOrigin ? " " + backendOrigin : ""}`,
  `connect-src 'self' ${backendOrigin} https://api.aticomarket.com`.trim(),
  "frame-src 'self' https://*.youtube.com https://*.youtube-nocookie.com https://*.aparat.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ")

const SECURITY_HEADERS = {
  "Content-Security-Policy": CSP,
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Strict-Transport-Security": "max-age=31536000",
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".map": "application/json",
  ".txt": "text/plain; charset=utf-8",
}

const INDEX = path.join(DIST, "index.html")

if (!fs.existsSync(INDEX)) {
  console.error(
    `[admin] build not found: ${INDEX}\n` +
      `Run the admin build first: npm run build -w react-vite-tailwind`
  )
  process.exit(1)
}

function send(res, status, headers, body) {
  res.writeHead(status, { ...SECURITY_HEADERS, ...headers })
  res.end(body)
}

const server = http.createServer((req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return send(res, 405, { "Content-Type": "text/plain; charset=utf-8" }, "Method Not Allowed")
  }
  let pathname
  try {
    pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname)
  } catch {
    return send(res, 400, { "Content-Type": "text/plain" }, "Bad Request")
  }

  if (pathname === BASE.slice(0, -1)) {
    return send(res, 301, { Location: BASE }, "")
  }

  let rel
  if (pathname.startsWith(BASE)) rel = pathname.slice(BASE.length)
  else rel = pathname.replace(/^\/+/, "")

  const filePath = path.resolve(DIST, rel)
  if (filePath !== DIST && !filePath.startsWith(DIST + path.sep)) {
    return send(res, 403, { "Content-Type": "text/plain" }, "Forbidden")
  }

  let stat = null
  try {
    stat = fs.statSync(filePath)
  } catch {}

  if (stat && stat.isFile()) {
    const ext = path.extname(filePath).toLowerCase()
    const isHashed = /[-.][A-Za-z0-9_-]{8,}\.(js|css|woff2?|png|svg|webp|jpg)$/.test(filePath)
    const stream = fs.createReadStream(filePath)
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Content-Length": stat.size,
      "Cache-Control": isHashed ? "public, max-age=31536000, immutable" : "no-cache",
    })
    return req.method === "HEAD" ? res.end() : stream.pipe(res)
  }

  // SPA fallback: only for extension-less routes (e.g. /atico-secure-2026/login)
  if (!path.extname(rel)) {
    const html = fs.readFileSync(INDEX)
    return send(
      res,
      200,
      { "Content-Type": MIME[".html"], "Content-Length": html.length, "Cache-Control": "no-cache" },
      req.method === "HEAD" ? undefined : html
    )
  }

  return send(res, 404, { "Content-Type": "text/plain; charset=utf-8" }, "Not Found")
})

server.listen(PORT, HOST, () => {
  console.log(`[admin] serving ${DIST} at http://${HOST}:${PORT}${BASE}`)
})
