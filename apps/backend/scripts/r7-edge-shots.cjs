/*
 * R7 — edge-case screenshots: long Persian title wraps gracefully; missing
 * image degrades to the neutral placeholder. Snapshot -> publish test draft
 * -> measure + screenshot -> restore. Self-logs /tmp/r7-edge-out.txt.
 */
const { chromium } = require('/tmp/ao-screenshots/node_modules/playwright')
const CHROME = process.env.HOME + '/.cache/ms-playwright/chromium-1117/chrome-linux/chrome'
const LIB = '/tmp/apt/libs/usr/lib/x86_64-linux-gnu'
const fs = require('fs')
const { Client } = require('/opt/atico/my-medusa-store/node_modules/pg')
const OUT = '/tmp/r7-edge-out.txt'
const SHOTS = '/tmp/r7-edge-shots'
fs.mkdirSync(SHOTS, { recursive: true })
const BACKEND = 'https://api.aticomarket.com'
const EMAIL = 'superadmin@atico.com'
const PASS = 'Admin2024!'
function log(m) { fs.appendFileSync(OUT, String(m) + '\n') }
function envDbUrl() {
  const t = fs.readFileSync('/opt/atico/my-medusa-store/apps/backend/.env', 'utf8')
  for (const l of t.split('\n')) if (l.startsWith('DATABASE_URL=')) return l.slice(13).trim()
  return ''
}

const LONG_TITLE = 'خرید لوازم خانگی هوشمند با خدمات نصب و راهاندازی رایگان برای تمام نقاط ایران و پشتیبانی شبانهروزی'

const TEST_DRAFT = {
  settings: { title: 'بنرهای الهامبخش', subtitle: '', layout: '2-up' },
  items: [
    {
      id: 'edge-long',
      title: LONG_TITLE,
      subtitle: 'زیرنویس برای بنر با عنوان بسیار بلند تا ببینیم آیا بهدرستی میپیچد یا بریده میشود',
      cta: { label: 'مشاهده و خرید', href: '/categories/kitchen', newTab: false },
      image: { url: BACKEND + '/static/1788500000001-banner-kitchen.jpeg', alt: 'آشپزخانه' },
      scrim: 'dark',
      text_align: 'start',
      isActive: true,
      sort_order: 0,
    },
    {
      id: 'edge-noimg',
      title: 'بازسازی آشپزخانه',
      subtitle: 'تصویر حذف شده. جایگزین خنثی باید دیده شود',
      cta: { label: 'مشاهده و خرید', href: '/categories/kitchen', newTab: false },
      image: { url: '', alt: 'بدون تصویر' },
      scrim: 'auto',
      text_align: 'start',
      isActive: true,
      sort_order: 1,
    },
  ],
}

async function adminJson(path, method, body, token) {
  const res = await fetch(BACKEND + path, { method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: body ? JSON.stringify(body) : undefined })
  const text = await res.text()
  if (!res.ok) throw new Error(path + ' HTTP ' + res.status + ' ' + text.slice(0, 200))
  return JSON.parse(text)
}
;(async () => {
  fs.writeFileSync(OUT, '')
  const c = new Client({ connectionString: envDbUrl() })
  await c.connect()
  const snap = await c.query('SELECT status, draft_data, published_data, published_at FROM homepage_section WHERE key=$1', ['inspiring_banners'])
  fs.writeFileSync('/tmp/r7-edge-snapshot.json', JSON.stringify(snap.rows[0]))
  await c.end()

  const loginRes = await fetch(BACKEND + '/auth/user/emailpass', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: EMAIL, password: PASS }) })
  const { token } = await loginRes.json()
  await adminJson('/admin/content/home/inspiring-banners', 'PUT', { draft: TEST_DRAFT, publish: true }, token)
  log('PUBLISHED test draft (long title + missing image)')

  await new Promise((r) => setTimeout(r, 62000)) // ISR
  const b = await chromium.launch({ headless: true, executablePath: CHROME, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'], env: { ...process.env, LD_LIBRARY_PATH: LIB } })
  for (const [w, s] of [[1440, '1440'], [390, '390']]) {
    const page = await b.newPage({ viewport: { width: w, height: 1000 }, locale: 'fa-IR' })
    page.on('pageerror', (e) => log('PAGEERR_' + s + ' ' + String(e).slice(0, 150)))
    await page.goto('http://127.0.0.1:8000/ir', { waitUntil: 'domcontentloaded', timeout: 60000 })
    await page.waitForFunction(() => document.body.textContent.indexOf('\u0627\u0644\u0647\u0627\u0645') >= 0, { timeout: 60000 })
    await page.waitForTimeout(1500)
    const meas = await page.evaluate(() => {
      var sec = Array.from(document.querySelectorAll('section')).filter(function (s) { return (s.textContent || '').indexOf('\u0627\u0644\u0647\u0627\u0645') >= 0 })[0]
      var grid = sec ? sec.querySelector('.grid') : null
      if (!grid) return null
      var cards = Array.from(grid.children)
      var h3 = cards[0] ? cards[0].querySelector('h3') : null
      var img2 = cards[1] ? cards[1].querySelector('img') : null
      var cs = h3 ? getComputedStyle(h3) : null
      return {
        cardCount: cards.length,
        longTitle: h3 ? h3.textContent : null,
        lineClampActive: h3 ? (cs && cs.webkitLineClamp !== 'none') : null,
        overflowPx: h3 ? Math.max(0, h3.scrollHeight - h3.clientHeight) : null,
        secondCardHasImage: !!img2,
      }
    })
    log('MEAS_' + s + ' ' + JSON.stringify(meas))
    await page.evaluate(() => {
      var sec = Array.from(document.querySelectorAll('section')).filter(function (s) { return (s.textContent || '').indexOf('\u0627\u0644\u0647\u0627\u0645') >= 0 })[0]
      if (sec) sec.scrollIntoView({ block: 'center' })
    })
    await page.waitForTimeout(400)
    await page.screenshot({ path: SHOTS + '/edge-' + s + '.png' })
    await page.close()
  }
  await b.close()

  const c2 = new Client({ connectionString: envDbUrl() })
  await c2.connect()
  const snap2 = JSON.parse(fs.readFileSync('/tmp/r7-edge-snapshot.json', 'utf8'))
  await c2.query('UPDATE homepage_section SET status=$1, draft_data=$2, published_data=$3, published_at=$4 WHERE key=$5', [snap2.status, snap2.draft_data, snap2.published_data, snap2.published_at, 'inspiring_banners'])
  await c2.end()
  log('RESTORED')
  log('DONE')
})().catch(async (e) => {
  log('ERR ' + e.message)
  try {
    const c = new Client({ connectionString: envDbUrl() })
    await c.connect()
    const s = JSON.parse(fs.readFileSync('/tmp/r7-edge-snapshot.json', 'utf8'))
    await c.query('UPDATE homepage_section SET status=$1, draft_data=$2, published_data=$3, published_at=$4 WHERE key=$5', [s.status, s.draft_data, s.published_data, s.published_at, 'inspiring_banners'])
    await c.end()
    log('RESTORED_ON_ERROR')
  } catch (e2) { log('RESTORE_ERR ' + e2.message) }
  process.exit(1)
})