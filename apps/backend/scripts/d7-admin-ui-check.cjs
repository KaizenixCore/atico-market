/*
 * R7 — admin UI verification: both new sections appear in HomeBuilderPage
 * and open their editors. ASCII-only source (Persian via \u escapes).
 * Writes diagnostics to OUT_FILE (robust against shell-capture loss).
 */
const { chromium } = require('/tmp/ao-screenshots/node_modules/playwright')
const CHROME = process.env.HOME + '/.cache/ms-playwright/chromium-1117/chrome-linux/chrome'
const LIB = '/tmp/apt/libs/usr/lib/x86_64-linux-gnu'
const fs = require('fs')

const OUT_FILE = '/tmp/d7ui-out.txt'
const BACKEND = 'https://api.aticomarket.com'
const ADMIN_URL = 'http://localhost:3001/atico-secure-2026/content/home'
const EMAIL = 'superadmin@atico.com'
const PASS = 'Admin2024!'

const S_INSP = '\u0628\u0646\u0631\u0647\u0627\u06cc \u0627\u0644\u0647\u0627\u0645\u200c\u0628\u062e\u0634'
const S_CS = '\u0628\u062e\u0634\u200c\u0647\u0627\u06cc \u062f\u0631 \u062d\u0627\u0644 \u0633\u0627\u062e\u062a'
const S_ADDBTN = '\u0627\u0641\u0632\u0648\u062f\u0646 \u0628\u0646\u0631'
const S_PREVIEW = '\u067e\u06cc\u0634\u200c\u0646\u0645\u0627\u06cc\u0634'
const S_TOG = '\u0628\u0647\u200c\u0632\u0648\u062f\u06cc'

function log(msg) {
  fs.appendFileSync(OUT_FILE, String(msg) + '\n')
}

;(async () => {
  fs.writeFileSync(OUT_FILE, '')
  const login = await fetch(BACKEND + '/auth/user/emailpass', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: PASS }),
  })
  const { token } = await login.json()
  if (!token) throw new Error('NO_TOKEN')
  log('AUTH ok')

  const b = await chromium.launch({
    headless: true,
    executablePath: CHROME,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
    env: { ...process.env, LD_LIBRARY_PATH: LIB },
  })
  const page = await b.newPage({ viewport: { width: 1440, height: 1000 }, locale: 'fa-IR' })
  page.on('pageerror', (e) => log('PAGEERR ' + String(e).slice(0, 200)))
  await page.addInitScript((tok) => {
    ;['medusa_admin_token', 'admin_token', 'auth_token', 'token', 'access_token', 'jwt'].forEach((k) => localStorage.setItem(k, tok))
  }, token)

  await page.goto(ADMIN_URL, { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForTimeout(7000)

  const bodyText = await page.evaluate(() => document.body.textContent || '')
  log('FOUND_INSP ' + (bodyText.indexOf(S_INSP) >= 0))
  log('FOUND_COMINGSOON ' + (bodyText.indexOf(S_CS) >= 0))

  if (bodyText.indexOf(S_INSP) >= 0) {
    try {
      const header = page.locator('button, [role="button"]').filter({ hasText: S_INSP }).first()
      await header.click({ timeout: 15000 })
      await page.waitForTimeout(1800)
      const t = await page.evaluate(() => document.body.textContent || '')
      log('INSP_EDITOR_ADD_BTN ' + (t.indexOf(S_ADDBTN) >= 0))
      log('INSP_EDITOR_PREVIEW ' + (t.indexOf(S_PREVIEW) >= 0))
    } catch (e) {
      log('INSP_OPEN_ERR ' + String(e).slice(0, 150))
    }
  }

  if (bodyText.indexOf(S_CS) >= 0) {
    try {
      const header = page.locator('button, [role="button"]').filter({ hasText: S_CS }).first()
      await header.click({ timeout: 15000 })
      await page.waitForTimeout(1500)
      const t = await page.evaluate(() => document.body.textContent || '')
      log('CS_EDITOR_TOGGLE ' + (t.indexOf(S_TOG) >= 0))
    } catch (e) {
      log('CS_OPEN_ERR ' + String(e).slice(0, 150))
    }
  }

  await page.screenshot({ path: '/tmp/r7-admin-builder.png', fullPage: true })
  await b.close()
  log('ADMIN_UI_DONE')
})().catch((e) => { log('ERR ' + e.message); process.exit(1) })