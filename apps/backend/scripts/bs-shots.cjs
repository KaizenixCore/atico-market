/* BS10 — Best Sellers validation + measurement shots. */
const { chromium } = require('/tmp/ao-screenshots/node_modules/playwright')
const CHROME = process.env.HOME + '/.cache/ms-playwright/chromium-1117/chrome-linux/chrome'
const LIB = '/tmp/apt/libs/usr/lib/x86_64-linux-gnu'
const fs = require('fs')
const OUT = '/tmp/bs-shots'
fs.mkdirSync(OUT, { recursive: true })
const BACKEND = 'https://api.aticomarket.com'
const PK = 'pk_49b7058fd17e30812b78a494229cec3f8168f2bed54b6802a957b807fe6438fb'
const ADMIN_URL = 'http://localhost:3001/atico-secure-2026/content/home'
const STORE_URL = 'http://127.0.0.1:8000/ir'
const EMAIL = 'superadmin@atico.com'
const PASS = 'Admin2024!'
const T_TITLE = 'پرفروش‌ترین‌های آتیکو'

async function loginToken() {
  const res = await fetch(BACKEND + '/auth/user/emailpass', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: PASS }),
  })
  const { token } = await res.json()
  if (!token) throw new Error('NO_TOKEN')
  return token
}
async function apiTopCats() {
  const res = await fetch(BACKEND + '/store/categories/top-level', { headers: { 'x-publishable-api-key': PK } })
  return (await res.json()).categories || []
}
async function apiBestSellers(category, window, limit) {
  const res = await fetch(`${BACKEND}/store/best-sellers?category=${encodeURIComponent(category)}&window_days=${window}&limit=${limit}`, { headers: { 'x-publishable-api-key': PK } })
  return res.json()
}

async function storefrontCheck(browser, width, height, suffix) {
  const page = await browser.newPage({ viewport: { width, height }, locale: 'fa-IR' })
  page.on('pageerror', (e) => console.log('PAGEERR_' + suffix, String(e).slice(0, 160)))
  const fired = { fav: [], cart: [] }
  page.on('request', (req) => {
    const u = req.url()
    if (u.includes('/store/customers/me/favorites/')) fired.fav.push(u)
    if (u.includes('/store/carts') || u.includes('/cart')) fired.cart.push(u)
  })
  await page.goto(STORE_URL, { waitUntil: 'domcontentloaded', timeout: 90000 })
  const h2 = page.locator('h2', { hasText: T_TITLE }).first()
  await h2.waitFor({ state: 'visible', timeout: 60000 })
  const section = h2.locator('xpath=ancestor::section[1]')

  const headerLink = section.locator('a', { hasText: 'مشاهده همه' }).first()
  console.log('HEADER_' + suffix, 'title=', (await h2.textContent()).trim(), '| viewAll=', await headerLink.count())

  const tabNames = (await section.locator('button').allTextContents()).map((t) => t.trim()).filter((t) => t.length)
  console.log('TABS_' + suffix, JSON.stringify(tabNames))
  const allCls = await section.locator('button', { hasText: 'همه' }).first().getAttribute('class')
  console.log('TAB_ALL_ACTIVE_' + suffix, String(allCls).includes('bg-[#f47b20]'))
  console.log('ARROWS_' + suffix, 'prev=', await section.locator('button[aria-label="قبلی"]').count(), 'next=', await section.locator('button[aria-label="بعدی"]').count())

  const cards = section.locator('a[href^="/products/"]')
  const n = await cards.count()
  console.log('CARDS_VISIBLE_' + suffix, n)
  if (n > 0) {
    const cardData = []
    for (let i = 0; i < Math.min(n, 5); i++) {
      const c = cards.nth(i)
      const title = (await c.textContent()).trim().slice(0, 60)
      const href = await c.getAttribute('href')
      const root = c.locator('xpath=ancestor::div[contains(@class,"group")][1]')
      cardData.push({ i, title, href, spans: (await root.locator('span, a').allTextContents()).join('|').slice(0, 100) })
    }
    console.log('CARD_SAMPLE_' + suffix, JSON.stringify(cardData))
    const heart = cards.first().locator('xpath=ancestor::div[contains(@class,"group")][1]/button').first()
    try { await heart.click({ timeout: 8000, force: true }) } catch (e) {}
    const addBtn = page.locator('button[aria-label^="افزودن به سبد"]').first()
    if (await addBtn.count()) { try { await addBtn.click({ timeout: 5000, force: true }) } catch (e) {} }
    await page.waitForTimeout(1200)
    console.log('ENDPOINT_CALLS_' + suffix, 'favReq=', fired.fav.length, 'cartReq=', fired.cart.length)
    const secondTab = section.locator('button').nth(1)
    if (await secondTab.count()) {
      const before = await cards.first().getAttribute('href')
      await secondTab.click().catch(() => {})
      await page.waitForTimeout(2500)
      const after = await section.locator('a[href^="/products/"]').first().getAttribute('href')
      console.log('TAB_SWITCH_' + suffix, 'before=', before, 'after=', after, 'changed=', before !== after)
    }
  }
  await page.screenshot({ path: `${OUT}/bs-banners-section-${suffix}.png`, fullPage: false })
  await page.close()
}

async function adminCheck(browser) {
  const token = await loginToken()
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, locale: 'fa-IR' })
  page.on('pageerror', (e) => console.log('PAGEERR_ADMIN', String(e).slice(0, 160)))
  await page.addInitScript((tok) => {
    ;['medusa_admin_token', 'admin_token', 'auth_token', 'token', 'access_token', 'jwt'].forEach((k) => localStorage.setItem(k, tok))
  }, token)
  await page.goto(ADMIN_URL, { waitUntil: 'domcontentloaded', timeout: 120000 })
  await page.waitForTimeout(4000)

  const cardBtn = page.locator('button[aria-expanded]', { hasText: 'پرفروش‌ترین‌های آتیکو' }).first()
  await cardBtn.waitFor({ state: 'visible', timeout: 60000 }).catch(() => {})
  if ((await cardBtn.getAttribute('aria-expanded')) !== 'true') await cardBtn.click().catch(() => {})
  await page.waitForTimeout(4000)

  const bodyText = await page.locator('body').innerText()
  console.log('ADMIN_', 'addButton=', bodyText.includes('افزودن بنر') || bodyText.includes('افزودن محصول'), 'preview=', bodyText.includes('پیش‌نمایش زنده'), 'catTabs=', bodyText.includes('تب‌های دسته‌بندی'), 'window=', bodyText.includes('پنجرهٔ رتبه‌بندی'))
  const previewTitles = []
  const prevCards = page.locator('div.relative.rounded-xl.border.border-slate-100.bg-white.p-2 p')
  const pn = await prevCards.count()
  for (let i = 0; i < Math.min(pn, 5); i++) previewTitles.push((await prevCards.nth(i).innerText()).replace(/\n+/g, ' ').slice(0, 50))
  console.log('ADMIN_PREVIEW_CARDS', JSON.stringify(previewTitles))
  await page.screenshot({ path: `${OUT}/bs-admin-editor.png`, fullPage: false })
  await page.close()
}

;(async () => {
  const cats = await apiTopCats()
  console.log('API_TOP_CATS', JSON.stringify(cats.map((c) => c.name)))
  const all = await apiBestSellers('all', 30, 5)
  console.log('API_RANK_ALL', JSON.stringify(all.product_ids))
  if (cats[0]) { console.log('API_RANK_CAT_' + cats[0].name, JSON.stringify((await apiBestSellers(cats[0].id, 30, 5)).product_ids)) }
  const browser = await chromium.launch({
    executablePath: CHROME,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
    env: { ...process.env, LD_LIBRARY_PATH: LIB },
  })
  await storefrontCheck(browser, 1440, 1000, '1440')
  await storefrontCheck(browser, 390, 844, '390')
  await adminCheck(browser)
  await browser.close()
  console.log('SHOTS_DIR', OUT)
  console.log('FILES', fs.readdirSync(OUT).join(', '))
})().catch((e) => { console.error('FATAL', e); process.exit(1) })