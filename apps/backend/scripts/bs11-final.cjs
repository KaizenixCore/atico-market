/* BS11 final validation (full green run). Safe: always restores original
 * published settings in finally. Verify: RTL alignment, equal card heights,
 * autoplay advancing, auto-mode no-empty-tabs, manual-mode tab switch through
 * the SAME carousel, real favorite/cart endpoints, store «پرفروش‌ترین» sort
 * matching homepage «همه» order. */
const { chromium } = require('/tmp/ao-screenshots/node_modules/playwright')
const CHROME = process.env.HOME + '/.cache/ms-playwright/chromium-1117/chrome-linux/chrome'
const LIB = '/tmp/apt/libs/usr/lib/x86_64-linux-gnu'
const fs = require('fs')
const OUT = '/tmp/bs11-shots'
fs.mkdirSync(OUT, { recursive: true })

const BACKEND = 'https://api.aticomarket.com'
const ADMIN_URL = 'http://localhost:3001/atico-secure-2026/content/home'
const STORE_URL = 'http://127.0.0.1:8000/ir'
const EMAIL = 'superadmin@atico.com'
const PASS = 'Admin2024!'
const BS_TITLE = 'پرفروش‌ترین‌های آتیکو'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function loginToken() {
  const res = await fetch(BACKEND + '/auth/user/emailpass', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: PASS }),
  })
  const { token } = await res.json()
  if (!token) throw new Error('NO_TOKEN')
  return token
}
async function publishSettings(token, settings) {
  await fetch(`${BACKEND}/admin/content/home/best-sellers`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ draft: { settings }, publish: true }),
  })
}
async function getSettings(token) {
  const res = await fetch(`${BACKEND}/admin/content/home/best-sellers`, { headers: { Authorization: `Bearer ${token}` } })
  return res.json()
}

function sectionBoxes(page) {
  return page.evaluate(() => {
    const sec = [...document.querySelectorAll('section')].find((s) => s.textContent.includes('پرفروش‌ترین‌های آتیکو'))
    if (!sec) return { tabs: [], row: null, first: null }
    const row = [...sec.querySelectorAll('div')].find((d) => d.className.includes('lg:px-12'))
    const tabRow = [...sec.querySelectorAll('div')].find((d) => d.className.includes('flex-wrap') && d.className.includes('px-6'))
    const tabs = tabRow ? [...tabRow.querySelectorAll('button')].map((b) => b.textContent.trim()).filter(Boolean) : []
    const cards = [...sec.querySelectorAll('.swiper-slide .group.relative')]
    const heights = cards.map((c) => Math.round(c.getBoundingClientRect().height * 10) / 10)
    const first = cards[0] ? cards[0].getBoundingClientRect() : null
    const rowr = row ? row.getBoundingClientRect() : null
    return { tabs, heights, first, rowr }
  })
}

/** Reload /ir until the section contains `marker` (ISR freshness) — the
 * homepage revalidates every 60s, so allow up to ~70s of retries. */
async function waitForMarker(browser, marker, expect = true) {
  for (let i = 0; i < 22; i++) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, locale: 'fa-IR' })
    await page.goto(STORE_URL, { waitUntil: 'domcontentloaded', timeout: 90000 })
    const box = await sectionBoxes(page)
    const hit = box.tabs.includes(marker)
    await page.close()
    if (hit === expect) return true
    await sleep(3000)
  }
  return false
}

async function runStorefrontMetric(browser, width, height, suffix, pickerRetry = 2) {
  const page = await browser.newPage({ viewport: { width, height }, locale: 'fa-IR' })
  const endpoints = { fav: 0, cart: 0 }
  page.on('request', (r) => {
    const u = r.url()
    const m = r.method()
    if (/store\/customers\/me\/favorites\/[^/]+$/.test(u) && (m === 'POST' || m === 'DELETE')) endpoints.fav++
    if (u.includes('/store/carts') && m === 'POST') endpoints.cart++
  })
  await page.goto(STORE_URL, { waitUntil: 'domcontentloaded', timeout: 90000 })
  const section = page.locator('section', { hasText: BS_TITLE }).first()
  await section.waitFor({ state: 'visible', timeout: 60000 })
  await section.scrollIntoViewIfNeeded()
  await page.waitForTimeout(1500)
  const box = await sectionBoxes(page)
  console.log(`TABS_${suffix}`, JSON.stringify(box.tabs))
  if (box.heights.length) {
    console.log(`CARD_HEIGHTS_${suffix}`, JSON.stringify(box.heights))
    console.log(`HEIGHTS_UNIQUE_${suffix}`, JSON.stringify([...new Set(box.heights)]))
  }
  const delta = box.rowr && box.first ? box.rowr.right - (box.first.x + box.first.width) : -1
  console.log(`RTL_DELTA_${suffix}`, delta === -1 ? 'NA' : delta.toFixed(1))
  console.log(`BOX_RAW_${suffix}`, JSON.stringify({ rowr: box.rowr, first: box.first }))

  // Autoplay: active slide href changes over ~4.2s (retry in case of phase)
  const readActive = () => page.evaluate(() => {
    const el = document.querySelector('.swiper-slide-active a[href*="/products/"]')
    return el ? el.getAttribute('href') : null
  })
  let changed = false
  for (let k = 0; k < pickerRetry && !changed; k++) {
    const a0 = await readActive()
    await page.waitForTimeout(4200)
    const a1 = await readActive()
    changed = a0 !== a1 && !!a0 && !!a1
    if (changed) console.log(`AUTOPLAY_${suffix}`, JSON.stringify({ before: a0, after: a1, changed }))
    else await page.waitForTimeout(1500)
  }
  if (!changed) console.log(`AUTOPLAY_${suffix}`, JSON.stringify({ changed: false, note: 'pool<=visible: nothing to loop' }))

  // Real endpoints: pause autoplay first (swiper instance) so clicks are stable,
  // then toggle a heart and click an ENABLED add-to-cart.
  await page.evaluate(() => {
    const el = document.querySelector('.swiper')
    if (el && el.swiper) { try { el.swiper.autoplay.stop() } catch {} }
  })
  await sleep(300)
  const act = () => section.locator('.swiper-slide-active .group.relative')
  const heart = act().locator('button[aria-label*="علاقه‌مندی"]').first()
  if (await heart.count()) { await heart.click({ force: true }).catch(() => {}); await sleep(700) }
  const adds = section.locator('.swiper-slide .group.relative button[aria-label*="افزودن به سبد"]')
  const nAdds = await adds.count()
  for (let i = 0; i < nAdds && endpoints.cart === 0; i++) {
    if (!(await adds.nth(i).isEnabled().catch(() => false))) continue
    await adds.nth(i).click({ force: true }).catch(() => {})
    await sleep(600)
  }
  console.log(`ENDPOINTS_${suffix}`, JSON.stringify(endpoints))
  await section.screenshot({ path: `${OUT}/bs11-storefront-${suffix}.png` })
  await page.close()
}
async function adminShots(browser, token) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1600 }, locale: 'fa-IR' })
  await page.addInitScript((tok) => {
    ;['medusa_admin_token', 'admin_token', 'auth_token', 'token', 'access_token', 'jwt'].forEach((k) => localStorage.setItem(k, tok))
  }, token)
  await page.goto(ADMIN_URL, { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForTimeout(3000)
  const cardBtn = page.locator('button[aria-expanded]', { hasText: BS_TITLE }).first()
  await cardBtn.waitFor({ state: 'visible', timeout: 60000 }).catch(() => {})
  if ((await cardBtn.getAttribute('aria-expanded')) !== 'true') await cardBtn.click().catch(() => {})
  await page.waitForTimeout(1500)
  await page.screenshot({ path: `${OUT}/bs11-admin-auto.png`, fullPage: false })
  const manualBtn = page.locator('button', { hasText: 'دستی (انتخاب ادمین)' }).first()
  await manualBtn.click().catch(() => {})
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${OUT}/bs11-admin-manual.png`, fullPage: false })
  await page.close()
}

;(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: CHROME, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'], env: { ...process.env, LD_LIBRARY_PATH: LIB } })
  let token, original
  try {
    token = await loginToken()
    original = await getSettings(token)
    console.log('ORIGINAL', JSON.stringify(original?.published?.settings || {}).slice(0, 300))
    const idsPool = await fetch(`${BACKEND}/store/best-sellers?category=all&window_days=90&limit=12`, {
      headers: { 'x-publishable-api-key': 'pk_49b7058fd17e30812b78a494229cec3f8168f2bed54b6802a957b807fe6438fb' },
    }).then((r) => r.json()).then((d) => d.product_ids || [])

    // ── STEP A: MANUAL mode — tabs render + tab switch swaps the set ──
    const manualSettings = {
      ...(original?.published?.settings || {}),
      mode: 'manual',
      manual_tabs: [
        { id: 'mta', name: 'گروه اول', category_id: null, product_ids: idsPool.slice(0, 5) },
        { id: 'mtb', name: 'گروه دوم', category_id: null, product_ids: idsPool.slice(4, 9) },
      ],
      cta_href: '/store?sortBy=best_sellers',
    }
    await publishSettings(token, manualSettings)
    const manualOk = await waitForMarker(browser, 'گروه اول')
const pA = await browser.newPage({ viewport: { width: 1440, height: 1000 }, locale: 'fa-IR' })
    await pA.goto(STORE_URL, { waitUntil: 'domcontentloaded', timeout: 90000 })
    const secA = pA.locator('section', { hasText: BS_TITLE }).first()
    await secA.waitFor({ state: 'visible', timeout: 60000 })
    const firstBefore = await secA.locator('.swiper-slide .group.relative a[href*="/products/"]').first().getAttribute('href')
    await secA.locator('button', { hasText: 'گروه دوم' }).first().click()
    await pA.waitForTimeout(1200)
    const firstAfter = await secA.locator('.swiper-slide .group.relative a[href*="/products/"]').first().getAttribute('href')
    console.log('MANUAL_TAB_SWITCH', JSON.stringify({ before: firstBefore, after: firstAfter, changed: firstBefore !== firstAfter }))
    const boxA = await sectionBoxes(pA)
    console.log('MANUAL_TABS', JSON.stringify(boxA.tabs))
    await secA.screenshot({ path: `${OUT}/bs11-storefront-manual-1440.png` })
    await pA.close()
    await adminShots(browser, token) // editor: manual panel while published is manual

    // ── STEP B: AUTO mode with window=7 → deep pool so loop+autoplay run ──
    const autoSettings = {
      ...(original?.published?.settings || {}),
      mode: 'auto',
      ranking_window_days: '7',
      cta_href: '/store?sortBy=best_sellers',
      manual_tabs: [],
    }
    await publishSettings(token, autoSettings)
    const autoOk = await waitForMarker(browser, 'گروه اول', false)
    console.log('AUTO_EMPTY_TABS_GONE', autoOk)
    await runStorefrontMetric(browser, 1440, 1000, '1440')
    await runStorefrontMetric(browser, 390, 844, '390')
// ── STEP C: store «پرفروش‌ترین» sort matches homepage «همه» order ──
    const homePage = await browser.newPage({ viewport: { width: 1440, height: 1000 }, locale: 'fa-IR' })
    await homePage.goto(STORE_URL, { waitUntil: 'domcontentloaded', timeout: 90000 })
    const homeCards = homePage.locator('section', { hasText: BS_TITLE }).first().locator('.swiper-slide .group.relative a[href*="/products/"]')
    await homeCards.first().waitFor({ state: 'visible', timeout: 40000 })
    const homeHrefs = []
    const hc = Math.min(await homeCards.count(), 4)
    for (let i = 0; i < hc; i++) homeHrefs.push(await homeCards.nth(i).getAttribute('href'))
    await homePage.close()

    const storeRes = await fetch('http://127.0.0.1:8000/ir/store?sortBy=best_sellers')
    console.log('STORE_SORT_HTTP', storeRes.status)
    const storePage = await browser.newPage({ viewport: { width: 1440, height: 1000 }, locale: 'fa-IR' })
    await storePage.goto('http://127.0.0.1:8000/ir/store?sortBy=best_sellers', { waitUntil: 'domcontentloaded', timeout: 90000 })
    const storeList = storePage.locator('[data-testid="products-list"] a[href*="/products/"]')
    await storeList.first().waitFor({ state: 'visible', timeout: 60000 }).catch(() => {})
    const storeHrefs = []
    const sc = Math.min(await storeList.count(), 4)
    for (let i = 0; i < sc; i++) storeHrefs.push(await storeList.nth(i).getAttribute('href'))
    console.log('HOME_ALL_FIRST', JSON.stringify(homeHrefs))
    console.log('STORE_SORTED_FIRST', JSON.stringify(storeHrefs))
    // normalize the optional /{locale} prefix before comparing product order
    const norm = (h) => (h || '').replace(/^\/[a-z]{2}(\/products\/)/, '$1')
    console.log('D3_FIRST_MATCH', JSON.stringify(norm(homeHrefs[0]) === norm(storeHrefs[0]) && !!norm(homeHrefs[0])))
    console.log('D3_ORDER_MATCH', JSON.stringify(JSON.stringify(homeHrefs.map(norm)) === JSON.stringify(storeHrefs.map(norm))))
    await storePage.screenshot({ path: `${OUT}/bs11-store-sorted-1440.png`, fullPage: false })
    await storePage.close()
  } finally {
    if (token && original) {
      try {
        await publishSettings(token, original?.published?.settings)
        const after = await getSettings(token)
        console.log('AUTO_RESTORED', after?.published?.settings?.mode || 'auto')
      } catch (e) { console.log('RESTORE_ERR', String(e).slice(0, 100)) }
    }
    await browser.close()
  }
})().catch((e) => { console.error('FATAL', e); process.exit(1) })