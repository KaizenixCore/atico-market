/*
 * R7 — MEASURED WCAG contrast for both banner cards (title + subtitle).
 * Composites the REAL image (object-cover) + REAL parsed scrim gradient onto
 * an offscreen canvas, samples the pixel under each text element, and
 * computes contrast vs the computed text color. ASCII-only source.
 */
const { chromium } = require('/tmp/ao-screenshots/node_modules/playwright')
const CHROME = process.env.HOME + '/.cache/ms-playwright/chromium-1117/chrome-linux/chrome'
const LIB = '/tmp/apt/libs/usr/lib/x86_64-linux-gnu'
const fs = require('fs')
const OUT = '/tmp/r7-contrast-out.txt'

function log(m) { fs.appendFileSync(OUT, String(m) + '\n') }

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
  await page.waitForFunction(() => document.body.textContent.indexOf('\u0627\u0644\u0647\u0627\u0645') >= 0, { timeout: 60000 })
  await page.waitForTimeout(1800)

  const results = await page.evaluate(() => {
    function relLum(r, g, b) {
      function f(c) { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4) }
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
    }
    function contrast(l1, l2) { var hi = Math.max(l1, l2), lo = Math.min(l1, l2); return (hi + 0.05) / (lo + 0.05) }
    function toRgb(s) {
      var m = s.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/)
      return m ? [Math.round(+m[1]), Math.round(+m[2]), Math.round(+m[3])] : null
    }
    function parseGrad(str) {
      var d = { x0: 0, y0: 0, x1: 1, y1: 0 }
      var m = str.match(/linear-gradient\(([^,]+)/)
      if (m) {
        var q = m[1].trim()
        if (q.indexOf('to left') === 0) { d.x0 = 1; d.x1 = 0 }
        if (q.indexOf('to right') === 0) { d.x0 = 0; d.x1 = 1 }
        if (q.indexOf('to top') === 0) { d.y0 = 1; d.y1 = 0 }
      }
      var toks = str.match(/rgba?\([^)]+\)/g) || []
      var stops = []
      for (var i = 0; i < toks.length; i++) {
        var rgb = toRgb(toks[i]); if (!rgb) continue
        var am = toks[i].match(/,\s*([\d.]+)\)$/); var a = am ? Math.min(1, Math.max(0, +am[1])) : 1
        stops.push({ pos: toks.length === 1 ? 0 : i / (toks.length - 1), r: rgb[0], g: rgb[1], b: rgb[2], a: a })
      }
      return { x0: d.x0, y0: d.y0, x1: d.x1, y1: d.y1, stops: stops }
    }

    var cards = (function () {
      var all = Array.from(document.querySelectorAll('section'))
      var sec = all.filter(function (s) { return (s.textContent || '').indexOf('\u0627\u0644\u0647\u0627\u0645') >= 0 })[0]
      if (!sec) return []
      var grid = Array.from(sec.querySelectorAll('.grid'))[0]
      if (!grid) return []
      return Array.from(grid.children)
    })()

    var out = []
    for (var ci = 0; ci < cards.length; ci++) {
      var card = cards[ci]
      var img = card.querySelector('img')
      var scrimDiv = Array.from(card.querySelectorAll('div')).filter(function (d) {
        return d.getAttribute('aria-hidden') === 'true' && (getComputedStyle(d).backgroundImage || '').indexOf('gradient') >= 0
      })[0]
      var gradStr = scrimDiv ? getComputedStyle(scrimDiv).backgroundImage : ''
      var g = parseGrad(gradStr || '')
      var h3 = card.querySelector('h3')
      var sub = card.querySelector('p')
      var cr = card.getBoundingClientRect()
      var cnv = document.createElement('canvas')
      cnv.width = Math.round(cr.width); cnv.height = Math.round(cr.height)
      var ctx = cnv.getContext('2d')
      if (!ctx) { out.push({ tag: 'NOCANVAS' }); continue }
      if (img && img.naturalWidth) {
        var s = Math.max(cnv.width / img.naturalWidth, cnv.height / img.naturalHeight)
        var dw = img.naturalWidth * s, dh = img.naturalHeight * s
        ctx.drawImage(img, (cnv.width - dw) / 2, (cnv.height - dh) / 2, dw, dh)
      }
      if (g.stops.length) {
        var gr = ctx.createLinearGradient(g.x0 * cnv.width, g.y0 * cnv.height, g.x1 * cnv.width, g.y1 * cnv.height)
        for (var si = 0; si < g.stops.length; si++) {
          var st = g.stops[si]
          gr.addColorStop(st.pos, 'rgba(' + st.r + ',' + st.g + ',' + st.b + ',' + st.a + ')')
        }
        ctx.fillStyle = gr; ctx.fillRect(0, 0, cnv.width, cnv.height)
      }
      function sample(el) {
        var er = el.getBoundingClientRect()
        var cx = Math.max(0, Math.min(cnv.width - 1, Math.round(er.left - cr.left + er.width / 2)))
        var cy = Math.max(0, Math.min(cnv.height - 1, Math.round(er.top - cr.top + er.height / 2)))
        var px = ctx.getImageData(cx, cy, 1, 1).data
        var tc = toRgb(getComputedStyle(el).color)
        return {
          ratio: Math.round(contrast(relLum(px[0], px[1], px[2]), relLum(tc[0], tc[1], tc[2])) * 100) / 100,
          bg: [px[0], px[1], px[2]],
          text: tc,
        }
      }
      out.push({ title: sample(h3), subtitle: sub ? sample(sub) : null, scrimGrad: gradStr.slice(0, 60) })
    }
    return out
  })

  results.forEach(function (r, i) {
    if (!r.title) { log('BANNER' + (i + 1) + ' ' + JSON.stringify(r)); return }
    log('BANNER' + (i + 1) + ' TITLE ' + r.title.ratio + ':1 ' + (r.title.ratio >= 4.5 ? 'OK (AA)' : 'FAIL'))
    if (r.subtitle) log('BANNER' + (i + 1) + ' SUBTITLE ' + r.subtitle.ratio + ':1 ' + (r.subtitle.ratio >= 4.5 ? 'OK (AA)' : 'FAIL'))
    log('BANNER' + (i + 1) + ' titleBg=' + JSON.stringify(r.title.bg) + ' titleTextColor=' + JSON.stringify(r.title.text) + ' scrim=' + r.scrimGrad)
  })
  await b.close()
  log('DONE')
})().catch((e) => { log('ERR ' + e.message); process.exit(1) })