/*
 * R7 Part-0.1 PROOF (foreground, no ISR wait):
 * Product stock is fetched with cache:no-store, so the qty=0 change is
 * visible on the very next page load. Sets OLED75 qty to 0, renders the
 * homepage, asserts «ناموجود» badge + disabled CTA, screenshots, restores.
 */
const { chromium } = require('/tmp/ao-screenshots/node_modules/playwright')
const { Client } = require('/opt/atico/my-medusa-store/node_modules/pg')
const fs = require('fs')

function envDbUrl() {
  const txt = fs.readFileSync('/opt/atico/my-medusa-store/apps/backend/.env', 'utf8')
  for (const l of txt.split('\n')) if (l.startsWith('DATABASE_URL=')) return l.slice(13).trim()
  return ''
}
const c = new Client({ connectionString: envDbUrl() })
const NAM = '\u0646\u0627\u0645\u0648\u062c\u0648\u062f'

async function setQty(q) {
  await c.query(
    `UPDATE inventory_level il SET stocked_quantity = $1
     WHERE il.inventory_item_id IN (
       SELECT pvii.inventory_item_id FROM product p
       JOIN product_variant pv ON pv.product_id = p.id AND pv.deleted_at IS NULL
       JOIN product_variant_inventory_item pvii ON pvii.variant_id = pv.id AND pvii.deleted_at IS NULL
       WHERE p.handle = 'demo-lg-oled75' AND p.deleted_at IS NULL
     )`,
    [q]
  )
}
async function dump(label) {
  const r = await c.query(
    `SELECT p.handle, pv.manage_inventory,
            COALESCE(SUM(il.stocked_quantity),0)::int AS stocked,
            COALESCE(SUM(il.stocked_quantity - il.reserved_quantity),0)::int AS available
     FROM product p
     JOIN product_variant pv ON pv.product_id = p.id AND pv.deleted_at IS NULL
     LEFT JOIN product_variant_inventory_item pvii ON pvii.variant_id = pv.id AND pvii.deleted_at IS NULL
     LEFT JOIN inventory_item ii ON ii.id = pvii.inventory_item_id AND ii.deleted_at IS NULL
     LEFT JOIN inventory_level il ON il.inventory_item_id = ii.id AND il.deleted_at IS NULL
     WHERE p.handle = 'demo-lg-oled75' AND p.deleted_at IS NULL
     GROUP BY p.handle, pv.manage_inventory`
  )
  for (const row of r.rows) console.log('SQL_' + label, JSON.stringify(row))
}

;(async () => {
  await c.connect()

  // 1. before
  await dump('BEFORE')
  // 2. zero
  await setQty(0)
  await dump('AT_ZERO')

  // 3. browser
  const CHROME = process.env.HOME + '/.cache/ms-playwright/chromium-1117/chrome-linux/chrome'
  const LIB = '/tmp/apt/libs/usr/lib/x86_64-linux-gnu'
  const b = await chromium.launch({
    headless: true,
    executablePath: CHROME,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
    env: { ...process.env, LD_LIBRARY_PATH: LIB },
  })
  const page = await b.newPage({ viewport: { width: 1440, height: 1000 }, locale: 'fa-IR' })
  page.on('pageerror', (e) => console.log('PAGEERR', String(e).slice(0, 200)))
  await page.goto('http://127.0.0.1:8000/ir', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForFunction(() => Array.from(document.querySelectorAll('button[aria-label]')).some((x) => (x.getAttribute('aria-label') || '').indexOf('OLED75') >= 0), { timeout: 60000 })
  await page.waitForTimeout(2500)

  const report = await page.evaluate((nam) => {
    const btn = Array.from(document.querySelectorAll('button[aria-label]')).find((x) => (x.getAttribute('aria-label') || '').indexOf('OLED75') >= 0)
    if (!btn) return null
    const card = btn.closest('div[class*="snap-start"]') || btn.parentElement.parentElement
    const txt = (card ? card.textContent : '') || ''
    btn.scrollIntoView({ block: 'center' })
    return {
      disabled: btn.disabled,
      btnText: (btn.textContent || '').trim(),
      hasNamojood: txt.indexOf(nam) >= 0,
      snippet: txt.replace(/\s+/g, ' ').slice(0, 200),
    }
  }, NAM)
  console.log('RENDER_AT_ZERO', JSON.stringify(report, null, 2))
  await page.screenshot({ path: '/tmp/r6-shots/qty0-namojood-1440.png' })
  await b.close()

  // 4. restore
  await setQty(3)
  await dump('AFTER_RESTORE')
  await c.end()

  const ok = report && report.disabled === true && report.hasNamojood === true
  console.log('QTY0_PROOF', ok ? 'PASS' : 'FAIL')
  if (!ok) process.exit(1)
})().catch(async (e) => {
  console.error('ERR', e.message)
  try { await setQty(3); await c.end(); console.log('RESTORED_ON_ERROR') } catch {}
  process.exit(1)
})