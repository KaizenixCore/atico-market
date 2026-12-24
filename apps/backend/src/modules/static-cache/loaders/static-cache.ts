import express from "express"
import fs from "fs"
import path from "path"

/**
 * D-1 — Cache-Control برای فایل‌های استاتیک آپلودی (/static/*).
 *
 * علاوه بر هدر کش، اگر نام فایل درخواستی دقیقاً پیدا نشد (مثلاً به‌خاطر
 * تبدیل شدن ’ به â در نام فایل یا URL-encoded بودن نام)، فایل هم‌پیشوندِ
 * زمانی (timestamp) را پیدا و همان را سرو می‌کند. نام فایل‌ها با timestamp
 * یکتا شروع می‌شود (مثل 1791430620814-...).
 */
export default async function staticCacheLoader(_options: { container: any }) {
  const originalStatic = express.static

  const patchedStatic: typeof express.static = ((root: string, options?: any) => {
    if (options !== undefined) {
      return originalStatic(root, options)
    }

    const serve = originalStatic(root, {
      maxAge: "365d",
      immutable: true,
    })

    return (req: any, res: any, next: any) => {
      serve(req, res, (err: any) => {
        if (err) {
          return next(err)
        }
        if (res.headersSent) {
          return
        }
        if (req.method !== "GET" && req.method !== "HEAD") {
          return next()
        }

        try {
          const rawPath = (req.url || "").split("?")[0]
          let decoded: string
          try {
            decoded = decodeURIComponent(rawPath)
          } catch {
            decoded = rawPath
          }
          const base = decoded.replace(/^\/+/, "")
          const match = base.match(/^(\d{13})-/)
          if (!match) {
            return next()
          }

          const dir = path.resolve(root)
          const files = fs.readdirSync(dir)
          const target = files.find((f) => f.startsWith(`${match[1]}-`))
          if (!target) {
            return next()
          }

          const filePath = path.join(dir, target)
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable")
          return res.sendFile(filePath)
        } catch {
          return next()
        }
      })
    }
  }) as typeof express.static

  // preserve attached props (serveStatic, mime, etc)
  patchedStatic.mime = originalStatic.mime

  express.static = patchedStatic

  console.log(
    "[static-cache] express.static patched: /static now served with Cache-Control: public, max-age=31536000, immutable (+timestamp fallback)"
  )
}
