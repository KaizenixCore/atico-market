/**
 * orfan-media — شناسایی فایل‌های رسانهٔ بدون رفرنس (Orphaned) در پوشهٔ static/.
 *
 * فقط گزارش؛ هیچ فایلی حذف نمی‌شود.
 * معیار "orphan": فایل در static/ است ولی فایل‌نام‌اش در هیچ رفرنسِ دیتابیس وجود ندارد:
 *   - homepage_section (hero/categories/...)
 *   - product.images / product.thumbnail
 *   - brand (logo_url / logo / banner)
 *
 * اجرا:
 *   cd apps/backend && node scripts/orphan-media.mjs
 * خروجی: لیست فایل‌ها + تعداد.
 */
import fs from "node:fs"
import path from "node:path"
import pkg from "pg"
import "dotenv/config"

const { Client } = pkg

const MEDIA_DIR = process.env.MEDIA_UPLOAD_DIR || path.join(process.cwd(), "static")

async function main() {
  const client = new Client({ connectionString: process.env.DATABASE_URL })
  await client.connect()

  // جمع‌آوری همهٔ رشته‌های url از دیتابیس (به‌صورت خام)
  const needles = new Set()
  for (const tbl of ["homepage_section", "product", "brand"]) {
    let cols = []
    try {
      const r = await client.query(
        `select column_name from information_schema.columns where table_name=$1`,
        [tbl]
      )
      cols = r.rows.map((x) => x.column_name)
    } catch { continue }
    for (const col of cols.filter((c) => ["draft_data", "published_data", "metadata", "images", "thumbnail", "logo", "banner", "logo_url", "logo_mono"].includes(c))) {
      try {
        const rows = await client.query(`select ${col}::text as v from ${tbl}`)
        for (const row of rows.rows) {
          if (!row.v) continue
          // استخراج نام‌های فایل از URLها
          const m = row.v.match(/[^"\\/]+\.(jpe?g|png|webp|avif|gif|mp4|webm)/gi)
          if (m) m.forEach((x) => needles.add(x))
        }
      } catch { /* skip */ }
    }
  }

  const files = fs.existsSync(MEDIA_DIR)
    ? fs.readdirSync(MEDIA_DIR).filter((f) => /\.(jpe?g|png|webp|avif|gif|mp4|webm)$/i.test(f))
    : []

  const orphans = files.filter((f) => !needles.has(f))
  console.log(`فایل‌های static/: ${files.length}`)
  console.log(`مراجع دیتابیس (نام‌های فایل): ${needles.size}`)
  console.log(`Orphaned (بدون رفرنس): ${orphans.length}`)
  if (orphans.length) {
    console.log("\n--- لیست ---")
    orphans.forEach((o) => console.log(o))
  }

  await client.end()
}

main().catch((e) => { console.error(e); process.exit(1) })