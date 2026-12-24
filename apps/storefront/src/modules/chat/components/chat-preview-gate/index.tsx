"use client"

import dynamic from "next/dynamic"
import { useEffect, useState } from "react"
import type { ChatContact } from "../../data/contact"

/**
 * ATICO-CHAT-P1 — درب پیش‌نمایش ویجت چت (فقط محیط توسعه).
 *
 * ویجت چت در این مرحله یک پیش‌نمایش آزمایشی است. این wrapper اطمینان
 * می‌دهد که روی سایت زنده (production) هرگز بارگذاری نمی‌شود:
 *  - NODE_ENV !== "development" → null برمی‌گرداند.
 *  - در dev ویجت به‌صورت پیش‌فرض نمایش داده می‌شود؛ فلگ localStorage
 *    اختیاری است و فقط برای «خاموش کردن صریح» به کار می‌رود:
 *      localStorage.setItem("atico_chat_preview", "0")  → مخفی
 *      localStorage.removeItem("atico_chat_preview")    → نمایش (پیش‌فرض dev)
 *
 * بارگذاری با next/dynamic (ssr: false) تا روی سرعت صفحات بدون چت
 * اثری نداشته باشد.
 *
 * دکمه‌های ارتباطی واقعی (تماس/شبکه‌های اجتماعی) از server component
 * والد (@modules/chat) به‌صورت prop دریافت می‌شوند؛ اینجا fetch جدیدی
 * انجام نمی‌شود.
 */
const ChatWidget = dynamic(() => import("../chat-widget"), {
  ssr: false,
  loading: () => null,
})

const PREVIEW_FLAG = "atico_chat_preview"

export default function ChatPreviewGateClient({
  contacts,
}: {
  contacts: ChatContact[]
}) {
  const [show, setShow] = useState(false)

  useEffect(() => {
    if (process.env.NODE_ENV !== "development") {
      setShow(false)
      return
    }
    try {
      // در dev پیش‌فرض «نمایش» است؛ فقط فلگ صریح "0" ویجت را مخفی می‌کند
      // (کلید خاموش‌کننده برای توسعه‌دهنده‌ای که می‌خواهد نبیند).
      setShow(window.localStorage.getItem(PREVIEW_FLAG) !== "0")
    } catch {
      setShow(false)
    }
  }, [])

  if (!show) return null
  return <ChatWidget contacts={contacts} />
}

/**
 * در dev نمایش پیش‌فرض است؛ غیرفعال‌سازی صریح:
 *   localStorage.setItem("atico_chat_preview", "0")
 * فعال‌سازی دوباره:
 *   localStorage.removeItem("atico_chat_preview")
 * در production این درب همچنان همیشه بسته است (بررسی NODE_ENV بالا).
 */
