"use client"

import React, { useState } from "react"
import ReactMarkdown, { type Components } from "react-markdown"
import { RefreshCw } from "lucide-react"
import { formatSampleTime } from "../../data/sample"
import { ProductCards, type ProductCardItem } from "../chat-widget/ProductCard"
import { parseAssistantMessage } from "../../lib/parse-assistant-message"
import type { ChatUiMessage } from "../../data/api"

/**
 * ATICO-CHAT-P6 — حباب یک پیام واقعی چت.
 *
 * جهت‌دهی آگاهانه: ظرف ردیف `dir="rtl"` است، بنابراین `justify-start` یعنی
 * «سمت راست» و `justify-end` یعنی «سمت چپ». پیام کاربر راست و پاسخ دستیار
 * چپ است؛ آواتار برند به‌عنوان آخرین فرزند ردیف در لبهٔ چپ می‌نشیند.
 *
 * تمایز کاربر/دستیار فقط به رنگ وابسته نیست: چینش، گوشهٔ تیز سمت صاحب
 * پیام و آواتار برند.
 *
 * پیام‌های AI/operator با react-markdown رندر می‌شوند (بدون dangerouslySetInnerHTML).
 * فقط لینک و عکس http/https مجاز است (javascript: و data: ممنوع). پیام‌های
 * کاربر متن ساده بمینند.
 *
 * متن پیام همیشه به‌صورت متن ساده رندر می‌شود؛ content_html بک‌اند هرگز
 * با dangerouslySetInnerHTML تزریق نمی‌شود (پاک‌سازی معتبر ندارد).
 *
 * وضعیت ارسال فقط برای پیام‌های کاربر معنا دارد: «در حال ارسال» / «ارسال
 * شد» / «ارسال نشد» + دکمهٔ «تلاش مجدد» با همان شناسهٔ پیام.
 */

const BRAND_MARK_SRC = "/images/logo/logo-mobile-default.webp"

const SEND_STATUS_LABEL: Record<ChatUiMessage["status"], string> = {
  sending: "در حال ارسال…",
  sent: "ارسال شد",
  failed: "ارسال نشد",
}

/** آیا آدرس http/https مجاز است؟ javascript: و data: رد می‌شوند. */
function isSafeHttpUrl(value: string): boolean {
  try {
    const u = new URL(value)
    return u.protocol === "http:" || u.protocol === "https:"
  } catch {
    return false
  }
}

/** اجزای سفارشی react-markdown: لینک و عکس را فیلتر و استایل می‌دهد. */
const components: Components = {
  a({ node, ...props }: any) {
    const href = (node as any).url || props.href || ""
    if (!isSafeHttpUrl(href)) {
      return <span>{props.children}</span>
    }
    return (
      <a
        {...props}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="text-orange-600 underline underline-offset-2 hover:text-orange-700"
      />
    )
  },
  img({ node, ...props }: any) {
    const src = (node as any).url || props.src || ""
    if (!isSafeHttpUrl(src)) {
      return null
    }
    return (
      <img
        {...props}
        src={src}
        alt=""
        className="max-w-full rounded-lg"
        loading="lazy"
        decoding="async"
      />
    )
  },
  code({ node, className, children, ...props }: any) {
    const lang =
      (node as any)?.lang ??
      String(className ?? "").replace(/^(language|lang)-/, "")
    if (lang === "atico-products") {
      return <code {...props}>{children}</code>
    }
    return <code {...props}>{children}</code>
  },
  /** بلاک کد محصولات را بدون <pre> به ProductCards تبدیل می‌کند (بدون اسکرول افقی). */
  pre({ node, children, ...props }: any) {
    const codeNode = (node as any)?.children?.[0]
    const lang = String(codeNode?.lang ?? "").replace(/^(language|lang)-/, "")
    if (codeNode?.type === "code" && lang === "atico-products") {
      let items: any[] = []
      try {
        const raw = typeof codeNode?.value === "string" ? codeNode.value : ""
        const parsed = JSON.parse(raw)
        items = Array.isArray(parsed) ? parsed : []
      } catch {
        return null
      }
      if (!items.length) return null
      return <ProductCards items={items} />
    }
    return <pre {...props}>{children}</pre>
  },
}

/**
 * ATICO-CHAT-P7 — رندر پیام assistant با پارس مشترک.
 * ترتیب نمایش: متن (react-markdown) → کارت‌های محصول → دکمه‌های Fast-Reply.
 * دکمه‌ها فقط برای آخرین حباب assistant فعال است (isLast); حباب‌های قبلی
 * دکمه تکراری غیرفعال نمایش می‌دهند. هرگز حباب خالی برنگرداند: اگر پارس
 * محصولات شکست داد، products=[] است و متن همیشہ نمایش داده می‌شود.
 */
interface AiContentProps {
  content: string
  onButton?: (label: string) => void
  isLast?: boolean
}

function AiContent({ content, onButton, isLast }: AiContentProps) {
  const { text, products, buttons } = parseAssistantMessage(content)
  return (
    <>
      <ReactMarkdown
        components={components}
        className="whitespace-pre-wrap break-words text-[14px] leading-[1.8] [overflow-wrap:anywhere] [unicode-bidi:plaintext]"
      >
        {text}
      </ReactMarkdown>
      {products.length > 0 && <ProductCards items={products as ProductCardItem[]} />}
      {buttons.length > 0 && (
        <div className="mt-2 flex flex-col gap-1 px-1" dir="rtl">
          {buttons.map((label) => (
            <button
              key={label}
              type="button"
              disabled={!isLast}
              onClick={(e) => { e.preventDefault(); onButton?.(label) }}
              className="w-full min-h-[36px] shrink-0 rounded-[10px] border border-[#E9E1D4] bg-white px-2.5 text-[13px] font-medium text-[#1F2937] transition-colors hover:border-[#C2410C]/50 hover:bg-[#FFF7ED] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/40 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </>
  )
}

export default function ChatMessageBubble({
  message,
  onRetry,
  onButton,
  isLast,
}: {
  message: ChatUiMessage
  onRetry?: (message: ChatUiMessage) => void
  onButton?: (label: string) => void
  isLast?: boolean
}) {
  const [markOk, setMarkOk] = useState(true)
  const isCustomer = message.role === "customer"
  const isAi = message.role === "operator" || message.role === "system"
  const time = message.createdAt ? formatSampleTime(message.createdAt) : ""

  return (
    <div
      className={`flex w-full items-end gap-2 px-1 my-1 overflow-x-hidden ${
        isCustomer ? "justify-start" : "justify-end"
      }`}
      dir="rtl"
    >
      <div
        dir="rtl"
        className={[
          "min-w-0 max-w-full overflow-hidden break-words rounded-2xl px-3 py-2",
          isCustomer
            ? "bg-[#C2410C] text-white rounded-tr-sm"
            : "border border-[#E9E1D4] bg-white text-[#1F2937] rounded-tl-sm",
        ].join(" ")}
      >
        {isAi ? (
          <AiContent content={message.content} onButton={onButton} isLast={isLast} />
        ) : (
          <p
            dir="auto"
            className="whitespace-pre-wrap break-words text-[14px] leading-[1.8] [overflow-wrap:anywhere] [unicode-bidi:plaintext]"
          >
            {message.content}
          </p>
        )}

        <div
          className={`mt-1 flex items-center gap-1.5 ${
            isCustomer ? "justify-start" : "justify-end"
          }`}
        >
          {time ? (
            <time
              className={`text-[10px] ${
                isCustomer ? "text-white/80" : "text-[#4B5563]"
              }`}
              dateTime={message.createdAt ?? undefined}
            >
              {time}
            </time>
          ) : null}
          {isCustomer ? (
            <span
              data-chat-status={message.status}
              className={`text-[10px] ${
                message.status === "failed"
                  ? "text-[#FEE2E2]"
                  : message.status === "sending"
                    ? "text-white/60"
                    : "text-white/80"
              }`}
            >
              {SEND_STATUS_LABEL[message.status]}
            </span>
          ) : null}
          {isCustomer && message.status === "failed" ? (
            <button
              type="button"
              onClick={() => onRetry?.(message)}
              className="inline-flex min-h-[28px] items-center gap-1 rounded-[8px] border border-white/40 px-2 text-[11px] font-medium text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 motion-reduce:transition-none"
            >
              <RefreshCw className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
              تلاش مجدد
            </button>
          ) : null}
        </div>
      </div>

      {isCustomer ? null : markOk ? (
        <img
          src={BRAND_MARK_SRC}
          alt=""
          aria-hidden="true"
          onError={() => setMarkOk(false)}
          className="h-7 w-7 shrink-0 rounded-full object-contain"
        />
      ) : null}
    </div>
  )
}
