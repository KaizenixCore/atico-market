/**
 * DEMO DATA ONLY — never run in a deploy pipeline; will be superseded by the real catalog import.
 *
 * Round-4 demo seed for the AmazingOffers carousel — METADATA ONLY.
 *
 * Sets presentation/demo metadata so the 16640aa card can render a model line,
 * rating stars, review count and a stock line — WITHOUT touching images or real
 * inventory (Amendment 2: thumbnail / manage_inventory / inventory_level are NOT
 * changed). Images come ONLY from real product photography: the storefront uses
 * product.thumbnail → product.images[0] → variant image → neutral placeholder.
 * No unrelated/stock photo is ever auto-assigned (Item 1).
 *
 * Seeds:
 *   - metadata.model               → display model string
 *   - metadata.rating              → demo rating
 *   - metadata.review_count        → demo review count
 *
 * Usage:
 *   node scripts/seed-amazing-offers-DEMO.cjs            # seed metadata only
 *   node scripts/seed-amazing-offers-DEMO.cjs --restore  # revert metadata to original
 *
 * Original metadata is snapshotted on first seed into this file's sibling:
 *   scripts/.seed-amazing-offers-DEMO.backup.json
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') })
const fs = require('fs')
const path = require('path')
const { Client } = require('pg')

const BACKUP = path.join(__dirname, '.seed-amazing-offers-DEMO.backup.json')

// handle → { model, rating, reviewCount, stock } (metadata ONLY — no images)
const MAP = {
  'demo-lg-oled75':   { model: 'OLED75 8K',    rating: 4.8, rc: 214 },
  'demo-samsung-qn65':{ model: 'QN65 4K',      rating: 4.6, rc: 178 },
  'demo-bosch-tv65':  { model: 'TV65 8K',      rating: 4.4, rc: 121 },
  'demo-univa-tv50':  { model: 'TV50 FHD',     rating: 4.1, rc: 66 },
  'demo-lg-dfw12':    { model: 'DFW12',        rating: 4.5, rc: 89 },
  'demo-samsung-dw80':{ model: 'DW80',         rating: 4.3, rc: 74 },
  'demo-bosch-sms58': { model: 'SMS58',        rating: 4.6, rc: 97 },
  'demo-lg-f5':       { model: 'LG F5',        rating: 4.2, rc: 81 },
  'demo-bosch-wat':   { model: 'WAT',          rating: 4.4, rc: 102 },
  'demo-uw-1460':     { model: 'UW-1460',      rating: 4.0, rc: 58 },
  'demo-samsung-ww90':{ model: 'WW90',         rating: 4.5, rc: 133 },
  'demo-uw-8120':     { model: 'UW-8120',      rating: 4.0, rc: 46 },
  'demo-univa-fr450': { model: 'FR450',        rating: 4.3, rc: 77 },
  'demo-lg-gr28':     { model: 'GR28',         rating: 4.7, rc: 155 },
  'demo-bosch-ksv':   { model: 'KSV',          rating: 4.5, rc: 112 },
  'demo-samsung-rs26':{ model: 'RS26',         rating: 4.4, rc: 98 },
}

function writeBackup(rows) {
  fs.writeFileSync(BACKUP, JSON.stringify({ backup_at: new Date().toISOString(), rows }, null, 2))
}

function readBackup() {
  return JSON.parse(fs.readFileSync(BACKUP, 'utf8')).rows
}

;(async () => {
  const restoreMode = process.argv.includes('--restore')
  const c = new Client({ connectionString: process.env.DATABASE_URL })
  await c.connect()

  const handles = Object.keys(MAP)
  const { rows } = await c.query(`SELECT id, handle, thumbnail, metadata FROM product WHERE deleted_at IS NULL AND handle = ANY($1::text[])`, [handles])
  const byHandle = new Map(rows.map(r => [r.handle, r]))

  if (restoreMode) {
    if (!fs.existsSync(BACKUP)) { console.error('NO BACKUP FILE — nothing to restore'); process.exit(1) }
    const backup = readBackup()
    for (const b of backup) {
      const row = byHandle.get(b.handle)
      if (!row) continue
      // restore metadata only — NEVER touch thumbnail (Item 1a)
      await c.query(`UPDATE product SET metadata=$1 WHERE id=$2`, [JSON.stringify(b.metadata), b.id])
    }
    console.log(`RESTORED metadata for ${backup.length} products (thumbnails untouched)`)
    await c.end()
    process.exit(0)
  }

  // snapshot originals (first time only)
  if (!fs.existsSync(BACKUP)) {
    writeBackup(rows.map(r => ({ id: r.id, handle: r.handle, metadata: r.metadata })))
    console.log('SNAPSHOT written to', BACKUP)
  }

  let count = 0
  for (const r of rows) {
    const m = MAP[r.handle]
    if (!m) continue
    const meta = { ...(r.metadata || {}), model: m.model, rating: m.rating, review_count: m.rc }
    await c.query(`UPDATE product SET metadata=$1 WHERE id=$2`, [JSON.stringify(meta), r.id])
    count++
  }
  console.log(`SEEDED metadata for ${count} products (thumbnails untouched; inventory untouched)`)
  await c.end()
  process.exit(0)
})().catch(e => { console.error('ERR', e.message); process.exit(1) })
