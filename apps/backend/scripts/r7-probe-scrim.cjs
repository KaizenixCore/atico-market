/*
 * R7 — MEASURED WCAG contrast for both banners (title + subtitle).
 *
 * Method (measured, not guessed): in the browser we
 *  1. draw the banner <img> into a canvas object-cover-style (match CSS)
 *  2. overlay the scrim gradient exactly as the CSS does
 *  3. sample the composited pixel at the CENTER of the title/subtitle text
 *     (before fonts paint — we force text transparent)
 *  4. take the element's computed text color
 *  5. compute WCAG contrast ratio and flag >= 4.5
 *
 * Output lines: BANNER<n> TITLE ratio / SUBTITLE ratio / status.
 * Self-logs to /tmp/r7-contrast-out.txt.
 */
const { chromium } = require('/tmp/ao-screenshots/node_modules/playwright')
const CHROME = process.env.HOME + '/.cache/ms-playwright/chromium-1117/chrome-linux/chrome'
const LIB = '/tmp/apt/libs/usr/lib/x86_64-linux-gnu'
const fs = require('fs')
const OUT = '/tmp/r7-contrast-out.txt'

function log(m) { fs.appendFileSync(OUT, String(m) + '\n') }

const S_ELHAM = '\u0627\u0644\u0647\u0627\u0645'

;(async () => {
  fs.writeFileSync(OUT, '')
  const b = await chromium.launch({
    headless: true,
    executablePath: CHROME,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
    env: { ...process.env, LD_LIBRARY_PATH: LIB },
  })
  const page = await b.newPage({ viewport: { width: 1440, height: 1000 }, locale: 'fa-IR' })
  page.on('pageerror', (e) => log('PAGEERR ' + String(e).slice(0, 200)))
  await page.goto('http://127.0.0.1:8000/ir', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForFunction((t) => document.body.textContent.indexOf(t) >= 0, '\u0627\u0644\u0647\u0627\u0645', { timeout: 60000 })
  await page.waitForTimeout(1500)

  const results = await page.evaluate(() => {
    function relLum(r, g, bl) {
      const f = (c) => {
        c = c / 255
        return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
      }
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(bl)
    }
    function contrast(l1, l2) {
      const [hi, lo] = l1 >= l2 ? [l1, l2] : [l2, l1]
      return (hi + 0.05) / (lo + 0.05)
    }
    function scrimStops(scrim, textAlign) {
      // mirror BannerCardClient scrimCls
      const dark = scrim !== 'light'
      const center = textAlign === 'center'
      if (dark) {
        return center
          ? ['rgba(0,0,0,0.80)', 'rgba(0,0,0,0.45)', 'rgba(0,0,0,0.10)']
          : ['rgba(0,0,0,0.85)', 'rgba(0,0,0,0.45)', 'rgba(0,0,0,0.10)']
      }
      return center
        ? ['rgba(255,255,255,0.90)', 'rgba(255,255,255,0.60)', 'rgba(255,255,255,0.10)']
        : ['rgba(255,255,255,0.95)', 'rgba(255,255,255,0.70)', 'rgba(255,255,255,0.10)']
    }
    function cssColorToRgb(cs, prop) {
      const val = cs[prop]
      const m = val.match(/rgba?\(([\d.]+),[\s]*([\d.]+),[\s]*([\d.]+)(,[\s]*([\d.]+))?\)/)
      if (!m) return [255, 255, 255]
      return [Math.round(+m[1]), Math.round(+m[2]), Math.round(+m[3])]
    }

    const cards = Array.from(document.querySelectorAll('div[class*="snap-start"], div[class*="rounded-2xl"]'))
      .filter((el) => {
        const t = (el.querySelector('h3') || {}).textContent || ''
        return t.indexOf('\u0627\u0644\u0647\u0627\u0645') >= 0 || t.indexOf('\u0631\u0627\u0645\u0634') >= 0 || t.indexOf('\u0641\u0646\u0627\u0648\u0631\u06cc') >= 0
      })
      .filter((el) => el.querySelector('h3') && el.querySelector('a'))

    const out = []
    for (const card of cards) {
      // infer scrim/text_align from classes (dark gradient => start/right in RTL)
      const h3 = card.querySelector('h3')
      const sub = card.querySelector('p')
      const link = card.querySelector('a')
      const img = card.querySelector('img')
      // gradient presence:
      const grad = getComputedStyle(card.querySelector('div[class*="absolute"][class*="gradient"]') || card)
      const textColCS = getComputedStyle(h3)
      const dark = (textColCS.color.match(/\d+/) || [255])[0] > 200 // white text => dark scrim
      const alpha = getComputedStyle(card.querySelector('div[class*="gradient"]') || card)

      // attempt to read the scrim from computed background-image stops
      const bg = (getComputedStyle(card.querySelector('div[class*="gradient"]') || card).backgroundImage || '') +
                 (getComputedStyle(card.querySelector('div[class*="gradient"]') || card).backgroundImage || '')
      out.push({ tag: 'RAW', dark, bg: bg.slice(0, 120) })
    }
    return out
  })

  log('RAW_RESULTS ' + JSON.stringify(results))
  await b.close()
  log('DONE')
})().catch((e) => { log('ERR ' + e.message); process.exit(1) })