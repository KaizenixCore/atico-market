/**
 * trust-html — Single Source of Truth برای پاک‌سازی HTML نمادهای اعتماد.
 *
 * G27b: این ماژول عیناً از apps/storefront/.../footer-trust-data.ts منتقل شده
 * است (فقط انتقال — صفر تغییر قاعده) تا هم استورفرانت (رندر SSR) و هم پنل
 * ادمین (پیش‌نمایش داخل کارت «نمادهای اعتماد») از یک تابع واحد استفاده کنند.
 * تعریف دوبارهٔ قواعد ممنوع است؛ پیش‌نمایش پنل باید دقیقاً همان چیزی را نشان
 * دهد که سایت رندر می‌کند.
 *
 * ماژول کاملاً خالص است: صفر import، صفر وابستگی، قابل استفاده در سمت سرور
 * (Next RSC) و سمت مرورگر (Vite SPA) بدون هیچ side-effect.
 *
 * چرا لازم است:
 *   کدهای رسمی نمادهای اعتماد (اینماد/ساماندهی/…) HTML خام هستند و در SSR
 *   به‌صورت raw رندر می‌شوند. این سانیتایزر whitelist-سوخته (بدون کتابخانه)
 *   هر تگ/اتریبیوت خطرناک را حذف می‌کند تا صفر جاوااسکریپت inline باقی بماند.
 */

const ALLOWED_TAGS = new Set(["a", "img", "div", "span", "br"])

const ALLOWED_ATTRS = new Set([
  "href", "src", "alt", "title", "width", "height", "target",
  "rel", "referrerpolicy", "loading", "decoding", "id", "class", "style",
])

/** فقط https:// یا / — هر چیز دیگر (javascript:, data:, //evil, …) رد شود. */
export function isSafeUrl(value: string): boolean {
  const v = (value || "").trim()
  if (!v) return false
  if (/[\u0000-\u0020\\]/.test(v)) return false
  if (v.startsWith("/")) {
    if (v.startsWith("//")) return false
    try { return new URL(v, "https://local.invalid").origin === "https://local.invalid" } catch { return false }
  }
  try {
    const u = new URL(v)
    return u.protocol === "https:" && Boolean(u.hostname) && !u.username && !u.password
  } catch { return false }
}

/** استخراج URL اول از window.open("...", ...) — مخصوص کد رسمی ساماندهی. */
export function extractWindowOpenUrl(onclick: string): string | null {
  const m = (onclick || "").match(/window\.open\(\s*["']([^"']+)["']/i)
  return m && m[1] ? m[1] : null
}

/**
 * سانیتایزر HTML خام ← HTML امن (فقط تگ/اتریبیوت whitelist).
 * - تگ‌های غیرمجاز حذف می‌شوند (محتوای متن داخل‌شان حفظ می‌شود).
 * - اتریبیوت‌های غیرمجاز (شامل هر on*) حذف می‌شوند؛ href/src نامعتبر حذف.
 * - نکتهٔ ساماندهی: <img onclick="window.open('URL', ...)"> بدون والد
 *   ⇒ کل <img> در <a href="{URL}" target="_blank" rel="noopener nofollow">
 *   بپیچد و صفر جاوااسکریپت باقی می‌ماند.
 * - تگ <a> بدون href هرگز رندر نمی‌شود (به‌جای آن <span> — هیچ href="#" نه).
 */
export function sanitizeTrustHtml(raw: string): string {
  const input = String(raw || "")
  if (!input.trim()) return ""

  // Tokenize conservatively. Any malformed tag becomes escaped text instead
  // of being copied back as executable HTML.
  const isVoidEl = new Set(["img", "br"])
  const discardContentsOf = new Set(["script", "style", "template", "noscript"])
  const stack: Array<{ source: string; tag: string }> = []
  let out = ""
  let discardedTag: string | null = null
  const escapeText = (s: string) => s
    .replace(/&(?!(?:amp|lt|gt|quot|#39|nbsp|#\d+|#x[\da-f]+);)/gi, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
  const escapeAttr = (s: string) => escapeText(s).replace(/"/g, "&quot;")

  const parseTag = (token: string): { closing: boolean; name: string; attrs: Array<[string, string]> } | null => {
    const m = /^<\s*(\/?)\s*([a-z][a-z0-9]*)([\s\S]*?)>$/i.exec(token)
    if (!m) return null
    const closing = Boolean(m[1])
    const name = m[2].toLowerCase()
    let tail = m[3]
    if (closing) return /^\s*$/.test(tail) ? { closing, name, attrs: [] } : null
    tail = tail.replace(/\s*\/\s*$/, "")
    const attrs: Array<[string, string]> = []
    let i = 0
    while (i < tail.length) {
      while (/\s/.test(tail[i] || "")) i++
      if (i >= tail.length) break
      const start = i
      while (/[a-z0-9:-]/i.test(tail[i] || "")) i++
      if (i === start) return null
      const attrName = tail.slice(start, i).toLowerCase()
      while (/\s/.test(tail[i] || "")) i++
      if (tail[i] !== "=") return null
      i++
      while (/\s/.test(tail[i] || "")) i++
      const quote = tail[i] === "'" || tail[i] === '"' ? tail[i++] : ""
      const valueStart = i
      if (quote) {
        while (i < tail.length && tail[i] !== quote) i++
        if (i >= tail.length) return null
        const value = tail.slice(valueStart, i++)
        attrs.push([attrName, value])
      } else {
        while (i < tail.length && !/\s/.test(tail[i])) {
          if (/[<>"'`=]/.test(tail[i])) return null
          i++
        }
        attrs.push([attrName, tail.slice(valueStart, i)])
      }
    }
    return { closing, name, attrs }
  }

  let i = 0
  while (i < input.length) {
    if (discardedTag) {
      const close = new RegExp(`<\\/\\s*${discardedTag}\\s*>`, "ig")
      close.lastIndex = i
      const match = close.exec(input)
      if (!match) break
      i = close.lastIndex
      discardedTag = null
      continue
    }
    const open = input.indexOf("<", i)
    if (open < 0) { out += escapeText(input.slice(i)); break }
    out += escapeText(input.slice(i, open))
    let quote = ""
    let end = open + 1
    for (; end < input.length; end++) {
      const ch = input[end]
      if (quote) { if (ch === quote) quote = ""; continue }
      if (ch === "'" || ch === '"') quote = ch
      else if (ch === ">") break
    }
    if (end >= input.length) { out += escapeText(input.slice(open)); break }
    const parsed = parseTag(input.slice(open, end + 1))
    i = end + 1
    if (!parsed) { out += escapeText(input.slice(open, end + 1)); continue }
    const { closing, name } = parsed
    if (!ALLOWED_TAGS.has(name)) {
      if (!closing && discardContentsOf.has(name)) discardedTag = name
      continue
    }
    if (closing) {
      if (stack[stack.length - 1]?.source === name) { out += `</${stack.pop()!.tag}>` }
      continue
    }

    let onclickValue: string | null = null
    const attrs: Array<[string, string]> = []
    for (const [aName, aValue] of parsed.attrs) {
      if (aName === "onclick") { onclickValue = aValue; continue }
      if (/^on/i.test(aName) || !ALLOWED_ATTRS.has(aName)) continue
      if (aName === "href" || aName === "src") {
        if (!isSafeUrl(aValue)) continue
      }
      if (aName === "style" && !/^filter\s*:\s*invert\(\s*1\s*\)\s*;?$/i.test(aValue)) continue
      attrs.push([aName, aValue.trim()])
    }
    const serializedAttrs = attrs.map(([n, v]) => ` ${n}="${escapeAttr(v)}"`).join("")
    const isVoid = isVoidEl.has(name)
    const openTag = `<${name}${serializedAttrs}${isVoid ? " />" : ">"}`
    const clickedUrl = name === "img" && onclickValue ? extractWindowOpenUrl(onclickValue) : null
    if (clickedUrl && isSafeUrl(clickedUrl)) out += `<a href="${escapeAttr(clickedUrl)}" target="_blank" rel="noopener nofollow">${openTag}</a>`
    else if (name === "a" && !attrs.some(([n]) => n === "href")) out += `<span${serializedAttrs}>`
    else out += openTag
    if (!isVoid) stack.push({ source: name, tag: name === "a" && !attrs.some(([n]) => n === "href") ? "span" : name })
  }
  // بستن تگ‌های بازبمانده (سالم‌سازی)
  while (stack.length) out += `</${stack.pop()!.tag}>`
  return out
}
