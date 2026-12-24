"use client"

import { useCallback, useEffect, useState } from "react"
import { Check, Copy, Send } from "lucide-react"

/**
 * G48 — article client tools. The article body itself stays server-rendered
 * (ContentBlocks untouched); these three widgets only ENHANCE it:
 *
 *  - `ReadingProgress`  — thin top bar driven by the article's scroll ratio
 *    (rAF-throttled read; renders width:0 on the server so hydration is clean).
 *  - `TocAnchorSync`    — assigns `toc-N` ids to the rendered h2/h3 headings so
 *    the server-rendered TOC links land exactly on them.
 *  - `ArticleShare`     — copy-link / Telegram / WhatsApp.
 */

export function ReadingProgress() {
  const [pct, setPct] = useState(0)

  useEffect(() => {
    let frame = 0
    const measure = () => {
      frame = 0
      const el = document.getElementById("blog-article-body")
      if (!el) return
      const top = el.getBoundingClientRect().top + window.scrollY
      const total = Math.max(1, el.scrollHeight - window.innerHeight * 0.6)
      const seen = window.scrollY - top + window.innerHeight * 0.6
      const next = Math.max(0, Math.min(100, Math.round((seen / total) * 100)))
      setPct(next)
    }
    const onScroll = () => {
      if (frame) return
      frame = window.requestAnimationFrame(measure)
    }

    measure()
    window.addEventListener("scroll", onScroll, { passive: true })
    window.addEventListener("resize", onScroll)
    return () => {
      if (frame) window.cancelAnimationFrame(frame)
      window.removeEventListener("scroll", onScroll)
      window.removeEventListener("resize", onScroll)
    }
  }, [])

  return (
    <div
      className="fixed inset-x-0 top-0 z-[60] h-0.5 bg-transparent"
      aria-hidden="true"
      data-testid="reading-progress"
    >
      <div className="h-full bg-[#f47b20]" style={{ width: `${pct}%` }} />
    </div>
  )
}

export function TocAnchorSync() {
  useEffect(() => {
    const container = document.getElementById("blog-article-body")
    if (!container) return
    const headings = container.querySelectorAll('h2[data-block="heading"], h3[data-block="heading"]')
    headings.forEach((heading, index) => {
      if (!heading.id) heading.id = `toc-${index + 1}`
    })
  }, [])

  return null
}

export function ArticleShare({ title }: { title: string }) {
  const [copied, setCopied] = useState(false)

  const url = useCallback(() => {
    if (typeof window === "undefined") return ""
    return window.location.href
  }, [])

  const copy = async () => {
    const link = url()
    if (!link) return
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      /* clipboard unavailable — no-op */
    }
  }

  const telegram = () => {
    const link = encodeURIComponent(url())
    const text = encodeURIComponent(title)
    window.open(`https://t.me/share/url?url=${link}&text=${text}`, "_blank", "noopener,noreferrer")
  }

  const whatsapp = () => {
    const link = encodeURIComponent(url())
    const text = encodeURIComponent(`${title} ${url()}`)
    window.open(`https://wa.me/?text=${text}&url=${link}`, "_blank", "noopener,noreferrer")
  }

  return (
    <div className="flex items-center gap-2" data-testid="article-share">
      <button
        type="button"
        onClick={copy}
        aria-label="کپی لینک مقاله"
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-[#f47b20] hover:text-[#f47b20] motion-reduce:transition-none"
      >
        {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
        {copied ? "کپی شد" : "کپی لینک"}
      </button>
      <button
        type="button"
        onClick={telegram}
        aria-label="اشتراک در تلگرام"
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-sky-400 hover:text-sky-600 motion-reduce:transition-none"
      >
        <Send className="h-3.5 w-3.5" />
        تلگرام
      </button>
      <button
        type="button"
        onClick={whatsapp}
        aria-label="اشتراک در واتساپ"
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-emerald-400 hover:text-emerald-600 motion-reduce:transition-none"
      >
        <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M12.04 2c-5.46 0-9.9 4.44-9.9 9.9 0 1.75.46 3.45 1.32 4.95L2 22l5.3-1.39c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.9-4.44 9.9-9.9S17.5 2 12.04 2Zm5.8 14.03c-.24.68-1.4 1.3-1.93 1.35-.53.05-1.03.24-3.48-.72-2.95-1.16-4.8-4.2-4.94-4.4-.15-.2-1.17-1.56-1.17-2.97 0-1.41.73-2.1 1-2.39.26-.29.58-.36.77-.36.2 0 .39.01.56.02.18.01.42-.07.66.5.24.58.82 2 .89 2.14.07.15.12.32.02.51-.1.19-.15.31-.29.48-.15.17-.31.39-.44.52-.15.15-.3.31-.13.6.17.29.75 1.24 1.62 2.01 1.11.99 2.05 1.3 2.34 1.44.29.15.46.12.63-.07.17-.2.73-.85.93-1.14.19-.29.39-.24.66-.15.27.1 1.69.8 1.98.94.29.15.48.22.55.34.07.12.07.7-.17 1.38Z" />
        </svg>
        واتساپ
      </button>
    </div>
  )
}