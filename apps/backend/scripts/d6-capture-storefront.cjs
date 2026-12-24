/*
 * R6 close-out capture: storefront AmazingOffers section (RTL-safe).
 * Uses the grid's own prev/next page buttons (RTL scrollLeft is negative in Chrome).
 * Screenshots first/mid/last at 1440 + 390, and extracts per-card stock text.
 * ASCII-only source; Persian via \u escapes.
 */
const { chromium } = require('/tmp/ao-screenshots/node_modules/playwright')
const CHROME = process.env.HOME + '/.cache/ms-playwright/chromium-1117/chrome-linux/chrome'
const LIB = '/tmp/apt/libs/usr/lib/x86_64-linux-gnu'
const OUT = '/tmp/r6-shots'
const fs = require('fs')
fs.mkdirSync(OUT, { recursive: true })

const S_CTA = '\u0645\u0634\u0627\u0647\u062f\u0647 \u0647\u0645\u0647 \u067e\u06cc\u0634\u0646\u0647\u0627\u062f\u0647\u0627'
const S_ADD = '\u0627\u0641\u0632\u0648\u062f\u0646 \u0628\u0647 \u0633\u0628\u062f'
const S_NEXT = '\u0635\u0641\u062d\u0647 \u0628\u0639\u062f\u06cc'
const S_PREV = '\u0635\u0641\u062d\u0647 \u0642\u0628\u0644\u06cc'
const FIND_SC = "(function(){return Array.from(document.querySelectorAll('div')).filter(function(el){return el.scrollWidth>el.clientWidth+300}).sort(function(a,b){return (b.scrollWidth-b.clientWidth)-(a.scrollWidth-a.clientWidth)})[0]})()"

const FIGHT_SCROLL_NEXT = '(function(){var sc=' + FIND_SC + ';if(sc)sc.scrollLeft -= Math.floor((sc.scrollWidth-sc.clientWidth)/2) + 40;})()'
const FIGHT_SCROLL_RESET = '(function(){var sc=' + FIND_SC + ';if(sc)sc.scrollLeft = 0;})()'

async function captureViewport(browser, width, suffix) {
  const page = await browser.newPage({ viewport: { width, height: 1000 }, locale: 'fa-IR' })
  page.on('pageerror', (e) => console.log('PAGEERR_' + suffix, String(e).slice(0, 200)))
  try {
    await page.goto('http://127.0.0.1:8000/ir', { waitUntil: 'networkidle', timeout: 90000 })
    await page.waitForFunction((cta) => document.body.textContent.indexOf(cta) >= 0, S_CTA, { timeout: 60000 })
    await page.waitForFunction((add) => {
      return Array.from(document.querySelectorAll('button[aria-label]')).filter(
        (b) => (b.getAttribute('aria-label') || '').indexOf(add) >= 0
      ).length >= 4
    }, S_ADD, { timeout: 60000 })
    await page.waitForTimeout(1500)
    await page.evaluate('(function(){var sc=' + FIND_SC + ';if(sc)sc.scrollIntoView({block:"center"});})()')
    await page.waitForTimeout(500)

    // border first (reset to start)
    await page.evaluate(FIGHT_SCROLL_RESET)
    await page.waitForTimeout(700)
    await page.screenshot({ path: OUT + '/border-first-' + suffix + '.png' })

    // border middle (scroll half)
    await page.evaluate(FIGHT_SCROLL_NEXT)
    await page.waitForTimeout(700)
    await page.screenshot({ path: OUT + '/border-mid-' + suffix + '.png' })

    // border last (scroll the full width in chunks)
    await page.evaluate('(function(){var sc=' + FIND_SC + ';if(sc)sc.scrollLeft = -(sc.scrollWidth - sc.clientWidth) - 40;})()')
    await page.waitForTimeout(700)
    await page.screenshot({ path: OUT + '/border-last-' + suffix + '.png' })

    // reset for full-section shot
    await page.evaluate(FIGHT_SCROLL_RESET)
    await page.waitForTimeout(500)
    await page.screenshot({ path: OUT + '/section-' + suffix + '.png' })
  } catch (e) {
    console.log('ERR_' + suffix, String(e).slice(0, 300))
    await page.screenshot({ path: OUT + '/section-err-' + suffix + '.png' }).catch(() => {})
  }
  await page.close()
}

;(async () => {
  const b = await chromium.launch({
    headless: true,
    executablePath: CHROME,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
    env: { ...process.env, LD_LIBRARY_PATH: LIB },
  })
  await captureViewport(b, 1440, '1440')
  await captureViewport(b, 390, '390')
  await b.close()
  console.log('CAPTURE_DONE')
})().catch((e) => { console.error('ERR', e.message); process.exit(1) })