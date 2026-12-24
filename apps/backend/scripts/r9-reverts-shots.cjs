/*
 * R9 — revert verification + measurement shots.
 *  1) Storefront banners section (1440/390): assert NO header above the grid,
 *     measure each card box (print WxH + width/3 delta), screenshot the banners
 *     section and the BestSellers section right below it.
 *  2) BestSellers: assert section renders with category tabs and products.
 *  3) Admin /content/home: assert the «در حال ساخت (به‌زودی)» card is GONE and
 *     the banners editor exposes the «رنگ دکمه» (ctaVariant) select per item.
 */
const { chromium } = require('/tmp/ao-screenshots/node_modules/playwright')
const CHROME = process.env.HOME + '/.cache/ms-playwright/chromium-1117/chrome-linux/chrome'
const LIB = '/tmp/apt/libs/usr/lib/x86_64-linux-gnu'
const fs = require('fs')
const OUT = '/tmp/r9-shots'
fs.mkdirSync(OUT, { recursive: true })

const BACKEND = 'https://api.aticomarket.com'
const ADMIN_URL = 'http://localhost:3001/atico-secure-2026/content/home'
const STORE_URL = 'http://127.0.0.1:8000/ir'
const EMAIL = 'superadmin@atico.com'
const PASS = 'Admin2024!'

const T_BS = 'پرفروش‌ترین‌های آتیکو'
const T_TABS = ['همه', 'لوازم بزرگ', 'آشپزخانه', 'صوتی و تصویری', 'خانه و زندگی']
const T_ADD = 'افزودن به سبد'
const T_BANNERS = 'بنرهای الهام‌بخش'
const T_CTA_PREFIX = 'مشاهده و خرید'
const T_RANG = 'رنگ دکمه'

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

async function storefrontShot(browser, width, height, suffix) {
  const page = await browser.newPage({ viewport: { width, height }, locale: 'fa-IR' })
  page.on('pageerror', (e) => console.log('PAGEERR_' + suffix, String(e).slice(0, 200)))
  await page.goto(STORE_URL, { waitUntil: 'domcontentloaded', timeout: 90000 })

  // Banner CTA anchors — unique via aria-label («مشاهده و خرید — {title}»).
  const ctaA = page.locator('a[aria-label^="' + T_CTA_PREFIX + '"]').first()
  await ctaA.waitFor({ state: 'visible', timeout: 60000 })
  const cardLoc = ctaA.locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]')
  const grid = cardLoc.locator('xpath=..')
  const section = grid.locator('xpath=..')

  // (a) no header above the grid — the section element must have no h2 (a
  //     section header would be an h2 sibling of the grid; card titles are h3).
  const h2Count = await section.locator('h2').count()
  const h3Count = await section.locator('h3').count()
  console.log('BANNERS_H2_' + suffix + '=', h2Count, 'BANNERS_H3_' + suffix + '=', h3Count)

  // (b) card measurements — desktop target height = width/3 (±8px, per spec).
  //     Mobile is 16/9 by design, so the tolerance check only applies at 1440.
  const boxes = []
  const ctas = page.locator('a[aria-label^="' + T_CTA_PREFIX + '"]')
  const n = await ctas.count()
  for (let i = 0; i < n; i++) {
    const card = ctas.nth(i).locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]')
    const bb = await card.boundingBox()
    if (bb) boxes.push({ w: Math.round(bb.width), h: Math.round(bb.height) })
  }
  let PASS = true
  boxes.forEach((b, i) => {
    if (width === 1440) {
      const target = b.w / 3
      const delta = Math.abs(b.h - target)
      if (delta > 8) PASS = false
      console.log('CARD_' + suffix + '_' + i, JSON.stringify(b), 'width/3=' + target.toFixed(1), 'delta=' + delta.toFixed(1), delta <= 8 ? 'PASS' : 'FAIL')
    } else {
      const target16 = b.w * 9 / 16
      const delta16 = Math.abs(b.h - target16)
      if (delta16 > 8) PASS = false
      console.log('CARD_' + suffix + '_' + i, JSON.stringify(b), 'width*9/16=' + target16.toFixed(1), 'delta=' + delta16.toFixed(1), delta16 <= 8 ? 'PASS' : 'FAIL')
    }
  })
  console.log('MEASURE_' + suffix + '_RESULT=', PASS ? 'PASS' : 'FAIL')

  await section.scrollIntoViewIfNeeded()
  await page.waitForTimeout(600)
  await section.screenshot({ path: OUT + '/r9-banners-' + suffix + '.png' })

  // (c) BestSellers directly below — tabs + products.
  const bs = page.locator('section').filter({ has: page.getByRole('heading', { name: T_BS }) }).first()
  await bs.waitFor({ state: 'visible', timeout: 60000 })
  await bs.scrollIntoViewIfNeeded()
  await page.waitForTimeout(600)
  const tabMissing = []
  for (const t of T_TABS) {
    if ((await page.getByRole('button', { name: t }).count()) === 0) tabMissing.push(t)
  }
  const addButtons = await bs.locator('button[aria-label*="' + T_ADD + '"]').count()
  console.log('BESTSELLERS_' + suffix, 'tabs_missing=' + JSON.stringify(tabMissing), 'add_to_cart_buttons=' + addButtons)
  await bs.screenshot({ path: OUT + '/r9-bestsellers-' + suffix + '.png' })
  await page.close()
  console.log('STORE_SHOT_' + suffix + '_OK')
}

async function adminShots(browser) {
  const token = await loginToken()
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, locale: 'fa-IR' })
  page.on('pageerror', (e) => console.log('PAGEERR_ADMIN', String(e).slice(0, 200)))
  await page.addInitScript((tok) => {
    ;['medusa_admin_token', 'admin_token', 'auth_token', 'token', 'access_token', 'jwt'].forEach((k) => localStorage.setItem(k, tok))
  }, token)
  await page.goto(ADMIN_URL, { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForTimeout(4000)

  const bodyText = await page.locator('body').innerText()
  console.log('ADMIN_HAS_DARHALESAKHT=', bodyText.includes('در حال ساخت'))
  console.log('ADMIN_HAS_BEZOODI=', bodyText.includes('به‌زودی'))

  const bannersCard = page.locator('div.card-shadow').filter({ hasText: T_BANNERS }).last()
  await bannersCard.waitFor({ state: 'visible', timeout: 45000 })
  const headerBtn = bannersCard.locator('button').first()
  if ((await headerBtn.getAttribute('aria-expanded')) !== 'true') await headerBtn.click()
  await page.waitForTimeout(1200)
  const rowBtn = bannersCard.locator('button').filter({ hasText: 'آشپزخانه' }).first()
  await rowBtn.click().catch((e) => console.log('ROW_EXPAND_NOTE', String(e).slice(0, 120)))
  await page.waitForTimeout(1200)
  const hasRang = await bannersCard.getByText(T_RANG).first().isVisible().catch(() => false)
  console.log('ADMIN_CTA_VARIANT_SELECT_VISIBLE=', hasRang)
  await bannersCard.screenshot({ path: OUT + '/r9-admin-editor.png' })
  await page.screenshot({ path: OUT + '/r9-admin-full.png', fullPage: true })
  await page.close()
  console.log('ADMIN_SHOTS_OK')
}

;(async () => {
  console.log('MAIN_START')
  const b = await chromium.launch({
    headless: true,
    executablePath: CHROME,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
    env: { ...process.env, LD_LIBRARY_PATH: LIB },
  })
  await storefrontShot(b, 1440, 1000, '1440')
  await storefrontShot(b, 390, 844, '390')
  await adminShots(b)
  await b.close()
  console.log('R9_SHOTS_DONE')
  console.log('MAIN_END')
})().catch((e) => { console.error('ERR', e.message); process.exit(1) })