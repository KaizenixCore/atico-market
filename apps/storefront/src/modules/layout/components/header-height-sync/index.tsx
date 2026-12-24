"use client"

import { useEffect } from "react"

/**
 * همگام‌سازی سراسری --header-h با ارتفاع واقعی wrapper بیرونی هدر (id="site-header-root").
 * در root layout رندر می‌شود → فقط یک‌بار در کل عمر اپ اجرا می‌شود، روی همهٔ صفحات.
 * ResizeObserver تغییرات ارتفاع (مثل بنر/نوار شرطی که دیر mount می‌شود) را دنبال می‌کند.
 */
export default function HeaderHeightSync() {
  useEffect(() => {
    let ro: ResizeObserver | null = null
    let iv: ReturnType<typeof setInterval> | null = null

    const start = (): boolean => {
      const el = document.getElementById("site-header-root") as HTMLElement | null
      if (!el) return false
      const setVar = () =>
        document.documentElement.style.setProperty("--header-h", `${el.offsetHeight}px`)
      setVar()
      ro = new ResizeObserver(setVar)
      ro.observe(el)
      return true
    }

    if (!start()) {
      // Nav داخل Suspense است و ممکن است یک فریم بعد mount شود
      iv = setInterval(() => {
        if (start()) {
          if (iv) clearInterval(iv)
          iv = null
        }
      }, 120)
    }

    return () => {
      if (iv) clearInterval(iv)
      ro?.disconnect()
    }
  }, [])

  return null
}