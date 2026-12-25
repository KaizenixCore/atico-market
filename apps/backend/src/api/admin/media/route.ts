import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import fs from "fs"
import path from "path"
import { normalizeImageUrl, getMediaPublicBase } from "../../../modules/modules/media-utils"

/**
 * GET /admin/media — لیست فایل‌های رسانه (Media Library).
 *
 * منبع: پوشهٔ static/ بک‌اند (همان‌جا که file-provider محلی فایل‌ها را می‌نویسد).
 * فقط خواندن (SELECT از دیسک)؛ هیچ تغییری در فایل‌ها/کاتالوگ نمی‌دهد.
 * هر URL از normalizeImageUrl رد می‌شود تا localhost → MEDIA_PUBLIC_BASE گردد
 *   (Single Source of Truth — همان normalizer فرانت/بک‌اند).
 *
 * پارامترها: ?page=1&pageSize=50&ext=jpg... (اختیاری؛ پیش‌فرض همهٔ تصاویر/ویدیو)
 */
const MEDIA_DIR = process.env.MEDIA_UPLOAD_DIR || path.join(process.cwd(), "static")
const IMAGE_EXT = [".jpg", ".jpeg", ".png", ".webp", ".avif", ".gif"]
const VIDEO_EXT = [".mp4", ".webm"]

export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  try {
    const base = (process.env.MEDIA_PUBLIC_BASE || getMediaPublicBase()).replace(/\/+$/, "")

    if (!fs.existsSync(MEDIA_DIR)) {
      return res.json({ files: [], total: 0 })
    }

    const entries = fs.readdirSync(MEDIA_DIR, { withFileTypes: true })
      .filter((e) => e.isFile())

    const files = entries
      .map((e) => {
        const p = path.join(MEDIA_DIR, e.name)
        let stat: fs.Stats | null = null
        try { stat = fs.statSync(p) } catch { return null }
        if (!stat) return null
        const ext = path.extname(e.name).toLowerCase()
        const isImage = IMAGE_EXT.includes(ext)
        const isVideo = VIDEO_EXT.includes(ext)
        if (!isImage && !isVideo) return null
        return {
          id: `${stat.ino || Date.now()}-${e.name}`,
          name: e.name,
          extension: ext,
          type: isImage ? "image" : "video",
          size: stat.size,
          mimeType: isImage ? `image/${ext.replace(".", "")}` : `video/${ext.replace(".", "")}`,
          url: normalizeImageUrl(`/static/${e.name}`, base),
          createdAt: stat.mtime.toISOString(),
        }
      })
      .filter(Boolean) as Array<Record<string, unknown>>

    // sort: newest first
    files.sort((a: any, b: any) => (b.createdAt as string).localeCompare(a.createdAt as string))

    // pagination
    const page = Math.max(1, Number(req.query?.page) || 1)
    const pageSize = Math.min(200, Math.max(1, Number(req.query?.pageSize) || 50))
    const start = (page - 1) * pageSize
    const paged = files.slice(start, start + pageSize)

    res.json({ files: paged, total: files.length, page, pageSize })
  } catch (e: any) {
    res.status(500).json({ message: "خطا در خواندن رسانه", error: e?.message })
  }
}