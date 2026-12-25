"use client"

import dynamic from "next/dynamic"
import { useEffect, useState } from "react"
import type { ChatContact } from "../../data/contact"

/**
 * درب نمایش ویجت چت در فروشگاه.
 *
 * ویجت در همهٔ محیط‌ها (توسعه و پروداکشن) نمایش داده می‌شود و روشن یا خاموش
 * بودن آن از تنظیمات چت در پنل مدیریت خوانده می‌شود
 * (`is_enabled` در GET /store/chat/settings). اگر مدیر چت را خاموش کند،
 * خود ویجت هیچ چیزی رندر نمی‌کند.
 *
 * برای خاموش کردن موقت روی یک مرورگر (مثلاً هنگام عیب‌یابی):
 *   localStorage.setItem("atico_chat_hidden", "1")  → مخفی
 *   localStorage.removeItem("atico_chat_hidden")    → نمایش
 *
 * بارگذاری با next/dynamic (ssr: false) تا روی سرعت صفحات اثری نداشته باشد.
 * دکمه‌های ارتباطی واقعی (تماس/شبکه‌های اجتماعی) از server component
 * والد (@modules/chat) به‌صورت prop دریافت می‌شوند.
 */
const ChatWidget = dynamic(() => import("../chat-widget"), {
  ssr: false,
  loading: () => null,
})

const HIDDEN_FLAG = "atico_chat_hidden"
const LEGACY_PREVIEW_FLAG = "atico_chat_preview"

export default function ChatPreviewGateClient({
  contacts,
}: {
  contacts: ChatContact[]
}) {
  const [show, setShow] = useState(false)

  useEffect(() => {
    try {
      const hidden =
        window.localStorage.getItem(HIDDEN_FLAG) === "1" ||
        window.localStorage.getItem(LEGACY_PREVIEW_FLAG) === "0"
      setShow(!hidden)
    } catch {
      setShow(true)
    }
  }, [])

  if (!show) return null
  return <ChatWidget contacts={contacts} />
}
