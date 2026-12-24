/*
 * R7 DEBUG — dump the inspiring-banners section DOM so the contrast
 * script can target the correct card elements.
 */
const { chromium } = require('/tmp/ao-screenshots/node_modules/playwright')
const CHROME = process.env.HOME + '/.cache/ms-playwright/chromium-1117/chrome-linux/chrome'
const LIB = '/tmp/apt/libs/usr/lib/x86_64-linux-gnu'
const fs = require('fs')
const OUT = '/tmp/r7-dom-out.txt'
function log(m) { fs.appendFileSync(OUT, String(m) + '\n') }

;(async () => {
  fs.writeFileSync(OUT, '')
  const b = await chromium.launch({ headless: true, executablePath: CHROME, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'], env: { ...process.env, LD_LIBRARY_PATH: LIB } })
  const page = await b.newPage({ viewport: { width: 1440, height: 1000 }, locale: 'fa-IR' })
  await page.goto('http://127.0.0.1:8000/ir', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForFunction(() => document.body.textContent.indexOf('\u0627\u0644\u0647\u0627\u0645') >= 0, { timeout: 60000 })
  await page.waitForTimeout(1800)

  const info = await page.evaluate(() => {
    // find the section nearest the inspiring text
    var all = Array.from(document.querySelectorAll('section'))
    var sec = all.filter(function (s) { return (s.textContent || '').indexOf('\u0627\u0644\u0647\u0627\u0645') >= 0 })[0]
    if (!sec) return { sec: false }
    var grids = sec.querySelectorAll('.grid')
    var out = []
    for (var gi = 0; gi < grids.length; gi++) {
      var kids = Array.from(grids[gi].children)
      var c = kids.map(function (k) {
        var h3 = k.querySelector('h3')
        var a = k.querySelector('a')
        return { hasH3: !!h3, title: h3 ? (h3.textContent || '').slice(0, 60) : null, hasA: !!a, cls: (k.className || '').slice(0, 80) }
      })
      out.push({ gridIdx: gi, childCount: kids.length, children: c })
    }
    return { sec: true, grids: out }
  })
  log('DOM ' + JSON.stringify(info))
  await b.close()
  log('DONE')
})().catch((e) => { log('ERR ' + e.message); process.exit(1) })