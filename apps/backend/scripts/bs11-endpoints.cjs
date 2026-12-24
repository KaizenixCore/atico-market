/* BS11 — focused endpoint proof: wishlist (real fetch) + add-to-cart (server
 * action → cart-updated event + «✓ اضافه شد» label). */
const { chromium } = require('/tmp/ao-screenshots/node_modules/playwright')
const CHROME = process.env.HOME + '/.cache/ms-playwright/chromium-1117/chrome-linux/chrome'
const LIB = '/tmp/apt/libs/usr/lib/x86_64-linux-gnu'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: CHROME, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'], env: { ...process.env, LD_LIBRARY_PATH: LIB } })
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, locale: 'fa-IR' })
  const endpoints = { fav: 0, action: 0 }
  page.on('request', (r) => {
    const u = r.url(); const m = r.method()
    if (/store\/customers\/me\/favorites\/[^/]+$/.test(u) && (m === 'POST' || m === 'DELETE')) endpoints.fav++
    if (m === 'POST' && (r.headers()['next-action'] || r.headers()['next-action'])) endpoints.action++
  })
  await page.goto('http://127.0.0.1:8000/ir', { waitUntil: 'domcontentloaded', timeout: 90000 })
  const section = page.locator('section', { hasText: 'پرفروش‌ترین‌های آتیکو' }).first()
  await section.waitFor({ state: 'visible', timeout: 60000 })
  await section.scrollIntoViewIfNeeded()
  await page.waitForTimeout(1200)
  await page.evaluate(() => {
    const el = document.querySelector('.swiper')
    if (el && el.swiper) { try { el.swiper.autoplay.stop() } catch {} }
    window.__cartUpdated = 0
    window.addEventListener('cart-updated', () => { window.__cartUpdated++ })
  })
  await sleep(300)

  // 1) wishlist heart — real POST/DELETE fetch
  const card = section.locator('.swiper-slide-active .group.relative').first()
  const heart = card.locator('button[aria-label*="علاقه‌مندی"]').first()
  const favBefore = endpoints.fav
  await heart.click({ force: true }).catch(() => {})
  await sleep(800)
  console.log('FAV_CLICKED', endpoints.fav > favBefore, 'fav_requests=', endpoints.fav)

  // 2) add-to-cart — server action + cart-updated + «✓ اضافه شد»
  const btn = card.locator('button[aria-label*="افزودن به سبد"]').first()
  console.log('ADD_ENABLED', await btn.isEnabled().catch(() => false))
  await btn.click({ force: true }).catch(() => {})
  await sleep(1500)
  const label = (await btn.innerText().catch(() => '')).trim()
  const cartEvents = await page.evaluate(() => window.__cartUpdated)
  console.log('CART_PROOF', JSON.stringify({ serverActionCalls: endpoints.action, cartUpdatedEvents: cartEvents, labelAfter: label }))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })