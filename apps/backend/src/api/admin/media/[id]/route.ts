import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ModuleRegistrationName } from "@medusajs/framework/utils"
import fs from "fs"
import path from "path"

const MEDIA_DIR = process.env.MEDIA_UPLOAD_DIR || path.join(process.cwd(), "static")

/**
 * DELETE /admin/media/:id — حذف یک فایل رسانه با گارد ارجاع.
 *
 * قبل از حذف، بررسی می‌کند آیا URL/نام فایل در جایی استفاده شده:
 *   - homepage_section (hero slides / categories items ...)
 *   - product.images / product.thumbnail
 *   - brand logo/banner (اگر فیلد url دارد)
 * اگر استفاده شده → 409 با لیست مکان‌ها؛ حذف نمی‌شود (هشدار، نه حذف کورکورانه).
 * فایل بدون رفرنس → حذف از دیسک.
 */
export async function DELETE(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  try {
    const id = req.params?.id as string
    if (!id) return res.status(400).json({ message: "شناسهٔ فایل الزامی است" })

    // یافتن نام فایل از id (id به «ino-نام» یا «-نام» کدگذاری شده)
    const dashIdx = id.indexOf("-")
    const name = dashIdx >= 0 ? id.slice(dashIdx + 1) : id
    if (!name || name.includes("..") || name.includes("/")) {
      return res.status(400).json({ message: "نام فایل نامعتبر است" })
    }

    const filePath = path.join(MEDIA_DIR, name)
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ message: "فایل یافت نشد" })
    }

    // ── گارد ارجاع ────────────────────────────────────────────────
    const urlCell = `/static/${name}`
    const usages: string[] = []

    // 1) homepage_section
    try {
      const content = req.scope.resolve("content")
      const sections = await content.listHomepageSections({}, { take: 200 })
      for (const s of sections || []) {
        const str = JSON.stringify({ d: s.draft_data, p: s.published_data })
        if (str.includes(urlCell)) usages.push(`بخش «${s.key}» (صفحهٔ اصلی)`)
      }
    } catch { /* ignore */ }

    // 2) products (image + thumbnail)
    try {
      const productModuleService = (req.scope as any).resolve(ModuleRegistrationName.PRODUCT)
      const products = await productModuleService.listProducts({}, { take: 300, select: ["id", "title", "thumbnail", "images"] })
      for (const pr of products || []) {
        const imgUrls = [pr.thumbnail, ...((pr.images || []).map((i: any) => i.url))]
        if (imgUrls.some((u: any) => typeof u === "string" && u.includes(urlCell))) {
          usages.push(`محصول «${pr.title || pr.id}»`)
        }
      }
    } catch { /* ignore */ }

    // 3) brand (logo/banner — فیلد url داخل object)
    try {
      const brand = req.scope.resolve("brand")
      const brands = await (brand as any).listBrands({}, { take: 300 })
      for (const b of brands || []) {
        const str = JSON.stringify({ logo: b.logo, logo_mono: b.logo_mono, banner: b.banner, logo_url: b.logo_url })
        if (str.includes(urlCell)) usages.push(`برند «${b.name || b.id}»`)
      }
    } catch { /* ignore */ }

    if (usages.length > 0) {
      return res.status(409).json({
        message: "این تصویر در حال استفاده است و حذف نشد.",
        usages: usages.slice(0, 10),
      })
    }

    // ── حذف واقعی ────────────────────────────────────────────────
    fs.unlinkSync(filePath)
    res.json({ success: true, deleted: name })
  } catch (e: any) {
    res.status(500).json({ message: "خطا در حذف رسانه", error: e?.message })
  }
}