/*
 * R7 — MEASURED WCAG contrast (real pixels).
 *
 * Phase 1 (Playwright): locate the inspiring-banners cards; for each card
 * return its image URL, card rect, the relative centre of the h3 (title) and
 * p (subtitle) elements, their computed text colors, and the scrim gradient
 * (direction + RGBA stops parsed from computed backgroundImage).
 *
 * Phase 2 (Node + sharp): download each image, composite the scrim gradient
 * alpha over the real photo pixel at the sampled point, then compute the WCAG
 * ratio vs the real text color. Output >=4.5:1 = AA.
 *
 * Self-logs /tmp/r7-contrast-out.txt. ASCII-only source.
 */
const { chromium } = require('/tmp/ao-screenshots/node_modules/playwright')
const CHROME = process.env.HOME + '/.cache/ms-playwright/chromium-1117/chrome-linux/chrome'
const LIB = '/tmp/apt/libs/usr/lib/x86_64-linux-gnu'
const sharp = require('/opt/atico/my-medusa-store/node_modules/sharp')
const fs = require('fs')
const OUT = '/tmp/r7-contrast-out.txt'

function log(m) { fs.appendFileSync(OUT, String(m) + '\n') }

function relLum(r, g, b) {
  function f(c) { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4) }
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}
function contrast(l1, l2) { var hi = Math.max(l1, l2), lo = Math.min(l1, l2); return (hi + 0.05) / (lo + 0.05) }
function parseCssColor(s) {
  var m = s.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)([,\s]+([\d.]+))?\)/)
  if (!m) return null
  return { r: +m[1], g: +m[2], b: +m[3], a: m[5] !== undefined ? +m[5] : 1 }
}
function mixStop(t, stops) {
  if (stops.length === 0) return { r: 0, g: 0, b: 0, a: 0 }
  if (stops.length === 1) return stops[0]
  var i = 0
  while (i < stops.length - 2 && t > stops[i + 1].pos) i++
  var s0 = stops[i], s1 = stops[i + 1]
  var span = s1.pos - s0.pos || 1
  var f = Math.min(1, Math.max(0, (t - s0.pos) / span))
  return {
    r: s0.r + (s1.r - s0.r) * f,
    g: s0.g + (s1.g - s0.g) * f,
    b: s0.b + (s1.b - s0.b) * f,
    a: s0.a + (s1.a - s0.a) * f,
  }
}
;(async () => {
  fs.writeFileSync(OUT, '')
  const b = await chromium.launch({ headless: true, executablePath: CHROME, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'], env: { ...process.env, LD_LIBRARY_PATH: LIB } })
  const page = await b.newPage({ viewport: { width: 1440, height: 1000 }, locale: 'fa-IR' })
  page.on('pageerror', (e) => log('PAGEERR ' + String(e).slice(0, 200)))
  await page.goto('http://127.0.0.1:8000/ir', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForFunction(() => document.body.textContent.indexOf('\u0627\u0644\u0647\u0627\u0645') >= 0, { timeout: 60000 })
  await page.waitForTimeout(1800)

  const cards = await page.evaluate(() => {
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
        var mm = toks[i].match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)([,\s]+([\d.]+))?\)/)
        if (!mm) continue
        var a = mm[5] !== undefined ? +mm[5] : 1
        stops.push({ pos: toks.length === 1 ? 0 : i / (toks.length - 1), r: +mm[1], g: +mm[2], b: +mm[3], a: a })
      }
      return { x0: d.x0, y0: d.y0, x1: d.x1, y1: d.y1, stops: stops }
    }
    var all = Array.from(document.querySelectorAll('section'))
    var sec = all.filter(function (s) { return (s.textContent || '').indexOf('\u0627\u0644\u0647\u0627\u0645') >= 0 })[0]
    if (!sec) return []
    var grid = Array.from(sec.querySelectorAll('.grid'))[0]
    if (!grid) return []
    var out = []
    Array.from(grid.children).forEach(function (card, ci) {
      var img = card.querySelector('img')
      var scrim = Array.from(card.querySelectorAll('div')).filter(function (d) {
        return d.getAttribute('aria-hidden') === 'true' && (getComputedStyle(d).backgroundImage || '').indexOf('gradient') >= 0
      })[0]
      var h3 = card.querySelector('h3')
      var p = card.querySelector('p')
      if (!img || !h3) return
      var cr = card.getBoundingClientRect()
      function pt(el) {
        var er = el.getBoundingClientRect()
        return {
          x: (er.left + er.width / 2 - cr.left) / cr.width,
          y: (er.top + er.height / 2 - cr.top) / cr.height,
          color: getComputedStyle(el).color,
        }
      }
      out.push({
        idx: ci,
        imgUrl: img.currentSrc || img.src,
        scrim: scrim ? parseGrad(getComputedStyle(scrim).backgroundImage) : { x0: 0, y0: 0, x1: 1, y1: 0, stops: [] },
        title: pt(h3),
        subtitle: p ? pt(p) : null,
      })
    })
    return out
  })
  await b.close()

  for (const c of cards) {
    const buf = await (await fetch(c.imgUrl)).arrayBuffer()
    const { data, info } = await sharp(Buffer.from(buf)).raw().toBuffer({ resolveWithObject: true })
    const ch = info.channels
    function compositeAt(sample) {
      const x = Math.round(sample.x * info.width)
      const y = Math.round(sample.y * info.height)
      const i = (Math.min(info.height - 1, y) * info.width + Math.min(info.width - 1, x)) * ch
      const photo = { r: data[i], g: data[i + 1], b: data[i + 2] }
      let t = 0
      const dx = (c.scrim.x1 - c.scrim.x0)
      const dy = (c.scrim.y1 - c.scrim.y0)
      if (Math.abs(dx) > 1e-4) t = (sample.x - c.scrim.x0) / dx
      else if (Math.abs(dy) > 1e-4) t = (sample.y - c.scrim.y0) / dy
      const sc = mixStop(Math.min(1, Math.max(0, t)), c.scrim.stops)
      const out = {
        r: Math.round(sc.a * sc.r + (1 - sc.a) * photo.r),
        g: Math.round(sc.a * sc.g + (1 - sc.a) * photo.g),
        b: Math.round(sc.a * sc.b + (1 - sc.a) * photo.b),
      }
      const tc = parseCssColor(sample.color)
      const ratio = contrast(relLum(out.r, out.g, out.b), relLum(tc.r, tc.g, tc.b))
      return { ratio: Math.round(ratio * 100) / 100, bg: [out.r, out.g, out.b], text: [tc.r, tc.g, tc.b] }
    }
    const tr = compositeAt(c.title)
    log('BANNER' + (c.idx + 1) + ' TITLE ' + tr.ratio + ':1 ' + (tr.ratio >= 4.5 ? 'OK (AA)' : 'FAIL'))
    log('BANNER' + (c.idx + 1) + ' titleBg=' + JSON.stringify(tr.bg) + ' titleText=' + JSON.stringify(tr.text))
    if (c.subtitle) {
      const sr = compositeAt(c.subtitle)
      log('BANNER' + (c.idx + 1) + ' SUBTITLE ' + sr.ratio + ':1 ' + (sr.ratio >= 4.5 ? 'OK (AA)' : 'FAIL'))
    }
  }
  log('DONE')
})().catch((e) => { log('ERR ' + e.message); process.exit(1) })