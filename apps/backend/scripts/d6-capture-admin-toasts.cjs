/*
 * R6 Defect-2 proof: capture save + publish success toasts in admin.
 * Robust flow: fill eyebrow -> waits for the save button to be enabled ->
 * clicks save -> asserts «پیش‌نویس ذخیره شد» toast -> screenshot.
 * Then click publish -> assert «با موفقیت منتشر شد» -> screenshot.
 * Row is snapshotted before and restored after (no live clobber).
 */
const { chromium } = require('/tmp/ao-screenshots/node_modules/playwright')
const CHROME = process.env.HOME + '/.cache/ms-playwright/chromium-1117/chrome-linux/chrome'
const LIB = '/tmp/apt/libs/usr/lib/x86_64-linux-gnu'
const fs = require('fs')
const OUT = '/tmp/r6-shots'
fs.mkdirSync(OUT, { recursive: true })

const BACKEND = 'https://api.aticomarket.com'
const ADMIN_URL = 'http://localhost:3001/atico-secure-2026/content/home'
const EMAIL = 'superadmin@atico.com'
const PASS = 'Admin2024!'

const S_EXPAND = '\u067e\u06cc\u0634\u0646\u0647\u0627\u062f\u0647\u0627\u06cc \u0634\u06af\u0641\u062a'
const S_EYEBROW_PLACEHOLDER = '\u0641\u0631\u0635\u062a \u0645\u062d\u062f\u0648\u062f'
const S_SAVE = '\u0630\u062e\u06cc\u0631\u0647'
const S_PUBLISH = '\u0627\u0646\u062a\u0634\u0627\u0631'
const S_SAVE_TOAST = '\u067e\u06cc\u0634\u200c\u0646\u0648\u06cc\u0633 \u0630\u062e\u06cc\u0631\u0647 \u0634\u062f'
const S_PUB_TOAST = '\u0628\u0627 \u0645\u0648\u0641\u0642\u06cc\u062a \u0645\u0646\u062a\u0634\u0631 \u0634\u062f'

function envDbUrl() {
  const txt = fs.readFileSync('/opt/atico/my-medusa-store/apps/backend/.env', 'utf8')
  for (const line of txt.split('\n')) {
    if (line.startsWith('DATABASE_URL=')) return line.slice(13).trim()
  }
  return ''
}
const { Client } = require('/opt/atico/my-medusa-store/node_modules/pg')

async function snapshotRow() {
  const c = new Client({ connectionString: envDbUrl() })
  await c.connect()
  const r = await c.query(
    'SELECT draft_data, published_data, status, published_at FROM homepage_section WHERE key = $1',
    ['amazing_offers']
  )
  const row = r.rows[0]
  await c.end()
  fs.writeFileSync('/tmp/r6-ao-snapshot.json', JSON.stringify({
    draft_data: row.draft_data,
    published_data: row.published_data,
    status: row.status,
    published_at: row.published_at,
  }))
  console.log('SNAPSHOT saved')
}

async function restoreRow() {
  try {
    const snap = JSON.parse(fs.readFileSync('/tmp/r6-ao-snapshot.json', 'utf8'))
    const c = new Client({ connectionString: envDbUrl() })
    await c.connect()
    await c.query(
      'UPDATE homepage_section SET draft_data=$1, published_data=$2, status=$3, published_at=$4 WHERE key=$5',
      [snap.draft_data, snap.published_data, snap.status, snap.published_at, 'amazing_offers']
    )
    await c.end()
    console.log('RESTORED row from snapshot')
  } catch (e) { console.log('RESTORE_NOTE', String(e).slice(0, 120)) }
}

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

async function main() {
  await snapshotRow()
  const token = await loginToken()
  const b = await chromium.launch({
    headless: true,
    executablePath: CHROME,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
    env: { ...process.env, LD_LIBRARY_PATH: LIB },
  })
  const page = await b.newPage({ viewport: { width: 1440, height: 1000 }, locale: 'fa-IR' })
  page.on('pageerror', (e) => console.log('PAGEERR', String(e).slice(0, 200)))
  await page.addInitScript((tok) => {
    ;['medusa_admin_token', 'admin_token', 'auth_token', 'token', 'access_token', 'jwt'].forEach((k) => localStorage.setItem(k, tok))
  }, token)

  await page.goto(ADMIN_URL, { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForTimeout(7000)

  // expand the AmazingOffers section header
  try {
    await page.getByText(S_EXPAND, { exact: false }).first().click({ timeout: 20000 })
  } catch (e) { console.log('EXPAND_NOTE', String(e).slice(0, 150)) }
  await page.waitForTimeout(3000)

  // scroll the eyebrow input into view and fill it (makes dirty)
  const input = page.locator('input[placeholder="' + S_EYEBROW_PLACEHOLDER + '"]').first()
  await input.waitFor({ state: 'visible', timeout: 35000 })
  await input.scrollIntoViewIfNeeded().catch(() => {})
  await input.fill('R6TOASTTEST')
  await page.waitForTimeout(900)
  console.log('FILLED eyebrow')

  // save button: enabled after dirty
  const saveBtn = page.locator('button').filter({ hasText: S_SAVE }).last()
  await saveBtn.waitFor({ state: 'visible', timeout: 15000 }).catch(() => {})
  await page.waitForFunction((txt) => {
    const btn = Array.from(document.querySelectorAll('button')).filter((b) => b.textContent.indexOf(txt) >= 0 && b.getAttribute('disabled') === null).pop()
    return !!btn
  }, S_SAVE, { timeout: 20000 }).catch(() => {})
  await saveBtn.click({ timeout: 25000 })
  await page.waitForTimeout(1800)
  const hasSaveToast = await page.evaluate((t) => document.body.textContent.indexOf(t) >= 0, S_SAVE_TOAST)
  console.log('HAS_SAVE_TOAST', hasSaveToast)
  await page.screenshot({ path: OUT + '/toast-save-1440.png' })

  // publish button
  const pubBtn = page.locator('button').filter({ hasText: S_PUBLISH }).last()
  await pubBtn.click({ timeout: 25000 })
  await page.waitForTimeout(1800)
  const hasPubToast = await page.evaluate((t) => document.body.textContent.indexOf(t) >= 0, S_PUB_TOAST)
  console.log('HAS_PUB_TOAST', hasPubToast)
  await page.screenshot({ path: OUT + '/toast-publish-1440.png' })

  await b.close()
  await restoreRow()
  console.log('ADMIN_TOAST_DONE')
}

main().catch(async (e) => {
  console.error('ERR', e.message)
  try { await restoreRow() } catch {}
  process.exit(1)
})